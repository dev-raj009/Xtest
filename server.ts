import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import net from 'node:net';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Ephemeral 256-bit key in memory (or optional env override for multi-instance deploys)
const MASTER_KEY = process.env.GATEWAY_SECRET
  ? crypto.createHash('sha256').update(process.env.GATEWAY_SECRET).digest()
  : crypto.randomBytes(32);

const ALLOWED_HOST_SUFFIXES = [
  'doraselectionway.edgeone.dev',
  'edgeone.dev',
  'edgeone.app',
  'hranker.com',
  'selectionway.com',
  'cloudfront.net',
  'akamaized.net',
  'akamaihd.net',
  'vimeocdn.com',
  'vimeo.com',
  'googleapis.com',
  'googleusercontent.com',
];

function isPrivateOrLocalHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === '0.0.0.0' ||
    lower === '::1'
  ) {
    return true;
  }
  return net.isIP(lower) !== 0;
}

function isAllowedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return ALLOWED_HOST_SUFFIXES.some(
    (suffix) => lower === suffix || lower.endsWith(`.${suffix}`),
  );
}

function parseSafeUpstreamUrl(rawUrl: string): URL | null {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.length > 4096) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    if (isPrivateOrLocalHost(parsed.hostname)) return null;
    if (!isAllowedHost(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

const RAW_UPSTREAM = process.env.UPSTREAM_API_BASE || 'https://doraselectionway.edgeone.dev';
const UPSTREAM_ORIGIN =
  parseSafeUpstreamUrl(RAW_UPSTREAM)?.origin ?? 'https://doraselectionway.edgeone.dev';

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;
const SAFE_PARAM_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const SAFE_TOKEN_RE = /^[a-zA-Z0-9_=-]{8,2048}$/;

function sanitizeFilename(raw: unknown, fallback: string): string {
  const str = typeof raw === 'string' ? raw : fallback;
  const cleaned = str
    .replace(/[\\/:*?"<>|\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
  return cleaned || fallback;
}

/* ===== AES-256-GCM SEALING FOR OPAQUE HANDLES & PAYLOADS ===== */
function sealWithKey(key: Buffer, plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
}

function unsealWithKey(key: Buffer, sealed: string): string | null {
  if (!sealed || typeof sealed !== 'string' || sealed.length > 8192) return null;
  const parts = sealed.split('.');
  if (parts.length !== 3) return null;
  try {
    const iv = Buffer.from(parts[0], 'base64url');
    const tag = Buffer.from(parts[1], 'base64url');
    const data = Buffer.from(parts[2], 'base64url');
    if (iv.length !== 12 || tag.length !== 16) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const dec = Buffer.concat([decipher.update(data), decipher.final()]);
    return dec.toString('utf8');
  } catch {
    return null;
  }
}

function sealHandle(payload: Record<string, unknown>): string {
  return sealWithKey(MASTER_KEY, JSON.stringify(payload));
}

function unsealHandle<T = Record<string, unknown>>(token: string): T | null {
  const raw = unsealWithKey(MASTER_KEY, token);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/* ===== SESSION & BROWSER ORIGIN GUARD ===== */
interface GatewaySession {
  k: string; // base64 AES-256 key
  ua: string; // user-agent hash
  exp: number;
}

function hashUa(ua: string | undefined): string {
  return crypto
    .createHash('sha256')
    .update(ua || 'ua')
    .digest('base64url')
    .slice(0, 16);
}

function isSameOriginBrowserRequest(req: Request): boolean {
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const origin = String(req.headers.origin || '');
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) return false;
    } catch {
      return false;
    }
  }
  return true;
}

function verifyGatewaySession(req: Request): Buffer | null {
  const token = String(req.headers['x-sw-token'] || '');
  const tsRaw = Number(req.headers['x-sw-ts'] || 0);
  const now = Date.now();
  if (!token || !Number.isFinite(tsRaw) || Math.abs(now - tsRaw) > 120_000) {
    return null;
  }
  const parsed = unsealHandle<GatewaySession>(token);
  if (!parsed || parsed.exp < now) return null;
  if (parsed.ua !== hashUa(req.headers['user-agent'])) return null;
  try {
    const keyBuf = Buffer.from(parsed.k, 'base64');
    return keyBuf.length === 32 ? keyBuf : null;
  } catch {
    return null;
  }
}

/* ===== RATE LIMITER ===== */
interface RateEntry {
  count: number;
  resetAt: number;
}

function createRateLimiter(maxRequests: number, windowMs: number) {
  const store = new Map<string, RateEntry>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (store.size > 3000) {
      for (const [k, v] of store) {
        if (v.resetAt <= now) store.delete(k);
      }
    }
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const cur = store.get(ip);
    if (!cur || cur.resetAt <= now) {
      store.set(ip, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (cur.count >= maxRequests) {
      const retryAfter = Math.ceil((cur.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(Math.max(1, retryAfter)));
      return res.status(429).json({ error: 'Rate limit exceeded' });
    }
    cur.count += 1;
    return next();
  };
}

/* ===== SAFE UPSTREAM FETCH (NO SSRF / NO OPEN REDIRECT) ===== */
async function safeFetch(
  initialUrl: string,
  options: {
    headers?: Record<string, string>;
    timeoutMs?: number;
    signal?: AbortSignal;
    retries?: number;
  } = {},
): Promise<{ response: globalThis.Response; finalUrl: string }> {
  const { headers = {}, timeoutMs = 20000, signal, retries = 1 } = options;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    let currentUrl = initialUrl;
    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(), timeoutMs);
    const onExternalAbort = () => timeoutController.abort();
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timer);
        throw new Error('Request aborted');
      }
      signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    try {
      for (let hop = 0; hop < 4; hop++) {
        const parsed = parseSafeUpstreamUrl(currentUrl);
        if (!parsed) {
          throw new Error('Blocked upstream target');
        }
        const resp = await fetch(parsed.toString(), {
          method: 'GET',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
            Accept: '*/*',
            ...headers,
          },
          redirect: 'manual',
          signal: timeoutController.signal,
        });

        if (resp.status >= 300 && resp.status < 400) {
          const location = resp.headers.get('location');
          if (!location) {
            return { response: resp, finalUrl: parsed.toString() };
          }
          const resolved = new URL(location, parsed).toString();
          if (!parseSafeUpstreamUrl(resolved)) {
            throw new Error('Blocked unsafe redirect');
          }
          currentUrl = resolved;
          continue;
        }

        if ((resp.status === 502 || resp.status === 503 || resp.status === 504) && attempt < retries) {
          await resp.body?.cancel();
          throw new Error(`Upstream HTTP ${resp.status}`);
        }

        return { response: resp, finalUrl: parsed.toString() };
      }
      throw new Error('Too many redirects');
    } catch (err) {
      lastError = err;
      if (signal?.aborted || attempt >= retries) throw err;
      await new Promise((r) => setTimeout(r, 450 * (attempt + 1)));
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onExternalAbort);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Upstream request failed');
}

/* ===== IN-MEMORY CACHE ===== */
interface CacheRecord<T> {
  value: T;
  freshUntil: number;
  staleUntil: number;
}
const jsonCache = new Map<string, CacheRecord<unknown>>();

function getFreshCache<T>(key: string): T | null {
  const hit = jsonCache.get(key);
  return hit && Date.now() < hit.freshUntil ? (hit.value as T) : null;
}

function getStaleCache<T>(key: string): T | null {
  const hit = jsonCache.get(key);
  return hit && Date.now() < hit.staleUntil ? (hit.value as T) : null;
}

function setJsonCache(key: string, value: unknown, freshMs: number, staleMs = 60 * 60_000) {
  if (jsonCache.size > 400) {
    const oldest = jsonCache.keys().next().value;
    if (oldest) jsonCache.delete(oldest);
  }
  const now = Date.now();
  jsonCache.set(key, { value, freshUntil: now + freshMs, staleUntil: now + staleMs });
}

/* ===== SEAL UPSTREAM ASSET & MEDIA PATHS SO ZERO UPSTREAM DATA LEAKS ===== */
function sealAssetPath(rawPath: unknown, expMs = 6 * 60 * 60_000): string | null {
  if (typeof rawPath !== 'string' || !rawPath.trim()) return null;
  const trimmed = rawPath.trim();
  const exp = Date.now() + expMs;

  if (trimmed.startsWith('/api/file?')) {
    try {
      const u = new URL(trimmed, UPSTREAM_ORIGIN);
      const t = u.searchParams.get('t') || '';
      if (!SAFE_TOKEN_RE.test(t)) return null;
      return `/_gw/asset/${sealHandle({ k: 'f', t, exp })}`;
    } catch {
      return null;
    }
  }

  const parsed = parseSafeUpstreamUrl(trimmed);
  if (parsed) {
    return `/_gw/asset/${sealHandle({ k: 'u', u: parsed.toString(), exp })}`;
  }
  return null;
}

function sealMediaPath(rawPath: unknown, expMs = 6 * 60 * 60_000): string | null {
  if (typeof rawPath !== 'string' || !rawPath.trim()) return null;
  const trimmed = rawPath.trim();
  const exp = Date.now() + expMs;

  if (trimmed.startsWith('/api/stream?')) {
    try {
      const u = new URL(trimmed, UPSTREAM_ORIGIN);
      const t = u.searchParams.get('t') || '';
      if (SAFE_TOKEN_RE.test(t)) {
        return `/_gw/media/${sealHandle({ k: 'st', t, exp })}`;
      }
      const direct = u.searchParams.get('url') || '';
      const parsedDirect = parseSafeUpstreamUrl(direct);
      if (parsedDirect) {
        return `/_gw/media/${sealHandle({ k: 'su', u: parsedDirect.toString(), exp })}`;
      }
      return null;
    } catch {
      return null;
    }
  }

  const parsed = parseSafeUpstreamUrl(trimmed);
  if (parsed) {
    return `/_gw/media/${sealHandle({ k: 'su', u: parsed.toString(), exp })}`;
  }
  return null;
}

function rewriteM3u8Playlist(content: string, baseUrl: string, useProxyFlag: boolean): string {
  const exp = Date.now() + 6 * 60 * 60_000;
  const toOpaqueMediaUrl = (target: string): string => {
    const suffix = useProxyFlag ? '?p=1' : '';
    if (target.startsWith('/api/stream?')) {
      const sealed = sealMediaPath(target);
      return sealed ? `${sealed}${suffix}` : target;
    }
    const resolved = new URL(target, baseUrl).toString();
    const parsed = parseSafeUpstreamUrl(resolved);
    if (!parsed) return target;
    return `/_gw/media/${sealHandle({ k: 'su', u: parsed.toString(), exp })}${suffix}`;
  };

  return content
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/g, (_, uri: string) => {
          try {
            return `URI="${toOpaqueMediaUrl(uri)}"`;
          } catch {
            return `URI="${uri}"`;
          }
        });
      }
      try {
        return toOpaqueMediaUrl(trimmed);
      } catch {
        return line;
      }
    })
    .join('\n');
}

async function pipeWebStream(
  upstreamRes: globalThis.Response,
  res: Response,
  abortController: AbortController,
): Promise<void> {
  if (!upstreamRes.body) {
    res.end();
    return;
  }
  const nodeStream = Readable.fromWeb(
    upstreamRes.body as unknown as import('node:stream/web').ReadableStream,
  );
  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
      nodeStream.destroy();
    }
  });
  nodeStream.on('error', () => {
    if (!res.headersSent) res.status(502).end();
    else if (!res.writableEnded) res.end();
  });
  nodeStream.pipe(res);
}

/* ===== TRANSFORM UPSTREAM CATALOG & COURSE TO SEALED OPAQUE SHAPES ===== */
interface UpstreamBatch {
  id: string;
  s2?: string | null;
  s1?: string | null;
  title?: string;
  shortDescription?: string | null;
  banner?: string | null;
  bannerSquare?: string | null;
  isLive?: boolean;
  isRecorded?: boolean;
  validity?: string | null;
  mainCategory?: string | null;
  categoryName?: string | null;
  facultyName?: string | null;
}

function transformCatalog(rawList: UpstreamBatch[]) {
  const exp = Date.now() + 12 * 60 * 60_000;
  return rawList
    .filter((b) => b && b.title && !b.title.toLowerCase().includes('testing'))
    .map((b) => {
      const ref = sealHandle({ id: b.id, s1: b.s1 || null, s2: b.s2 || null, exp });
      return {
        ref,
        title: b.title || '',
        shortDescription: b.shortDescription || null,
        banner: sealAssetPath(b.banner),
        bannerSquare: sealAssetPath(b.bannerSquare),
        isLive: Boolean(b.isLive),
        isRecorded: Boolean(b.isRecorded),
        validity: b.validity || null,
        mainCategory: b.mainCategory || null,
        categoryName: b.categoryName || null,
        facultyName: b.facultyName || null,
      };
    });
}

function parseHighlights(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x).trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((x) => String(x).trim()).filter(Boolean);
      }
    } catch {
      return [raw.trim()];
    }
  }
  return [];
}

interface UpstreamClass {
  id?: string;
  title?: string;
  teacherName?: string;
  date?: string;
  classLink?: string;
  thumbnail?: string;
  poster?: string;
  image?: string;
  recordings?: { quality?: string; url?: string }[];
  mp4Recordings?: { quality?: string; url?: string }[];
  pdfs?: { name?: string; title?: string; url?: string; uploadPdf?: string }[];
  classPdf?: { name?: string; title?: string; url?: string; uploadPdf?: string }[];
}

interface UpstreamTopic {
  topicId?: string;
  topicName?: string;
  classes?: UpstreamClass[];
}

interface UpstreamClassesData {
  course?: {
    title?: string;
    shortDescription?: string;
    banner?: string;
    bannerSquare?: string;
    highlights?: unknown;
    validity?: string;
    facultyName?: string;
    facultyImage?: string;
    mainCategory?: string;
    categoryName?: string;
    isLive?: boolean;
    isRecorded?: boolean;
    liveClassesCount?: number;
    recordedClassesCount?: number;
  };
  topics?: UpstreamTopic[];
  extraNotes?: { name?: string; title?: string; url?: string; topic?: string }[];
}

function transformCourseDetail(ref: string, data: UpstreamClassesData) {
  const course = data.course || {};
  const topics = (data.topics || [])
    .filter((t) => (t.classes || []).length > 0)
    .map((t, tIdx) => {
      const classes = (t.classes || []).map((cls, cIdx) => {
        const pdfs = (cls.pdfs || cls.classPdf || [])
          .map((p) => ({
            name: p.name || p.title || 'Class Notes PDF',
            url: sealAssetPath(p.url || p.uploadPdf) || '',
          }))
          .filter((p) => Boolean(p.url));

        const recordings = (cls.recordings || cls.mp4Recordings || [])
          .map((r) => ({
            quality: r.quality || 'HD',
            url: sealMediaPath(r.url) || '',
          }))
          .filter((r) => Boolean(r.url));

        return {
          id: cls.id || `${tIdx}_${cIdx}`,
          title: cls.title || 'Untitled Lecture',
          teacherName: cls.teacherName || course.facultyName || '',
          date: cls.date || undefined,
          classLink: sealMediaPath(cls.classLink) || '',
          thumbnail: sealAssetPath(cls.thumbnail || cls.poster || cls.image) || undefined,
          recordings,
          pdfs,
        };
      });

      return {
        topicId: t.topicId || `t_${tIdx}`,
        topicName: t.topicName || `Subject ${tIdx + 1}`,
        classes,
      };
    });

  const extraNotes = (data.extraNotes || [])
    .map((n) => ({
      name: n.name || n.title || 'Study Notes PDF',
      url: sealAssetPath(n.url) || '',
      topic: n.topic || 'Course Notes',
    }))
    .filter((n) => Boolean(n.url));

  return {
    ref,
    course: {
      title: course.title || '',
      shortDescription: course.shortDescription || '',
      banner: sealAssetPath(course.banner),
      bannerSquare: sealAssetPath(course.bannerSquare),
      highlights: parseHighlights(course.highlights),
      validity: course.validity || '',
      facultyName: course.facultyName || '',
      facultyImage: sealAssetPath(course.facultyImage),
      mainCategory: course.mainCategory || '',
      categoryName: course.categoryName || '',
      isLive: Boolean(course.isLive),
      isRecorded: Boolean(course.isRecorded),
      liveClassesCount: Number(course.liveClassesCount) || 0,
      recordedClassesCount: Number(course.recordedClassesCount) || 0,
    },
    topics,
    extraNotes,
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    next();
  });

  const sessionLimiter = createRateLimiter(60, 60_000);
  const catalogLimiter = createRateLimiter(120, 60_000);
  const mediaLimiter = createRateLimiter(700, 60_000);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  /* ===== POST /_gw/session — Issue Encrypted Ephemeral Browser Session ===== */
  app.post('/_gw/session', sessionLimiter, (req, res) => {
    if (!isSameOriginBrowserRequest(req)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    if (req.headers['x-sw-client'] !== '1') {
      return res.status(403).json({ error: 'Invalid client handshake' });
    }
    const keyBuf = crypto.randomBytes(32);
    const sessionPayload: GatewaySession = {
      k: keyBuf.toString('base64'),
      ua: hashUa(req.headers['user-agent']),
      exp: Date.now() + 2 * 60 * 60_000,
    };
    const token = sealHandle(sessionPayload as unknown as Record<string, unknown>);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ token, key: sessionPayload.k });
  });

  /* ===== GET /_gw/catalog — Encrypted Batches Catalog ===== */
  app.get('/_gw/catalog', catalogLimiter, async (req, res) => {
    if (!isSameOriginBrowserRequest(req)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const sessionKey = verifyGatewaySession(req);
    if (!sessionKey) {
      return res.status(401).json({ error: 'Session expired' });
    }

    const cacheKey = 'catalog:raw';
    let rawData = getFreshCache<UpstreamBatch[]>(cacheKey);

    if (!rawData) {
      try {
        const { response } = await safeFetch(`${UPSTREAM_ORIGIN}/api/batches`, {
          headers: { Referer: `${UPSTREAM_ORIGIN}/` },
          retries: 2,
          timeoutMs: 15000,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const json = (await response.json()) as { state?: string; data?: UpstreamBatch[] };
        if (json.state !== 'success' || !Array.isArray(json.data)) {
          throw new Error('Invalid catalog payload');
        }
        rawData = json.data;
        setJsonCache(cacheKey, rawData, 5 * 60_000);
      } catch {
        const stale = getStaleCache<UpstreamBatch[]>(cacheKey);
        if (!stale) {
          return res.status(502).json({ error: 'Catalog temporarily unavailable' });
        }
        rawData = stale;
      }
    }

    const sealedItems = transformCatalog(rawData);
    const encrypted = sealWithKey(sessionKey, JSON.stringify({ items: sealedItems }));
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ e: encrypted });
  });

  /* ===== GET /_gw/course/:ref — Encrypted Subject & Lecture Tree ===== */
  app.get('/_gw/course/:ref', catalogLimiter, async (req, res) => {
    if (!isSameOriginBrowserRequest(req)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const sessionKey = verifyGatewaySession(req);
    if (!sessionKey) {
      return res.status(401).json({ error: 'Session expired' });
    }

    const refHandle = unsealHandle<{ id?: string; s1?: string | null; s2?: string | null; exp?: number }>(
      req.params.ref,
    );
    if (!refHandle || !refHandle.id || !SAFE_ID_RE.test(refHandle.id)) {
      return res.status(400).json({ error: 'Invalid course reference' });
    }

    const params = new URLSearchParams();
    if (refHandle.s2 && SAFE_PARAM_RE.test(refHandle.s2)) params.set('s2', refHandle.s2);
    if (refHandle.s1 && SAFE_PARAM_RE.test(refHandle.s1)) params.set('s1', refHandle.s1);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const cacheKey = `course:${refHandle.id}:${qs}`;

    let rawDetail = getFreshCache<UpstreamClassesData>(cacheKey);
    if (!rawDetail) {
      try {
        const { response } = await safeFetch(
          `${UPSTREAM_ORIGIN}/api/batches/${encodeURIComponent(refHandle.id)}/classes${qs}`,
          {
            headers: { Referer: `${UPSTREAM_ORIGIN}/` },
            retries: 2,
            timeoutMs: 18000,
          },
        );
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const json = (await response.json()) as { state?: string; data?: UpstreamClassesData };
        if (json.state !== 'success' || !json.data) {
          throw new Error('Invalid course payload');
        }
        rawDetail = json.data;
        setJsonCache(cacheKey, rawDetail, 3 * 60_000);
      } catch {
        const stale = getStaleCache<UpstreamClassesData>(cacheKey);
        if (!stale) {
          return res.status(502).json({ error: 'Course content unavailable' });
        }
        rawDetail = stale;
      }
    }

    const transformed = transformCourseDetail(req.params.ref, rawDetail);
    const encrypted = sealWithKey(sessionKey, JSON.stringify(transformed));
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ e: encrypted });
  });

  /* ===== GET /_gw/asset/:handle — Sealed Banner, Faculty Image & PDF Proxy ===== */
  app.get('/_gw/asset/:handle', mediaLimiter, async (req, res) => {
    if (!isSameOriginBrowserRequest(req)) {
      return res.status(403).end();
    }
    const decoded = unsealHandle<{ k?: string; t?: string; u?: string; exp?: number }>(
      req.params.handle,
    );
    if (!decoded || (decoded.exp && Date.now() > decoded.exp)) {
      return res.status(403).end();
    }

    let targetUrl = '';
    const extraHeaders: Record<string, string> = {};
    if (decoded.k === 'f' && decoded.t && SAFE_TOKEN_RE.test(decoded.t)) {
      targetUrl = `${UPSTREAM_ORIGIN}/api/file?t=${encodeURIComponent(decoded.t)}`;
      extraHeaders.Referer = `${UPSTREAM_ORIGIN}/`;
    } else if (decoded.k === 'u' && decoded.u) {
      const parsed = parseSafeUpstreamUrl(decoded.u);
      if (!parsed) return res.status(400).end();
      targetUrl = parsed.toString();
    } else {
      return res.status(400).end();
    }

    if (typeof req.headers.range === 'string' && /^bytes=\d*-\d*$/.test(req.headers.range)) {
      extraHeaders.Range = req.headers.range;
    }

    const abortController = new AbortController();
    try {
      const { response } = await safeFetch(targetUrl, {
        headers: extraHeaders,
        retries: 1,
        timeoutMs: 30000,
        signal: abortController.signal,
      });

      if (!response.ok && response.status !== 206) {
        return res.status(response.status).end();
      }

      const rawType = (response.headers.get('content-type') || 'application/octet-stream').toLowerCase();
      const isDownload = req.query.download === '1';
      const isPdfHint = req.query.type === 'pdf';

      // If an image handle returned non-image text/plain error (like broken bannerSquare), fail cleanly so img fallback fires!
      if (!isDownload && !isPdfHint && decoded.k === 'u' && !rawType.startsWith('image/')) {
        return res.status(404).end();
      }
      if (!isDownload && !isPdfHint && rawType.startsWith('text/')) {
        return res.status(404).end();
      }

      const contentType =
        rawType === 'application/octet-stream' && (isDownload || isPdfHint)
          ? 'application/pdf'
          : rawType;

      res.status(response.status);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'private, max-age=3600');

      const len = response.headers.get('content-length');
      if (len) res.setHeader('Content-Length', len);
      const acceptRanges = response.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
      const contentRange = response.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);

      if (isDownload) {
        const name = sanitizeFilename(req.query.name, 'study-notes');
        const ext = contentType.includes('pdf') ? '.pdf' : '';
        const finalName = ext && !name.toLowerCase().endsWith('.pdf') ? `${name}${ext}` : name;
        res.setHeader('Content-Disposition', `attachment; filename="${finalName}"`);
      }

      return await pipeWebStream(response, res, abortController);
    } catch {
      if (!res.headersSent) return res.status(502).end();
    }
  });

  /* ===== GET /_gw/media/:handle — Sealed HLS & MP4 Video Proxy ===== */
  app.get('/_gw/media/:handle', mediaLimiter, async (req, res) => {
    if (!isSameOriginBrowserRequest(req)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const decoded = unsealHandle<{ k?: string; t?: string; u?: string; exp?: number }>(
      req.params.handle,
    );
    if (!decoded || (decoded.exp && Date.now() > decoded.exp)) {
      return res.status(403).json({ error: 'Media handle expired' });
    }

    const useProxyFlag = req.query.p === '1';
    let targetUrl = '';
    const extraHeaders: Record<string, string> = {};

    if (decoded.k === 'st' && decoded.t && SAFE_TOKEN_RE.test(decoded.t)) {
      targetUrl = `${UPSTREAM_ORIGIN}/api/stream?t=${encodeURIComponent(decoded.t)}${
        useProxyFlag ? '&proxy=1' : ''
      }`;
      extraHeaders.Referer = `${UPSTREAM_ORIGIN}/`;
    } else if (decoded.k === 'su' && decoded.u) {
      const parsed = parseSafeUpstreamUrl(decoded.u);
      if (!parsed) return res.status(400).json({ error: 'Invalid media target' });
      targetUrl = parsed.toString();
    } else {
      return res.status(400).json({ error: 'Invalid media handle' });
    }

    if (typeof req.headers.range === 'string' && /^bytes=\d*-\d*$/.test(req.headers.range)) {
      extraHeaders.Range = req.headers.range;
    }

    const abortController = new AbortController();
    try {
      const { response, finalUrl } = await safeFetch(targetUrl, {
        headers: extraHeaders,
        retries: 1,
        timeoutMs: 25000,
        signal: abortController.signal,
      });

      if (!response.ok && response.status !== 206) {
        return res.status(response.status).json({ error: `Media unavailable (${response.status})` });
      }

      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      const isM3u8 =
        contentType.includes('mpegurl') || finalUrl.toLowerCase().includes('.m3u8');

      if (isM3u8) {
        const text = await response.text();
        if (text.trimStart().startsWith('#EXTM3U')) {
          const rewritten = rewriteM3u8Playlist(text, finalUrl, useProxyFlag);
          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          return res.send(rewritten);
        }
        res.setHeader('Content-Type', contentType || 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        return res.send(text);
      }

      res.status(response.status);
      res.setHeader('Content-Type', contentType || 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-store');

      const len = response.headers.get('content-length');
      if (len) res.setHeader('Content-Length', len);
      const acceptRanges = response.headers.get('accept-ranges');
      if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);
      const contentRange = response.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);

      if (req.query.download === '1') {
        const fileName = sanitizeFilename(req.query.name, 'lecture.mp4');
        const finalName = fileName.toLowerCase().endsWith('.mp4') ? fileName : `${fileName}.mp4`;
        res.setHeader('Content-Disposition', `attachment; filename="${finalName}"`);
      }

      return await pipeWebStream(response, res, abortController);
    } catch {
      if (!res.headersSent) {
        return res.status(502).json({ error: 'Stream unavailable' });
      }
    }
  });

  app.use('/_gw', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use('/assets/aistudio', (_req, res) => {
    res.status(404).end();
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { maxAge: '1d' }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SelectionWay server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
