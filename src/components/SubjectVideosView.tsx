import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Check,
  Download,
  FileText,
  Play,
  Search,
  Star,
} from 'lucide-react';
import type {
  BatchDetail,
  LectureItem,
  PdfSession,
  UserProgressState,
} from '../types';
import { SelectionWayLogo, SubjectIcon } from './SvgIcons';

interface SubjectVideosViewProps {
  batch: BatchDetail;
  topicName: string;
  progress: UserProgressState;
  onBackToSubjects: () => void;
  onOpenWatch: (lecture: LectureItem, quality?: string) => void;
  onOpenPdf: (pdf: PdfSession) => void;
  onToggleDone: (key: string) => void;
  onToggleStar: (key: string) => void;
}

type VideoFilter = 'all' | 'todo' | 'done' | 'starred' | 'pdfs';

function formatPos(sec: number): string {
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

function formatDate(raw?: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const SubjectVideosView: React.FC<SubjectVideosViewProps> = ({
  batch,
  topicName,
  progress,
  onBackToSubjects,
  onOpenWatch,
  onOpenPdf,
  onToggleDone,
  onToggleStar,
}) => {
  const [filter, setFilter] = useState<VideoFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [bannerErr, setBannerErr] = useState(false);

  const subjectLectures = useMemo(
    () => batch.lectures.filter((l) => l.topicName === topicName),
    [batch.lectures, topicName],
  );

  const subjectPdfs = useMemo(() => {
    const list: { name: string; url: string; lectureTitle: string }[] = [];
    subjectLectures.forEach((l) => {
      l.pdfs.forEach((p) => {
        list.push({ name: p.name, url: p.url, lectureTitle: l.title });
      });
    });
    return list;
  }, [subjectLectures]);

  const doneCount = useMemo(
    () => subjectLectures.filter((l) => Boolean(progress.done[l.key])).length,
    [subjectLectures, progress.done],
  );
  const starCount = useMemo(
    () => subjectLectures.filter((l) => Boolean(progress.star[l.key])).length,
    [subjectLectures, progress.star],
  );

  const filteredLectures = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjectLectures.filter((l) => {
      const isDone = Boolean(progress.done[l.key]);
      const isStar = Boolean(progress.star[l.key]);
      if (filter === 'todo' && isDone) return false;
      if (filter === 'done' && !isDone) return false;
      if (filter === 'starred' && !isStar) return false;
      if (q && !`${l.title} ${l.teacher}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [filter, progress.done, progress.star, searchQuery, subjectLectures]);

  const filteredPdfs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjectPdfs.filter(
      (p) => !q || `${p.name} ${p.lectureTitle}`.toLowerCase().includes(q),
    );
  }, [searchQuery, subjectPdfs]);

  // Distinct landscape banner for video thumbnails (falls back to bannerSquare if needed)
  const videoBackdrop = batch.banner || batch.bannerSquare || '';
  const facultyThumb = batch.facultyImage || '';

  return (
    <div className="max-w-5xl mx-auto px-4 pt-5 pb-28">
      {/* Header */}
      <div className="flex items-start gap-3 mb-5">
        <button
          type="button"
          onClick={onBackToSubjects}
          aria-label="Back to subjects"
          className="mt-0.5 w-10 h-10 shrink-0 rounded-xl glass-card flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-sky-400 dark:hover:border-[#00bfff] transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <SubjectIcon topicName={topicName} className="w-11 h-11 shrink-0 mt-0.5" />

        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-sky-600 dark:text-[#00bfff] truncate">
            {batch.title}
          </p>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">
            {topicName}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {subjectLectures.length} Videos · {subjectPdfs.length} PDFs · {doneCount} completed
          </p>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="space-y-3 mb-6">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search videos or PDFs in ${topicName}...`}
            className="w-full h-11 pl-10 pr-4 rounded-xl glass-card text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-sky-500 dark:focus:border-[#00bfff]"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {(
            [
              { id: 'all', label: 'All Videos', count: subjectLectures.length },
              { id: 'todo', label: 'To Do', count: subjectLectures.length - doneCount },
              { id: 'done', label: 'Completed', count: doneCount },
              { id: 'starred', label: 'Starred', count: starCount },
              { id: 'pdfs', label: 'Subject PDFs', count: subjectPdfs.length },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`shrink-0 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors border ${
                  active
                    ? 'bg-sky-600 dark:bg-[#00bfff] border-transparent text-white dark:text-slate-950 shadow-sm'
                    : 'glass-card text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <span>{tab.label}</span>
                <span className="tabular-nums opacity-80">{tab.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {filter === 'pdfs' ? (
        <div className="space-y-3">
          {filteredPdfs.length === 0 ? (
            <div className="glass-card rounded-2xl p-10 text-center">
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                No PDF notes available in this subject.
              </p>
            </div>
          ) : (
            filteredPdfs.map((pdf, idx) => (
              <div
                key={`${pdf.url}-${idx}`}
                className="glass-card rounded-2xl p-4 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-sky-600 dark:text-[#00bfff] truncate">
                      {pdf.lectureTitle}
                    </p>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {pdf.name}
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenPdf({ url: pdf.url, title: `${pdf.lectureTitle} — ${pdf.name}` })
                    }
                    className="h-9 px-3.5 rounded-xl bg-slate-900 dark:bg-[#00bfff] text-white dark:text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    View
                  </button>
                  <a
                    href={`${pdf.url}${pdf.url.includes('?') ? '&' : '?'}download=1&type=pdf&name=${encodeURIComponent(
                      pdf.name,
                    )}`}
                    download
                    className="h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-white/10 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Save
                  </a>
                </div>
              </div>
            ))
          )}
        </div>
      ) : filteredLectures.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center">
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            No videos match your filter.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredLectures.map((lecture, idx) => {
            const isDone = Boolean(progress.done[lecture.key]);
            const isStar = Boolean(progress.star[lecture.key]);
            const savedSec = progress.pos[lecture.key] || 0;
            const thumbSrc = lecture.thumbnail || (!bannerErr ? videoBackdrop : '') || '';
            const hasPlayable = Boolean(lecture.classLink) || lecture.recordings.length > 0;
            const topQuality =
              lecture.recordings[lecture.recordings.length - 1]?.quality ||
              (lecture.classLink ? 'HD' : '');
            const dateStr = formatDate(lecture.date);

            return (
              <article
                key={lecture.key}
                className={`glass-card rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 ${
                  isDone
                    ? 'border-emerald-400/50 dark:border-emerald-500/40'
                    : 'hover:border-sky-400 dark:hover:border-[#00bfff]/60'
                }`}
              >
                {/* 16:9 Video Thumbnail */}
                <button
                  type="button"
                  disabled={!hasPlayable}
                  onClick={() => hasPlayable && onOpenWatch(lecture)}
                  className="group relative w-full aspect-video bg-slate-950 overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00bfff] disabled:cursor-default"
                >
                  {thumbSrc ? (
                    <img
                      src={thumbSrc}
                      alt={lecture.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() => setBannerErr(true)}
                      className="w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#0d1526] via-[#13233d] to-[#060911] flex items-center justify-center">
                      <SelectionWayLogo size={54} className="opacity-45" />
                    </div>
                  )}

                  {!lecture.thumbnail && facultyThumb && (
                    <img
                      src={facultyThumb}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="absolute right-3 bottom-0 h-[78%] w-auto object-contain drop-shadow-2xl pointer-events-none opacity-95"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/25" />

                  <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 text-[11px] font-bold text-white">
                    <span className="px-2.5 py-1 rounded-lg bg-black/60 backdrop-blur-md border border-white/15 tabular-nums">
                      Class {String(idx + 1).padStart(2, '0')}
                    </span>
                    {topQuality && (
                      <span className="px-2 py-0.5 rounded-md bg-[#00bfff] text-slate-950 font-extrabold">
                        {topQuality}
                      </span>
                    )}
                  </div>

                  {hasPlayable && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="w-13 h-13 rounded-full bg-black/50 backdrop-blur-md border border-white/35 text-white flex items-center justify-center shadow-xl group-hover:scale-110 group-hover:bg-[#00bfff] group-hover:text-slate-950 group-hover:border-transparent transition-all duration-200">
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      </span>
                    </div>
                  )}

                  <div className="absolute bottom-2.5 inset-x-3 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-200">
                    <span className="truncate">{lecture.teacher || topicName}</span>
                    {isDone ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400 font-bold shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        Watched
                      </span>
                    ) : savedSec > 5 ? (
                      <span className="font-mono-tabular text-amber-300 shrink-0">
                        Resume {formatPos(savedSec)}
                      </span>
                    ) : null}
                  </div>
                </button>

                <div className="flex-1 flex flex-col p-4 gap-3">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex-1 min-w-0">
                      {dateStr && (
                        <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                          <Calendar className="w-3 h-3" />
                          <span>{dateStr}</span>
                        </p>
                      )}
                      <button
                        type="button"
                        disabled={!hasPlayable}
                        onClick={() => hasPlayable && onOpenWatch(lecture)}
                        className="text-left block w-full"
                      >
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug line-clamp-2 hover:text-sky-600 dark:hover:text-[#00bfff] transition-colors">
                          {lecture.title}
                        </h3>
                      </button>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleStar(lecture.key)}
                        aria-label={isStar ? 'Remove star' : 'Star lecture'}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                          isStar
                            ? 'text-amber-500 bg-amber-500/15'
                            : 'text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-white/10'
                        }`}
                      >
                        <Star className={`w-4 h-4 ${isStar ? 'fill-current' : ''}`} />
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleDone(lecture.key)}
                        aria-label={isDone ? 'Mark incomplete' : 'Mark complete'}
                        className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors ${
                          isDone
                            ? 'bg-emerald-500 border-emerald-500 text-white'
                            : 'border-slate-300 dark:border-white/15 text-transparent hover:border-emerald-500'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.07]">
                    {hasPlayable ? (
                      <button
                        type="button"
                        onClick={() => onOpenWatch(lecture)}
                        className="h-9 px-3.5 rounded-xl bg-gradient-to-r from-sky-600 to-cyan-600 dark:from-[#00bfff] dark:to-sky-400 text-white dark:text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-95 whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Watch Video</span>
                      </button>
                    ) : (
                      <span className="text-xs font-medium text-slate-400">Stream unavailable</span>
                    )}

                    {lecture.pdfs.map((pdf, pIdx) => (
                      <button
                        key={`${pdf.url}-${pIdx}`}
                        type="button"
                        onClick={() =>
                          onOpenPdf({
                            url: pdf.url,
                            title: `${lecture.title} — ${pdf.name}`,
                          })
                        }
                        className="h-9 px-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-amber-500/20 whitespace-nowrap"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span className="max-w-[130px] truncate">{pdf.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
