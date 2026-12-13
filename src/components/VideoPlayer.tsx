import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Headphones,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Server,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { PlaySession } from '../types';

interface VideoPlayerProps {
  session: PlaySession;
  savedPos: number;
  isCompleted: boolean;
  speed: number;
  hasPrev: boolean;
  hasNext: boolean;
  onSavePos: (key: string, seconds: number) => void;
  onMarkComplete: (key: string, forceComplete?: boolean) => void;
  onChangeSpeed: (speed: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onNotify: (msg: string) => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

function safeFilename(name: string, ext: string): string {
  const clean = (name || 'lecture')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return `${clean || 'lecture'}.${ext}`;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  session,
  savedPos,
  isCompleted,
  speed,
  hasPrev,
  hasNext,
  onSavePos,
  onMarkComplete,
  onChangeSpeed,
  onPrev,
  onNext,
  onNotify,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const hideTimerRef = useRef<number>(0);
  const dlAbortRef = useRef<AbortController | null>(null);
  const resumeTargetRef = useRef<number>(savedPos);

  const [useProxy, setUseProxy] = useState<boolean>(session.useProxy);
  const [activeQuality, setActiveQuality] = useState<string>(session.selectedQuality);
  const [hlsLevels, setHlsLevels] = useState<{ index: number; label: string }[]>([]);
  const [selectedHlsLevel, setSelectedHlsLevel] = useState<number>(-1);

  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [statusText, setStatusText] = useState('Connecting...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);

  const [showControls, setShowControls] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [audioOnly, setAudioOnly] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [dlProgress, setDlProgress] = useState<number | null>(null);

  const retriesRef = useRef(0);
  const mediaRetriesRef = useRef(0);

  useEffect(() => {
    setUseProxy(session.useProxy);
    setActiveQuality(session.selectedQuality);
    setSelectedHlsLevel(-1);
    setErrorMsg(null);
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    resumeTargetRef.current = savedPos;
    retriesRef.current = 0;
    mediaRetriesRef.current = 0;
  }, [session.key, session.selectedQuality, session.useProxy, savedPos]);

  const activeSource = useMemo(() => {
    if (activeQuality !== 'hls' && session.recordings.length > 0) {
      const match =
        session.recordings.find((r) => r.quality === activeQuality) || session.recordings[0];
      return { url: match.url, mode: 'mp4' as const, label: match.quality };
    }
    if (session.classLink) {
      return { url: session.classLink, mode: 'hls' as const, label: 'Auto' };
    }
    if (session.recordings.length > 0) {
      return {
        url: session.recordings[0].url,
        mode: 'mp4' as const,
        label: session.recordings[0].quality,
      };
    }
    return null;
  }, [activeQuality, session]);

  const revealControls = useCallback(() => {
    setShowControls(true);
    window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) {
        setShowControls(false);
      }
    }, 3000);
  }, []);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !activeSource) {
      setBuffering(false);
      setErrorMsg('No playable video stream available for this lecture.');
      return;
    }

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    vid.pause();
    vid.removeAttribute('src');
    vid.load();

    setBuffering(true);
    setErrorMsg(null);
    setHlsLevels([]);
    setStatusText(useProxy ? 'Server 2' : 'Server 1');

    const sep = activeSource.url.includes('?') ? '&' : '?';
    const streamUrl = `${activeSource.url}${useProxy ? `${sep}p=1` : ''}${
      useProxy ? '&' : sep
    }_r=${Date.now()}`;

    const applyResumeAndSpeed = () => {
      vid.playbackRate = speed || 1;
      const target = resumeTargetRef.current;
      resumeTargetRef.current = 0;
      if (target > 4 && vid.duration && target < vid.duration - 8) {
        try {
          vid.currentTime = target;
        } catch {
          // ignore
        }
      }
    };

    if (activeSource.mode === 'mp4') {
      vid.src = streamUrl;
      vid.onloadedmetadata = () => {
        applyResumeAndSpeed();
        setBuffering(false);
        setStatusText(`MP4 · ${activeSource.label}`);
        vid.play().catch(() => {});
      };
      vid.onerror = () => {
        setBuffering(false);
        if (session.classLink && retriesRef.current === 0) {
          retriesRef.current += 1;
          setActiveQuality('hls');
          onNotify('Switching to adaptive stream...');
        } else {
          setErrorMsg('Stream failed to load. Try switching Server 1 / Server 2 or Quality.');
        }
      };
      return () => {
        vid.onloadedmetadata = null;
        vid.onerror = null;
      };
    }

    if (Hls.isSupported()) {
      const hls = new Hls({
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        backBufferLength: 15,
        maxBufferHole: 1.5,
        nudgeMaxRetry: 10,
        enableWorker: false,
        manifestLoadingTimeOut: 15000,
        manifestLoadingMaxRetry: 3,
        levelLoadingTimeOut: 15000,
        levelLoadingMaxRetry: 3,
        fragLoadingTimeOut: 15000,
        fragLoadingMaxRetry: 4,
      });
      hlsRef.current = hls;

      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        retriesRef.current = 0;
        setBuffering(false);
        setStatusText(useProxy ? 'Server 2 · HD' : 'Server 1 · HD');
        const levels = (data.levels || []).map((lv, idx) => ({
          index: idx,
          label: lv.height ? `${lv.height}p` : `L${idx + 1}`,
        }));
        setHlsLevels(levels);
        vid.onloadedmetadata = applyResumeAndSpeed;
        vid.play().catch(() => {});
      });

      hls.on(Hls.Events.FRAG_LOADED, () => {
        setBuffering(false);
      });

      hls.on(Hls.Events.ERROR, (_, data) => {
        const code = data?.response?.code || 0;
        if (!data.fatal) {
          if (data.details === 'bufferStalledError' || data.details === 'bufferNudgeOnStall') {
            setBuffering(true);
            try {
              hls.startLoad(vid.currentTime);
            } catch {
              // ignore
            }
          }
          return;
        }

        if (vid.currentTime > 2) {
          resumeTargetRef.current = Math.floor(vid.currentTime);
        }

        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetriesRef.current < 2) {
          mediaRetriesRef.current += 1;
          if (mediaRetriesRef.current === 2) hls.swapAudioCodec();
          hls.recoverMediaError();
          return;
        }

        if (retriesRef.current < 2) {
          retriesRef.current += 1;
          setUseProxy((prev) => !prev);
          onNotify('Switching backup route...');
          return;
        }

        if (session.recordings.length > 0 && activeQuality === 'hls') {
          setActiveQuality(session.recordings[0].quality);
          onNotify(`Switched to ${session.recordings[0].quality} MP4`);
          return;
        }

        setBuffering(false);
        setErrorMsg(
          code === 400 || code === 404
            ? 'This lecture stream is unavailable on the server.'
            : `Playback error (${code || data.details}). Tap Retry.`,
        );
      });

      hls.loadSource(streamUrl);
      hls.attachMedia(vid);

      return () => {
        hls.destroy();
        hlsRef.current = null;
      };
    }

    if (vid.canPlayType('application/vnd.apple.mpegurl')) {
      vid.src = streamUrl;
      vid.onloadedmetadata = () => {
        applyResumeAndSpeed();
        setBuffering(false);
        vid.play().catch(() => {});
      };
      return () => {
        vid.onloadedmetadata = null;
      };
    }

    setBuffering(false);
    setErrorMsg('HLS playback is not supported in this browser.');
    return undefined;
  }, [activeSource, useProxy, reloadNonce, session.key, session.classLink, session.recordings, activeQuality, speed, onNotify]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = speed || 1;
  }, [speed]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = volume;
      videoRef.current.muted = muted;
    }
  }, [volume, muted]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    let lastSavedAt = 0;

    const onPlay = () => {
      setPlaying(true);
      setBuffering(false);
      revealControls();
    };
    const onPause = () => {
      setPlaying(false);
      setShowControls(true);
      if (vid.duration && vid.currentTime > 4) {
        onSavePos(session.key, Math.floor(vid.currentTime));
      }
    };
    const onWaiting = () => setBuffering(true);
    const onPlaying = () => setBuffering(false);
    const onTimeUpdate = () => {
      setCurrentTime(vid.currentTime || 0);
      setDuration(vid.duration || 0);
      if (vid.buffered && vid.buffered.length > 0) {
        setBufferedEnd(vid.buffered.end(vid.buffered.length - 1));
      }
      if (vid.duration && vid.currentTime >= vid.duration * 0.9 && !isCompleted) {
        onMarkComplete(session.key, true);
      }
      if (Date.now() - lastSavedAt > 4000 && vid.duration && vid.currentTime > 4) {
        lastSavedAt = Date.now();
        onSavePos(session.key, Math.floor(vid.currentTime));
      }
    };
    const onEnded = () => {
      onMarkComplete(session.key, true);
      onSavePos(session.key, 0);
      if (hasNext) onNext();
    };

    vid.addEventListener('play', onPlay);
    vid.addEventListener('pause', onPause);
    vid.addEventListener('waiting', onWaiting);
    vid.addEventListener('playing', onPlaying);
    vid.addEventListener('timeupdate', onTimeUpdate);
    vid.addEventListener('ended', onEnded);
    return () => {
      vid.removeEventListener('play', onPlay);
      vid.removeEventListener('pause', onPause);
      vid.removeEventListener('waiting', onWaiting);
      vid.removeEventListener('playing', onPlaying);
      vid.removeEventListener('timeupdate', onTimeUpdate);
      vid.removeEventListener('ended', onEnded);
    };
  }, [session.key, isCompleted, hasNext, onMarkComplete, onNext, onSavePos, revealControls]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const togglePlay = useCallback(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) vid.play().catch(() => {});
    else vid.pause();
    revealControls();
  }, [revealControls]);

  const seekBy = useCallback(
    (delta: number) => {
      const vid = videoRef.current;
      if (!vid || !Number.isFinite(vid.duration)) return;
      vid.currentTime = Math.min(Math.max(0, vid.currentTime + delta), vid.duration);
      revealControls();
    },
    [revealControls],
  );

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    const vid = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {
        if (vid?.webkitEnterFullscreen) vid.webkitEnterFullscreen();
      });
    } else if (vid?.webkitEnterFullscreen) {
      vid.webkitEnterFullscreen();
    }
  }, []);

  const togglePip = useCallback(async () => {
    const vid = videoRef.current;
    if (!vid || !document.pictureInPictureEnabled) {
      onNotify('Picture-in-Picture is unavailable');
      return;
    }
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await vid.requestPictureInPicture();
    } catch {
      onNotify('Could not open Picture-in-Picture');
    }
  }, [onNotify]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        seekBy(-10);
      } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
        e.preventDefault();
        seekBy(10);
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((m) => !m);
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [seekBy, toggleFullscreen, togglePlay]);

  const handleSeekBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const vid = videoRef.current;
    if (!vid || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(Math.max(0, (e.clientX - rect.left) / rect.width), 1);
    vid.currentTime = ratio * duration;
    setCurrentTime(vid.currentTime);
    revealControls();
  };

  const handleDownloadVideo = async () => {
    if (!activeSource) return;

    if (dlAbortRef.current) {
      dlAbortRef.current.abort();
      dlAbortRef.current = null;
      setDlProgress(null);
      onNotify('Download cancelled');
      return;
    }

    if (activeSource.mode === 'mp4') {
      const sep = activeSource.url.includes('?') ? '&' : '?';
      const dlUrl = `${activeSource.url}${sep}download=1&name=${encodeURIComponent(
        safeFilename(session.title, 'mp4'),
      )}`;
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = safeFilename(session.title, 'mp4');
      document.body.appendChild(a);
      a.click();
      a.remove();
      onNotify('MP4 download started');
      return;
    }

    const controller = new AbortController();
    dlAbortRef.current = controller;
    setDlProgress(0);
    onNotify('Preparing video download...');

    try {
      let mediaUrl = '';
      if (hlsRef.current && hlsRef.current.levels?.length) {
        const idx =
          hlsRef.current.currentLevel >= 0
            ? hlsRef.current.currentLevel
            : Math.max(0, hlsRef.current.loadLevel);
        const lv = hlsRef.current.levels[idx] || hlsRef.current.levels[0];
        if (lv?.url) {
          mediaUrl = Array.isArray(lv.url) ? lv.url[0] : lv.url;
        }
      }

      if (!mediaUrl) {
        const sep = activeSource.url.includes('?') ? '&' : '?';
        const masterUrl = useProxy ? `${activeSource.url}${sep}p=1` : activeSource.url;
        const masterRes = await fetch(masterUrl, { signal: controller.signal });
        const masterText = await masterRes.text();
        const lines = masterText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l && !l.startsWith('#'));
        if (!lines.length) throw new Error('Empty playlist');
        mediaUrl = masterText.includes('#EXT-X-STREAM-INF')
          ? new URL(lines[0], window.location.origin).toString()
          : masterUrl;
      }

      const mediaRes = await fetch(mediaUrl, { signal: controller.signal });
      const mediaText = await mediaRes.text();
      const segs = mediaText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#'))
        .map((l) => new URL(l, window.location.origin).toString());

      if (!segs.length) throw new Error('No segments');

      const chunks = new Array<ArrayBuffer>(segs.length);
      let done = 0;
      let cursor = 0;

      const worker = async () => {
        while (cursor < segs.length) {
          const idx = cursor++;
          const r = await fetch(segs[idx], { signal: controller.signal });
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          chunks[idx] = await r.arrayBuffer();
          done++;
          setDlProgress(Math.round((done / segs.length) * 100));
        }
      };

      await Promise.all(Array.from({ length: Math.min(4, segs.length) }, worker));
      const blob = new Blob(chunks, { type: 'video/mp2t' });
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = safeFilename(session.title, 'ts');
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 15000);
      onNotify('Video saved');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        onNotify('Download failed — try switching Server');
      }
    } finally {
      dlAbortRef.current = null;
      setDlProgress(null);
    }
  };

  const playedPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPct = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;

  return (
    <div className="space-y-3">
      {/* 16:9 Cinema Box */}
      <div
        ref={containerRef}
        onMouseMove={revealControls}
        onTouchStart={revealControls}
        className={`relative w-full overflow-hidden rounded-2xl bg-black border border-slate-300/60 dark:border-white/[0.1] shadow-2xl select-none group ${
          audioOnly ? 'h-24 flex items-center justify-center' : 'aspect-video'
        }`}
      >
        <video
          ref={videoRef}
          playsInline
          preload="auto"
          onClick={togglePlay}
          className={`w-full h-full object-contain ${audioOnly ? 'hidden' : 'block'}`}
        />

        {audioOnly && (
          <div className="flex items-center gap-3 text-slate-200 px-4">
            <Headphones className="w-5 h-5 text-[#00bfff]" />
            <span className="text-xs sm:text-sm font-semibold truncate">{session.title}</span>
          </div>
        )}

        {buffering && !errorMsg && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/25 pointer-events-none">
            <Loader2 className="w-9 h-9 text-[#00bfff] animate-spin" />
          </div>
        )}

        {errorMsg && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/90 px-6 text-center z-20">
            <p className="text-sm font-semibold text-white max-w-md">{errorMsg}</p>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  retriesRef.current = 0;
                  setReloadNonce((n) => n + 1);
                }}
                className="h-8 px-3.5 rounded-lg bg-[#00bfff] text-slate-950 text-xs font-bold"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => setUseProxy((p) => !p)}
                className="h-8 px-3.5 rounded-lg bg-white/15 text-white text-xs font-semibold"
              >
                Switch to {useProxy ? 'Server 1' : 'Server 2'}
              </button>
            </div>
          </div>
        )}

        {/* Center Minimal Overlay */}
        {!audioOnly && !errorMsg && (
          <div
            className={`absolute inset-0 flex items-center justify-center gap-6 pointer-events-none transition-opacity duration-200 ${
              showControls || !playing ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                seekBy(-10);
              }}
              aria-label="Rewind 10 seconds"
              className="pointer-events-auto w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-md border border-white/15 transition-transform active:scale-95"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                togglePlay();
              }}
              aria-label={playing ? 'Pause' : 'Play'}
              className="pointer-events-auto w-12 h-12 rounded-full bg-[#00bfff]/95 hover:bg-[#00bfff] text-slate-950 flex items-center justify-center shadow-lg transition-transform active:scale-95"
            >
              {playing ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Play className="w-5 h-5 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                seekBy(10);
              }}
              aria-label="Forward 10 seconds"
              className="pointer-events-auto w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-md border border-white/15 transition-transform active:scale-95"
            >
              <RotateCw className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Slim Bottom Control Bar */}
        <div
          className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/60 to-transparent pt-6 pb-2 px-3 transition-opacity duration-200 ${
            showControls || !playing || audioOnly ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          {/* Razor-thin Seek Bar */}
          <div
            onClick={handleSeekBarClick}
            role="slider"
            aria-label="Seek timeline"
            aria-valuemin={0}
            aria-valuemax={Math.floor(duration)}
            aria-valuenow={Math.floor(currentTime)}
            tabIndex={0}
            className="relative h-1 hover:h-1.5 w-full rounded-full bg-white/25 cursor-pointer mb-2 transition-all group/seek"
          >
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-white/40"
              style={{ width: `${bufferedPct}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-[#00bfff]"
              style={{ width: `${playedPct}%` }}
            >
              <span className="absolute right-0 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white shadow scale-0 group-hover/seek:scale-100 transition-transform" />
            </div>
          </div>

          {/* Slim Single-Row Icons */}
          <div className="flex items-center justify-between gap-2 text-white">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={playing ? 'Pause' : 'Play'}
                className="w-7 h-7 rounded-md hover:bg-white/15 flex items-center justify-center transition-colors"
              >
                {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="w-7 h-7 rounded-md hover:bg-white/15 flex items-center justify-center transition-colors"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>

              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setVolume(v);
                  setMuted(v === 0);
                }}
                aria-label="Volume"
                className="hidden sm:block w-14 h-1 accent-[#00bfff] cursor-pointer"
              />

              <span className="font-mono-tabular text-[11px] text-slate-200 whitespace-nowrap ml-1">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>

            <div className="flex items-center gap-1">
              <select
                value={speed}
                onChange={(e) => onChangeSpeed(parseFloat(e.target.value))}
                aria-label="Playback speed"
                className="h-6 bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold rounded px-1.5 outline-none cursor-pointer"
              >
                {[0.75, 1, 1.25, 1.5, 1.75, 2].map((s) => (
                  <option key={s} value={s} className="text-slate-900">
                    {s}x
                  </option>
                ))}
              </select>

              {activeSource?.mode === 'hls' && hlsLevels.length > 0 && (
                <select
                  value={selectedHlsLevel}
                  onChange={(e) => {
                    const idx = parseInt(e.target.value, 10);
                    setSelectedHlsLevel(idx);
                    if (hlsRef.current) hlsRef.current.currentLevel = idx;
                  }}
                  aria-label="Quality"
                  className="h-6 bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold rounded px-1.5 outline-none cursor-pointer"
                >
                  <option value={-1} className="text-slate-900">
                    Auto
                  </option>
                  {hlsLevels.map((lv) => (
                    <option key={lv.index} value={lv.index} className="text-slate-900">
                      {lv.label}
                    </option>
                  ))}
                </select>
              )}

              {session.recordings.length > 0 && (
                <select
                  value={activeQuality}
                  onChange={(e) => {
                    if (videoRef.current && videoRef.current.currentTime > 2) {
                      resumeTargetRef.current = Math.floor(videoRef.current.currentTime);
                    }
                    setActiveQuality(e.target.value);
                  }}
                  aria-label="Source quality"
                  className="h-6 bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold rounded px-1.5 outline-none cursor-pointer"
                >
                  {session.classLink && (
                    <option value="hls" className="text-slate-900">
                      HLS
                    </option>
                  )}
                  {session.recordings.map((r) => (
                    <option key={r.quality} value={r.quality} className="text-slate-900">
                      {r.quality}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={togglePip}
                aria-label="Picture in Picture"
                className="hidden sm:flex w-7 h-7 rounded-md hover:bg-white/15 items-center justify-center transition-colors"
              >
                <PictureInPicture2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                className="w-7 h-7 rounded-md hover:bg-white/15 flex items-center justify-center transition-colors"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Slim Lecture Info & Control Strip */}
      <div className="glass-card rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-sky-600 dark:text-[#00bfff] truncate">
              {session.topic} · {statusText}
              {session.teacher ? ` · ${session.teacher}` : ''}
            </p>
            <h1 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-snug mt-0.5">
              {session.title}
            </h1>
          </div>
        </div>

        {/* Slim Action Controls */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08]">
          <div className="inline-flex items-center rounded-lg bg-slate-100 dark:bg-white/[0.06] p-0.5">
            <button
              type="button"
              onClick={() => {
                if (videoRef.current && videoRef.current.currentTime > 2) {
                  resumeTargetRef.current = Math.floor(videoRef.current.currentTime);
                }
                setUseProxy(false);
              }}
              className={`h-7 px-2.5 rounded-md text-[11px] font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                !useProxy
                  ? 'bg-white dark:bg-[#00bfff] text-slate-900 dark:text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Server className="w-3 h-3" />
              Server 1
            </button>
            <button
              type="button"
              onClick={() => {
                if (videoRef.current && videoRef.current.currentTime > 2) {
                  resumeTargetRef.current = Math.floor(videoRef.current.currentTime);
                }
                setUseProxy(true);
              }}
              className={`h-7 px-2.5 rounded-md text-[11px] font-bold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                useProxy
                  ? 'bg-white dark:bg-[#00bfff] text-slate-900 dark:text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Server className="w-3 h-3" />
              Server 2
            </button>
          </div>

          <button
            type="button"
            onClick={onPrev}
            disabled={!hasPrev}
            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-white/10 whitespace-nowrap"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>

          <button
            type="button"
            onClick={onNext}
            disabled={!hasNext}
            className="h-8 px-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[11px] font-bold disabled:opacity-40 inline-flex items-center gap-1 hover:opacity-90 whitespace-nowrap"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onMarkComplete(session.key)}
            className={`h-8 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border whitespace-nowrap transition-colors ${
              isCompleted
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            {isCompleted ? 'Completed' : 'Mark Done'}
          </button>

          <button
            type="button"
            onClick={() => setAudioOnly((a) => !a)}
            className={`h-8 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border whitespace-nowrap transition-colors ${
              audioOnly
                ? 'bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-[#00bfff]'
                : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
            }`}
          >
            {audioOnly ? <Tv className="w-3.5 h-3.5" /> : <Headphones className="w-3.5 h-3.5" />}
            {audioOnly ? 'Video' : 'Audio'}
          </button>

          <button
            type="button"
            onClick={handleDownloadVideo}
            className="h-8 px-2.5 rounded-lg bg-sky-500/10 border border-sky-500/30 text-sky-700 dark:text-[#00bfff] text-[11px] font-bold inline-flex items-center gap-1 hover:bg-sky-500/20 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {dlProgress !== null ? `${dlProgress}%` : 'Save'}
          </button>

          <button
            type="button"
            onClick={() => {
              if (videoRef.current && videoRef.current.currentTime > 2) {
                resumeTargetRef.current = Math.floor(videoRef.current.currentTime);
              }
              retriesRef.current = 0;
              setReloadNonce((n) => n + 1);
            }}
            aria-label="Reload stream"
            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/10 text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-white/10 whitespace-nowrap"
          >
            <RefreshCw className="w-3 h-3" />
            Reload
          </button>
        </div>
      </div>
    </div>
  );
};
