import type { BatchSummary } from '../types';

interface SessionState {
  token: string;
  cryptoKey: CryptoKey;
}

let activeSession: SessionState | null = null;
let pendingSessionPromise: Promise<SessionState> | null = null;

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function base64UrlToBytes(b64u: string): Uint8Array<ArrayBuffer> {
  const padded = b64u.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64u.length + 3) % 4);
  return base64ToBytes(padded);
}

async function initSession(): Promise<SessionState> {
  if (pendingSessionPromise) return pendingSessionPromise;

  pendingSessionPromise = (async () => {
    const res = await fetch('/_gw/session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-SW-Client': '1',
      },
      body: '{}',
    });
    if (!res.ok) {
      throw new Error(`Handshake failed (${res.status})`);
    }
    const { token, key } = (await res.json()) as { token: string; key: string };
    const rawKey = base64ToBytes(key);
    const cryptoKey = await window.crypto.subtle.importKey(
      'raw',
      rawKey,
      { name: 'AES-GCM' },
      false,
      ['decrypt'],
    );
    activeSession = { token, cryptoKey };
    return activeSession;
  })();

  try {
    return await pendingSessionPromise;
  } finally {
    pendingSessionPromise = null;
  }
}

async function getSession(forceRefresh = false): Promise<SessionState> {
  if (!forceRefresh && activeSession) return activeSession;
  return initSession();
}

async function decryptEnvelope<T>(key: CryptoKey, sealed: string): Promise<T> {
  const parts = sealed.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted payload');
  }
  const iv = base64UrlToBytes(parts[0]);
  const tag = base64UrlToBytes(parts[1]);
  const cipher = base64UrlToBytes(parts[2]);

  const combined = new Uint8Array(new ArrayBuffer(cipher.length + tag.length));
  combined.set(cipher, 0);
  combined.set(tag, cipher.length);

  const decrypted = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv, tagLength: 128 },
    key,
    combined,
  );
  const jsonText = new TextDecoder().decode(decrypted);
  return JSON.parse(jsonText) as T;
}

async function fetchSealedJson<T>(path: string, retries = 2): Promise<T> {
  let forceNewSession = false;
  let lastErr: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const session = await getSession(forceNewSession);
      forceNewSession = false;

      const res = await fetch(path, {
        headers: {
          'X-SW-Token': session.token,
          'X-SW-Ts': String(Date.now()),
        },
      });

      if (res.status === 401) {
        forceNewSession = true;
        continue;
      }
      if (!res.ok) {
        throw new Error(`Request failed (${res.status})`);
      }

      const body = (await res.json()) as { e?: string };
      if (!body.e) {
        throw new Error('Invalid response');
      }
      return await decryptEnvelope<T>(session.cryptoKey, body.e);
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 550 * (attempt + 1)));
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Unable to fetch data');
}

export async function fetchCatalog(): Promise<BatchSummary[]> {
  const res = await fetchSealedJson<{ items: BatchSummary[] }>('/_gw/catalog');
  return res.items || [];
}

export interface SealedCourseResponse {
  ref: string;
  course: {
    title: string;
    shortDescription: string;
    banner: string | null;
    bannerSquare: string | null;
    highlights: string[];
    validity: string;
    facultyName: string;
    facultyImage: string | null;
    mainCategory: string;
    categoryName: string;
    isLive: boolean;
    isRecorded: boolean;
    liveClassesCount: number;
    recordedClassesCount: number;
  };
  topics: {
    topicId: string;
    topicName: string;
    classes: {
      id: string;
      title: string;
      teacherName: string;
      date?: string;
      classLink: string;
      thumbnail?: string;
      recordings: { quality: string; url: string }[];
      pdfs: { name: string; url: string }[];
    }[];
  }[];
  extraNotes: { name: string; url: string; topic?: string }[];
}

export async function fetchCourseDetail(ref: string): Promise<SealedCourseResponse> {
  return fetchSealedJson<SealedCourseResponse>(`/_gw/course/${encodeURIComponent(ref)}`);
}
