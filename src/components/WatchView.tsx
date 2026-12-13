import React, { useMemo } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Download,
  FileText,
  Play,
  Star,
} from 'lucide-react';
import type {
  BatchDetail,
  LectureItem,
  PdfSession,
  PlaySession,
  UserProgressState,
} from '../types';
import { SelectionWayLogo } from './SvgIcons';
import { VideoPlayer } from './VideoPlayer';

interface WatchViewProps {
  batch: BatchDetail;
  session: PlaySession;
  progress: UserProgressState;
  onBackToVideos: () => void;
  onSelectLecture: (lecture: LectureItem) => void;
  onOpenPdf: (pdf: PdfSession) => void;
  onToggleDone: (key: string, forceComplete?: boolean) => void;
  onToggleStar: (key: string) => void;
  onSavePos: (key: string, seconds: number) => void;
  onChangeSpeed: (speed: number) => void;
  onNotify: (msg: string) => void;
}

export const WatchView: React.FC<WatchViewProps> = ({
  batch,
  session,
  progress,
  onBackToVideos,
  onSelectLecture,
  onOpenPdf,
  onToggleDone,
  onToggleStar,
  onSavePos,
  onChangeSpeed,
  onNotify,
}) => {
  const subjectPlayable = useMemo(
    () =>
      batch.lectures.filter(
        (l) => l.topicName === session.topic && (Boolean(l.classLink) || l.recordings.length > 0),
      ),
    [batch.lectures, session.topic],
  );

  const activeIdx = useMemo(
    () => subjectPlayable.findIndex((l) => l.key === session.key),
    [session.key, subjectPlayable],
  );

  const isDone = Boolean(progress.done[session.key]);
  const isStar = Boolean(progress.star[session.key]);
  const fallbackBackdrop = batch.banner || batch.bannerSquare || '';

  return (
    <div className="max-w-6xl mx-auto px-4 pt-4 pb-28">
      {/* Top Watch Navigation */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <button
          type="button"
          onClick={onBackToVideos}
          className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl glass-card text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-sky-400 dark:hover:border-[#00bfff] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="truncate max-w-[200px] sm:max-w-md">
            Back to {session.topic || 'Videos'}
          </span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onToggleStar(session.key)}
            aria-label={isStar ? 'Unstar lecture' : 'Star lecture'}
            className={`h-9 px-3 rounded-xl glass-card inline-flex items-center gap-1.5 text-xs font-bold transition-colors ${
              isStar
                ? 'text-amber-500 border-amber-400/50'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${isStar ? 'fill-current' : ''}`} />
            <span className="hidden sm:inline">{isStar ? 'Starred' : 'Star'}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleDone(session.key)}
            className={`h-9 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors border ${
              isDone
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                : 'glass-card text-slate-700 dark:text-slate-200 hover:border-emerald-500/50'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            <span>{isDone ? 'Completed' : 'Mark Done'}</span>
          </button>
        </div>
      </div>

      {/* Main 16:9 Theater Player + Playlist Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-4">
          <VideoPlayer
            session={session}
            savedPos={progress.pos[session.key] || 0}
            isCompleted={isDone}
            speed={progress.speed || 1}
            hasPrev={activeIdx > 0}
            hasNext={activeIdx >= 0 && activeIdx < subjectPlayable.length - 1}
            onSavePos={onSavePos}
            onMarkComplete={onToggleDone}
            onChangeSpeed={onChangeSpeed}
            onPrev={() => {
              if (activeIdx > 0) onSelectLecture(subjectPlayable[activeIdx - 1]);
            }}
            onNext={() => {
              if (activeIdx >= 0 && activeIdx < subjectPlayable.length - 1) {
                onSelectLecture(subjectPlayable[activeIdx + 1]);
              }
            }}
            onNotify={onNotify}
          />

          {/* Lecture Notes & PDFs */}
          {session.pdfs.length > 0 && (
            <section className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  Class Notes &amp; PDFs
                </h2>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                  {session.pdfs.length} {session.pdfs.length === 1 ? 'file' : 'files'}
                </span>
              </div>

              <div className="space-y-2">
                {session.pdfs.map((pdf, idx) => (
                  <div
                    key={`${pdf.url}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-xl bg-slate-100/80 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] p-2.5 sm:p-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                        {pdf.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenPdf({ url: pdf.url, title: `${session.title} — ${pdf.name}` })
                        }
                        className="h-8 px-3 rounded-lg bg-sky-600 dark:bg-[#00bfff] text-white dark:text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        View
                      </button>
                      <a
                        href={`${pdf.url}${pdf.url.includes('?') ? '&' : '?'}download=1&type=pdf&name=${encodeURIComponent(
                          pdf.name,
                        )}`}
                        download
                        className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Save
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Up Next in Subject */}
        <aside className="lg:col-span-4 glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-slate-200/70 dark:border-white/[0.08]">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-sky-600 dark:text-[#00bfff] truncate">
                {batch.title}
              </p>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                {session.topic}
              </h2>
            </div>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
              {activeIdx + 1}/{subjectPlayable.length}
            </span>
          </div>

          <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
            {subjectPlayable.map((item, idx) => {
              const active = item.key === session.key;
              const itemDone = Boolean(progress.done[item.key]);
              const thumb = item.thumbnail || fallbackBackdrop;

              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectLecture(item)}
                  className={`w-full text-left rounded-xl p-2 flex items-center gap-3 transition-colors border ${
                    active
                      ? 'bg-sky-500/10 dark:bg-[#00bfff]/15 border-sky-500/50 dark:border-[#00bfff]/60'
                      : 'border-transparent hover:bg-slate-100/80 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="relative w-24 aspect-video rounded-lg bg-slate-900 overflow-hidden shrink-0">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover opacity-80"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-slate-800">
                        <SelectionWayLogo size={24} />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                      {active ? (
                        <span className="px-1.5 py-0.5 rounded bg-[#00bfff] text-slate-950 text-[10px] font-extrabold">
                          Playing
                        </span>
                      ) : (
                        <Play className="w-4 h-4 text-white fill-current" />
                      )}
                    </div>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      <span>Class {idx + 1}</span>
                      {itemDone && (
                        <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 font-bold">
                          · <Check className="w-3 h-3" /> Done
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug mt-0.5">
                      {item.title}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
};
