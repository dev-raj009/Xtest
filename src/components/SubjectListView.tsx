import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  PlayCircle,
  Search,
} from 'lucide-react';
import type { BatchDetail, PdfSession, UserProgressState } from '../types';
import { SubjectIcon } from './SvgIcons';

interface SubjectListViewProps {
  batch: BatchDetail;
  loading: boolean;
  error: string | null;
  progress: UserProgressState;
  onBackHome: () => void;
  onRetry: () => void;
  onSelectSubject: (topicName: string) => void;
  onOpenPdf: (pdf: PdfSession) => void;
}

export const SubjectListView: React.FC<SubjectListViewProps> = ({
  batch,
  loading,
  error,
  progress,
  onBackHome,
  onRetry,
  onSelectSubject,
  onOpenPdf,
}) => {
  const [activeTab, setActiveTab] = useState<'subjects' | 'pdfs'>('subjects');
  const [searchQuery, setSearchQuery] = useState('');
  const [facultyImgErr, setFacultyImgErr] = useState(false);

  const doneCount = useMemo(
    () => batch.lectures.filter((l) => Boolean(progress.done[l.key])).length,
    [batch.lectures, progress.done],
  );
  const totalVideos = batch.lectures.length;
  const totalPdfs = batch.allPdfs.length;
  const completionPct = totalVideos > 0 ? Math.round((doneCount * 100) / totalVideos) : 0;

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return batch.topics;
    return batch.topics.filter((t) => t.topicName.toLowerCase().includes(q));
  }, [batch.topics, searchQuery]);

  const filteredPdfs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return batch.allPdfs;
    return batch.allPdfs.filter((p) =>
      `${p.name} ${p.topic || ''}`.toLowerCase().includes(q),
    );
  }, [batch.allPdfs, searchQuery]);

  return (
    <div className="max-w-5xl mx-auto px-4 pt-5 pb-28">
      {/* Header */}
      <div className="flex items-start gap-3 mb-5">
        <button
          type="button"
          onClick={onBackHome}
          aria-label="Back to batches"
          className="mt-0.5 w-10 h-10 shrink-0 rounded-xl glass-card flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-sky-400 dark:hover:border-[#00bfff] transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-center flex-wrap gap-x-2 text-xs font-semibold text-sky-600 dark:text-[#00bfff]">
            <span>{batch.mainCategory || 'Batch'}</span>
            {batch.categoryName && batch.categoryName !== batch.mainCategory && (
              <>
                <span aria-hidden="true">·</span>
                <span>{batch.categoryName}</span>
              </>
            )}
            {batch.facultyName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{batch.facultyName}</span>
              </>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white leading-tight mt-0.5">
            {batch.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {batch.topics.length} Subjects · {totalVideos} Videos · {totalPdfs} PDFs
            {batch.validity ? ` · Validity: ${batch.validity.trim()}` : ''}
          </p>
        </div>

        {batch.facultyImage && !facultyImgErr && (
          <img
            src={batch.facultyImage}
            alt={batch.facultyName || 'Faculty'}
            referrerPolicy="no-referrer"
            onError={() => setFacultyImgErr(true)}
            className="hidden sm:block w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-white/15 shrink-0"
          />
        )}
      </div>

      {loading && (
        <div className="py-20 flex flex-col items-center justify-center gap-3">
          <div className="w-10 h-10 rounded-full border-3 border-slate-200 dark:border-slate-800 border-t-sky-500 dark:border-t-[#00bfff] animate-spin" />
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Loading subjects and syllabus...
          </p>
        </div>
      )}

      {!loading && error && (
        <div className="glass-card rounded-2xl p-8 text-center">
          <p className="text-base font-bold text-slate-900 dark:text-white">
            Could not load batch subjects
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 mb-4">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="px-5 py-2.5 rounded-xl bg-sky-600 dark:bg-[#00bfff] text-white dark:text-slate-950 text-xs font-bold"
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !error && (
        <>
          {/* Progress & Highlights Glass Panel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-5">
            <div
              className={`glass-card rounded-2xl p-4 flex flex-col justify-center ${
                batch.highlights.length > 0 ? 'lg:col-span-6' : 'lg:col-span-12'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold mb-2">
                <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                  Course Progress · {doneCount} of {totalVideos} videos completed
                </span>
                <span className="text-sky-600 dark:text-[#00bfff] font-mono-tabular">
                  {completionPct}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200/70 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 transition-all duration-500"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
              {((batch.liveClassesCount || 0) > 0 || (batch.recordedClassesCount || 0) > 0) && (
                <div className="flex items-center gap-4 mt-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                  {(batch.liveClassesCount || 0) > 0 && (
                    <span>{batch.liveClassesCount} Planned Live Classes</span>
                  )}
                  {(batch.recordedClassesCount || 0) > 0 && (
                    <span>{batch.recordedClassesCount} Recorded Lectures</span>
                  )}
                </div>
              )}
            </div>

            {batch.highlights.length > 0 && (
              <div className="lg:col-span-6 glass-card rounded-2xl p-4">
                <h2 className="text-xs font-extrabold text-slate-900 dark:text-white mb-2">
                  Batch Highlights
                </h2>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {batch.highlights.slice(0, 4).map((hl, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span className="line-clamp-1">{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Search & Tab Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div className="inline-flex items-center p-1 rounded-xl glass-card self-start">
              <button
                type="button"
                onClick={() => setActiveTab('subjects')}
                className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                  activeTab === 'subjects'
                    ? 'bg-sky-600 dark:bg-[#00bfff] text-white dark:text-slate-950 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                All Subjects ({batch.topics.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('pdfs')}
                className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                  activeTab === 'pdfs'
                    ? 'bg-sky-600 dark:bg-[#00bfff] text-white dark:text-slate-950 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                All Batch PDFs ({totalPdfs})
              </button>
            </div>

            <div className="relative flex-1 sm:max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={activeTab === 'subjects' ? 'Search subjects...' : 'Search PDFs...'}
                className="w-full h-10 pl-10 pr-4 rounded-xl glass-card text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-sky-500 dark:focus:border-[#00bfff]"
              />
            </div>
          </div>

          {activeTab === 'subjects' ? (
            filteredTopics.length === 0 ? (
              <div className="glass-card rounded-2xl p-10 text-center">
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                  No subjects match your search.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredTopics.map((topic) => {
                  const topicLectures = batch.lectures.filter(
                    (l) => l.topicName === topic.topicName,
                  );
                  const topicDone = topicLectures.filter((l) => Boolean(progress.done[l.key])).length;
                  const topicPct =
                    topicLectures.length > 0
                      ? Math.round((topicDone * 100) / topicLectures.length)
                      : 0;

                  return (
                    <button
                      key={topic.topicId}
                      type="button"
                      onClick={() => onSelectSubject(topic.topicName)}
                      className="group glass-card rounded-2xl p-4 sm:p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-400 dark:hover:border-[#00bfff] flex flex-col gap-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <SubjectIcon topicName={topic.topicName} className="w-12 h-12 shrink-0" />
                        <span className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/[0.06] flex items-center justify-center text-slate-400 group-hover:text-sky-600 dark:group-hover:text-[#00bfff] group-hover:translate-x-0.5 transition-all">
                          <ArrowRight className="w-4 h-4" />
                        </span>
                      </div>

                      <div>
                        <h2 className="text-base font-extrabold text-slate-900 dark:text-white leading-snug line-clamp-2">
                          {topic.topicName}
                        </h2>
                        <div className="flex items-center flex-wrap gap-3 mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                          <span className="inline-flex items-center gap-1.5">
                            <PlayCircle className="w-3.5 h-3.5 text-sky-600 dark:text-[#00bfff]" />
                            {topic.lectureCount} {topic.lectureCount === 1 ? 'Video' : 'Videos'}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-amber-500" />
                            {topic.pdfCount} {topic.pdfCount === 1 ? 'PDF' : 'PDFs'}
                          </span>
                        </div>
                      </div>

                      <div className="mt-auto pt-1 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                          <span>{topicDone} completed</span>
                          <span>{topicPct}%</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-200/70 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 transition-all duration-300"
                            style={{ width: `${topicPct}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )
          ) : (
            <div className="space-y-3">
              {filteredPdfs.length === 0 ? (
                <div className="glass-card rounded-2xl p-10 text-center">
                  <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                    No PDF notes found in this batch.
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
                        {pdf.topic && (
                          <p className="text-xs font-semibold text-sky-600 dark:text-[#00bfff] truncate">
                            {pdf.topic}
                          </p>
                        )}
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {pdf.name}
                        </h3>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenPdf({ url: pdf.url, title: pdf.name })}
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
          )}
        </>
      )}
    </div>
  );
};
