import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { PdfSession } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

interface PdfViewerModalProps {
  session: PdfSession | null;
  onClose: () => void;
}

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({ session, onClose }) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const pagesWrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);

  const [numPages, setNumPages] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const downloadHref = session
    ? `${session.url}${session.url.includes('?') ? '&' : '?'}download=1&type=pdf&name=${encodeURIComponent(
        session.title || 'study-notes',
      )}`
    : '#';

  // Load PDF document when session changes
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setNumPages(0);
    setPageNum(1);
    setPageInput('1');
    setZoom(1);
    setRotation(0);

    const loadingTask = pdfjsLib.getDocument({
      url: session.url,
      withCredentials: false,
    });

    const loadDoc = async () => {
      try {
        const doc = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }
        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        setLoading(false);
      } catch (err) {
        if (!cancelled) {
          setLoading(false);
          setError(err instanceof Error ? err.message : 'Unable to load PDF preview');
        }
      }
    };

    loadDoc();

    return () => {
      cancelled = true;
      pdfDocRef.current = null;
      void loadingTask.destroy();
    };
  }, [session]);

  // Render active page at sharp DPR + Zoom + Rotation
  const renderPage = useCallback(async () => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    const container = pagesWrapRef.current;
    if (!doc || !canvas || !container || loading || numPages === 0) return;

    setRendering(true);
    try {
      const page = await doc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1, rotation });
      const availableWidth = Math.max(container.clientWidth - 32, 300);
      const fitScale = Math.min(availableWidth / baseViewport.width, 2.2);
      const dpr = Math.min(window.devicePixelRatio || 1.5, 2);
      const renderScale = fitScale * zoom * dpr;
      const cssScale = fitScale * zoom;

      const viewport = page.getViewport({ scale: renderScale, rotation });
      const cssViewport = page.getViewport({ scale: cssScale, rotation });

      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${Math.floor(cssViewport.width)}px`;
      canvas.style.height = `${Math.floor(cssViewport.height)}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    } catch {
      // Ignore canceled render tasks on rapid zoom/page switch
    } finally {
      setRendering(false);
    }
  }, [loading, numPages, pageNum, zoom, rotation]);

  useEffect(() => {
    renderPage();
  }, [renderPage]);

  useEffect(() => {
    setPageInput(String(pageNum));
  }, [pageNum]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Keyboard navigation inside PDF modal
  useEffect(() => {
    if (!session) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        setPageNum((p) => Math.min(numPages, p + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        setPageNum((p) => Math.max(1, p - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session, numPages, onClose]);

  if (!session) return null;

  const handlePageJump = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageInput, 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= numPages) {
      setPageNum(parsed);
    } else {
      setPageInput(String(pageNum));
    }
  };

  const toggleFullscreen = () => {
    if (!modalRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      modalRef.current.requestFullscreen().catch(() => {});
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={session.title}
    >
      <div
        ref={modalRef}
        className="w-full max-w-5xl h-[92vh] rounded-2xl overflow-hidden bg-white dark:bg-[#0c121c] border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#101722]">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-5 h-5 text-sky-600 dark:text-[#00bfff] shrink-0" />
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {session.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={downloadHref}
              download
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 dark:bg-[#00bfff] text-white dark:text-slate-950 text-xs font-bold hover:opacity-90 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Save PDF
            </a>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close PDF viewer"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Interactive Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1621]">
          {/* Page Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPageNum((p) => Math.max(1, p - 1))}
              disabled={pageNum <= 1 || loading}
              aria-label="Previous page"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <form onSubmit={handlePageJump} className="flex items-center gap-1.5">
              <input
                type="text"
                inputMode="numeric"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                aria-label="Current page number"
                className="w-12 h-7 text-center font-mono-tabular text-xs font-semibold rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white outline-none focus:border-sky-500"
              />
              <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                / {numPages || '—'}
              </span>
            </form>

            <button
              type="button"
              onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
              disabled={pageNum >= numPages || loading}
              aria-label="Next page"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Zoom & Rotate Controls */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
              disabled={zoom <= 0.5 || loading}
              aria-label="Zoom out"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ZoomOut className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setZoom(1)}
              className="px-2.5 h-7 rounded-md border border-slate-200 dark:border-slate-700 font-mono-tabular text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              title="Reset to Fit Width"
            >
              {Math.round(zoom * 100)}%
            </button>

            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
              disabled={zoom >= 2.5 || loading}
              aria-label="Zoom in"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              disabled={loading}
              aria-label="Rotate page 90 degrees"
              className="inline-flex items-center gap-1 px-2.5 h-7 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <RotateCw className="w-3.5 h-3.5" />
              Rotate
            </button>
          </div>
        </div>

        {/* Canvas Viewport */}
        <div
          ref={pagesWrapRef}
          className="flex-1 overflow-auto bg-slate-200/80 dark:bg-[#070b11] p-4 flex flex-col items-center"
        >
          {loading && (
            <div className="my-auto flex flex-col items-center gap-3 text-slate-600 dark:text-slate-300">
              <Loader2 className="w-9 h-9 animate-spin text-sky-600 dark:text-[#00bfff]" />
              <p className="text-sm font-medium">Loading PDF document...</p>
            </div>
          )}

          {error && (
            <div className="my-auto max-w-md text-center bg-white dark:bg-[#101722] p-6 rounded-2xl border border-slate-200 dark:border-slate-800">
              <p className="text-sm font-semibold text-slate-900 dark:text-white mb-2">
                Preview could not be rendered
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">{error}</p>
              <a
                href={downloadHref}
                download
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 dark:bg-[#00bfff] text-white dark:text-slate-950 text-xs font-bold"
              >
                <Download className="w-4 h-4" />
                Download PDF Directly
              </a>
            </div>
          )}

          {!loading && !error && (
            <div className="relative shadow-xl rounded-lg overflow-hidden bg-white">
              {rendering && (
                <div className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-slate-900/75 text-white text-xs font-medium flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Rendering
                </div>
              )}
              <canvas ref={canvasRef} className="block" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
