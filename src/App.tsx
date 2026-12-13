import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Flame,
  Home,
  Menu,
  Moon,
  Play,
  PlayCircle,
  Search,
  Sun,
  User,
  X,
} from 'lucide-react';
import { BatchCard } from './components/BatchCard';
import { PdfViewerModal } from './components/PdfViewerModal';
import { SplashScreen } from './components/SplashScreen';
import { SubjectListView } from './components/SubjectListView';
import { SubjectVideosView } from './components/SubjectVideosView';
import {
  LiveBatchesSvg,
  MyBatchesSvg,
  RecordedBatchesSvg,
  SelectionWayLogo,
} from './components/SvgIcons';
import { WatchView } from './components/WatchView';
import { fetchCatalog, fetchCourseDetail } from './lib/gateway';
import type {
  BatchDetail,
  BatchSummary,
  LectureItem,
  PdfResource,
  PdfSession,
  PlaySession,
  UserProgressState,
} from './types';

const STORAGE_KEY = 'sw_user_prefs_v2';

const DEFAULT_PROGRESS: UserProgressState = {
  done: {},
  pos: {},
  star: {},
  enrolled: {},
  speed: 1,
  theme: 'dark',
  userName: 'Student',
  last: null,
};

function loadProgress(): UserProgressState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    return { ...DEFAULT_PROGRESS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

type ScreenView = 'home' | 'subjects' | 'subject-videos' | 'watch';
type HomeTab = 'home' | 'free' | 'batches';
type BatchModeFilter = 'all' | 'my' | 'live' | 'recorded';

export default function App() {
  const [showSplash, setShowSplash] = useState(true);
  const [progress, setProgress] = useState<UserProgressState>(loadProgress);

  const [screen, setScreen] = useState<ScreenView>('home');
  const [homeTab, setHomeTab] = useState<HomeTab>('home');
  const [modeFilter, setModeFilter] = useState<BatchModeFilter>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [batchesLoading, setBatchesLoading] = useState(true);
  const [batchesError, setBatchesError] = useState<string | null>(null);

  const [activeBatch, setActiveBatch] = useState<BatchDetail | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);
  const [courseLoading, setCourseLoading] = useState(false);
  const [courseError, setCourseError] = useState<string | null>(null);

  const [activeSession, setActiveSession] = useState<PlaySession | null>(null);
  const [pdfSession, setPdfSession] = useState<PdfSession | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [nameInput, setNameInput] = useState(progress.userName);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number>(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2200);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // ignore storage quota errors
    }
  }, [progress]);

  useEffect(() => {
    const isDark = progress.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const meta = document.getElementById('theme-meta');
    if (meta) {
      meta.setAttribute('content', isDark ? '#000000' : '#f2f6fb');
    }
  }, [progress.theme]);

  const toggleTheme = useCallback(() => {
    setProgress((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  }, []);

  const loadBatches = useCallback(async () => {
    setBatchesLoading(true);
    setBatchesError(null);
    try {
      const items = await fetchCatalog();
      setBatches(items);
    } catch (err) {
      setBatchesError(err instanceof Error ? err.message : 'Unable to load batches');
    } finally {
      setBatchesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    batches.forEach((b) => {
      if (b.mainCategory) set.add(b.mainCategory);
    });
    return ['all', ...Array.from(set).sort()];
  }, [batches]);

  // Spotlight batches for the horizontal featured rail (those with landscape banner!)
  const spotlightBatches = useMemo(() => {
    return batches.filter((b) => Boolean(b.banner)).slice(0, 10);
  }, [batches]);

  const filteredBatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return batches.filter((b) => {
      if (homeTab === 'free' || modeFilter === 'my') {
        const isEnrolled =
          Boolean(progress.enrolled[b.title]) || progress.last?.batchTitle === b.title;
        if (!isEnrolled && modeFilter === 'my') return false;
      }
      if (modeFilter === 'live' && !b.isLive) return false;
      if (modeFilter === 'recorded' && !b.isRecorded) return false;
      if (selectedCategory !== 'all' && b.mainCategory !== selectedCategory) return false;
      if (q) {
        const hay = `${b.title} ${b.shortDescription || ''} ${b.mainCategory || ''} ${
          b.facultyName || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    batches,
    homeTab,
    modeFilter,
    progress.enrolled,
    progress.last?.batchTitle,
    searchQuery,
    selectedCategory,
  ]);

  const openBatch = useCallback(async (batch: BatchSummary, resumeLectureKey?: string) => {
    setScreen(resumeLectureKey ? 'watch' : 'subjects');
    setSelectedSubject(null);
    setCourseLoading(true);
    setCourseError(null);
    setActiveSession(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    setProgress((prev) => ({
      ...prev,
      enrolled: { ...prev.enrolled, [batch.title]: 1 },
    }));

    setActiveBatch({
      ref: batch.ref,
      title: batch.title,
      shortDescription: batch.shortDescription || undefined,
      banner: batch.banner || undefined,
      bannerSquare: batch.bannerSquare || undefined,
      highlights: [],
      facultyName: batch.facultyName || undefined,
      mainCategory: batch.mainCategory || undefined,
      categoryName: batch.categoryName || undefined,
      validity: batch.validity || undefined,
      isLive: batch.isLive,
      isRecorded: batch.isRecorded,
      topics: [],
      lectures: [],
      allPdfs: [],
    });

    try {
      const sealed = await fetchCourseDetail(batch.ref);
      const lectures: LectureItem[] = [];
      const allPdfs: PdfResource[] = [...(sealed.extraNotes || [])];

      const topics = (sealed.topics || []).map((t, tIdx) => {
        const topicName = t.topicName || `Subject ${tIdx + 1}`;
        const clsList = t.classes || [];
        let topicPdfCount = 0;

        clsList.forEach((cls, cIdx) => {
          const key = `${batch.title}:${cls.id || `${tIdx}_${cIdx}`}`;
          const pdfs: PdfResource[] = (cls.pdfs || []).filter((p) => Boolean(p.url));
          topicPdfCount += pdfs.length;

          pdfs.forEach((p) => {
            allPdfs.push({
              name: `${cls.title} — ${p.name}`,
              url: p.url,
              topic: topicName,
            });
          });

          lectures.push({
            key,
            id: cls.id || `${tIdx}_${cIdx}`,
            title: cls.title || 'Untitled Lecture',
            teacher: cls.teacherName || sealed.course.facultyName || '',
            date: cls.date,
            topicName,
            classLink: cls.classLink || '',
            thumbnail: cls.thumbnail,
            recordings: cls.recordings || [],
            pdfs,
          });
        });

        return {
          topicId: t.topicId || `${tIdx}`,
          topicName,
          lectureCount: clsList.length,
          pdfCount: topicPdfCount,
        };
      });

      const detail: BatchDetail = {
        ref: sealed.ref,
        title: sealed.course.title || batch.title,
        shortDescription: sealed.course.shortDescription || batch.shortDescription || undefined,
        banner: sealed.course.banner || batch.banner || undefined,
        bannerSquare: sealed.course.bannerSquare || batch.bannerSquare || undefined,
        highlights: sealed.course.highlights || [],
        facultyName: sealed.course.facultyName || batch.facultyName || undefined,
        facultyImage: sealed.course.facultyImage || undefined,
        mainCategory: sealed.course.mainCategory || batch.mainCategory || undefined,
        categoryName: sealed.course.categoryName || batch.categoryName || undefined,
        validity: sealed.course.validity || batch.validity || undefined,
        isLive: sealed.course.isLive,
        isRecorded: sealed.course.isRecorded,
        liveClassesCount: sealed.course.liveClassesCount,
        recordedClassesCount: sealed.course.recordedClassesCount,
        topics,
        lectures,
        allPdfs,
      };

      setActiveBatch(detail);

      if (resumeLectureKey) {
        const target = lectures.find((l) => l.key === resumeLectureKey);
        if (target) {
          setSelectedSubject(target.topicName);
          const defaultQuality = target.classLink
            ? 'hls'
            : target.recordings[0]?.quality || 'hls';
          setActiveSession({
            key: target.key,
            title: target.title,
            topic: target.topicName,
            teacher: target.teacher,
            date: target.date,
            batchRef: detail.ref,
            batchTitle: detail.title,
            classLink: target.classLink,
            recordings: target.recordings,
            pdfs: target.pdfs,
            selectedQuality: defaultQuality,
            useProxy: false,
          });
        } else {
          setScreen('subjects');
        }
      }
    } catch (err) {
      setScreen('subjects');
      setCourseError(err instanceof Error ? err.message : 'Unable to load course');
    } finally {
      setCourseLoading(false);
    }
  }, []);

  const handleOpenWatch = useCallback(
    (lecture: LectureItem, quality?: string) => {
      if (!activeBatch) return;
      const selectedQuality =
        quality || (lecture.classLink ? 'hls' : lecture.recordings[0]?.quality || 'hls');

      setSelectedSubject(lecture.topicName);
      setActiveSession({
        key: lecture.key,
        title: lecture.title,
        topic: lecture.topicName,
        teacher: lecture.teacher,
        date: lecture.date,
        batchRef: activeBatch.ref,
        batchTitle: activeBatch.title,
        classLink: lecture.classLink,
        recordings: lecture.recordings,
        pdfs: lecture.pdfs,
        selectedQuality,
        useProxy: false,
      });

      setProgress((prev) => ({
        ...prev,
        last: {
          key: lecture.key,
          title: lecture.title,
          topic: lecture.topicName,
          batchRef: activeBatch.ref,
          batchTitle: activeBatch.title,
        },
      }));

      setScreen('watch');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [activeBatch],
  );

  const handleToggleDone = useCallback(
    (key: string, forceComplete?: boolean) => {
      setProgress((prev) => {
        const nextDone = { ...prev.done };
        const currentlyDone = Boolean(nextDone[key]);
        const targetDone = forceComplete !== undefined ? forceComplete : !currentlyDone;
        if (targetDone) {
          nextDone[key] = 1;
          if (forceComplete === undefined) notify('Marked complete');
        } else {
          delete nextDone[key];
          notify('Marked incomplete');
        }
        return { ...prev, done: nextDone };
      });
    },
    [notify],
  );

  const handleToggleStar = useCallback((key: string) => {
    setProgress((prev) => {
      const nextStar = { ...prev.star };
      if (nextStar[key]) delete nextStar[key];
      else nextStar[key] = 1;
      return { ...prev, star: nextStar };
    });
  }, []);

  const handleSavePos = useCallback((key: string, seconds: number) => {
    setProgress((prev) => {
      const nextPos = { ...prev.pos };
      if (seconds > 4) nextPos[key] = seconds;
      else delete nextPos[key];
      return { ...prev, pos: nextPos };
    });
  }, []);

  const handleChangeSpeed = useCallback((speed: number) => {
    setProgress((prev) => ({ ...prev, speed }));
  }, []);

  const completedTotal = Object.keys(progress.done).length;
  const starredTotal = Object.keys(progress.star).length;
  const myBatchesCount = Object.keys(progress.enrolled).length;

  const sectionTitle = useMemo(() => {
    if (modeFilter === 'my') return 'My Batches';
    if (modeFilter === 'live') return 'Live Batches';
    if (modeFilter === 'recorded') return 'Recorded Batches';
    if (homeTab === 'free') return 'Free Access Library';
    return 'Popular Batches';
  }, [homeTab, modeFilter]);

  return (
    <div className="min-h-screen bg-[#f2f6fb] dark:bg-black text-slate-900 dark:text-slate-100 transition-colors duration-200 relative overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-64 bg-gradient-to-b from-sky-500/[0.08] via-transparent to-transparent dark:from-[#00bfff]/[0.06] dark:via-transparent dark:to-transparent"
      />

      {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}

      {/* TOP BAR MATCHING SCREENSHOT */}
      <header className="sticky top-0 z-40 h-16 border-b border-slate-200/80 dark:border-white/[0.08] bg-white/80 dark:bg-black/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto h-full px-4 flex items-center justify-between gap-4 sm:gap-8">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="md:hidden p-2 -ml-2 rounded-xl text-slate-800 dark:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors"
            >
              <Menu className="w-6 h-6" />
            </button>
            <button
              type="button"
              onClick={() => {
                setScreen('home');
                setHomeTab('home');
                setModeFilter('all');
                setActiveSession(null);
              }}
              className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
            >
              <SelectionWayLogo size={34} />
              <span className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                Selection<span className="text-sky-600 dark:text-[#00bfff]">Way</span>
              </span>
            </button>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => {
                setScreen('home');
                setHomeTab('home');
                setModeFilter('all');
              }}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white ${
                screen === 'home' && homeTab === 'home' && modeFilter === 'all'
                  ? 'text-sky-600 dark:text-[#00bfff]'
                  : ''
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => {
                setScreen('home');
                setHomeTab('home');
                setModeFilter('my');
              }}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white ${
                screen === 'home' && modeFilter === 'my'
                  ? 'text-sky-600 dark:text-[#00bfff]'
                  : ''
              }`}
            >
              My Batches
            </button>
            <button
              type="button"
              onClick={() => {
                setScreen('home');
                setHomeTab('home');
                setModeFilter('live');
              }}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white ${
                screen === 'home' && modeFilter === 'live'
                  ? 'text-sky-600 dark:text-[#00bfff]'
                  : ''
              }`}
            >
              Live
            </button>
            <button
              type="button"
              onClick={() => {
                setScreen('home');
                setHomeTab('home');
                setModeFilter('recorded');
              }}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white ${
                screen === 'home' && modeFilter === 'recorded'
                  ? 'text-sky-600 dark:text-[#00bfff]'
                  : ''
              }`}
            >
              Recorded
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={progress.theme === 'dark' ? 'Switch to white theme' : 'Switch to black theme'}
              title={progress.theme === 'dark' ? 'White Theme' : 'Black Theme'}
              className="w-10 h-10 rounded-full glass-card flex items-center justify-center text-slate-700 dark:text-slate-200 hover:border-sky-400 dark:hover:border-[#00bfff] transition-colors"
            >
              {progress.theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setNameInput(progress.userName);
                setProfileOpen(true);
              }}
              aria-label="Student profile and progress"
              className="w-10 h-10 sm:w-auto sm:px-3.5 rounded-full border-2 border-sky-500 dark:border-[#00bfff] bg-sky-50 dark:bg-[#0d1522] flex items-center justify-center gap-2 text-xs font-bold text-sky-700 dark:text-[#00bfff] transition-colors whitespace-nowrap"
            >
              <User className="w-4 h-4" />
              <span className="hidden sm:inline max-w-[100px] truncate">{progress.userName}</span>
            </button>
          </div>
        </div>
      </header>

      {/* SCREEN ROUTER */}
      {screen === 'watch' && activeBatch && activeSession ? (
        <WatchView
          batch={activeBatch}
          session={activeSession}
          progress={progress}
          onBackToVideos={() => {
            setActiveSession(null);
            setScreen(selectedSubject ? 'subject-videos' : 'subjects');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSelectLecture={(lecture) => handleOpenWatch(lecture)}
          onOpenPdf={setPdfSession}
          onToggleDone={handleToggleDone}
          onToggleStar={handleToggleStar}
          onSavePos={handleSavePos}
          onChangeSpeed={handleChangeSpeed}
          onNotify={notify}
        />
      ) : screen === 'subject-videos' && activeBatch && selectedSubject ? (
        <SubjectVideosView
          batch={activeBatch}
          topicName={selectedSubject}
          progress={progress}
          onBackToSubjects={() => {
            setSelectedSubject(null);
            setScreen('subjects');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenWatch={handleOpenWatch}
          onOpenPdf={setPdfSession}
          onToggleDone={(key) => handleToggleDone(key)}
          onToggleStar={handleToggleStar}
        />
      ) : screen === 'subjects' && activeBatch ? (
        <SubjectListView
          batch={activeBatch}
          loading={courseLoading}
          error={courseError}
          progress={progress}
          onBackHome={() => {
            setScreen('home');
            setSelectedSubject(null);
            setActiveSession(null);
          }}
          onRetry={() => {
            const match = batches.find((b) => b.ref === activeBatch.ref);
            if (match) openBatch(match);
          }}
          onSelectSubject={(topicName) => {
            setSelectedSubject(topicName);
            setScreen('subject-videos');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenPdf={setPdfSession}
        />
      ) : (
        /* HOME SCREEN MATCHING SCREENSHOTS */
        <main className="max-w-6xl mx-auto px-4 pt-5 pb-28 relative">
          {/* Greeting + Resume Banner */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
                <span>Welcome back, {progress.userName}</span>
                <svg
                  viewBox="0 0 28 28"
                  className="w-7 h-7 shrink-0 text-sky-500 dark:text-[#00bfff]"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle cx="14" cy="14" r="12" fill="currentColor" fillOpacity="0.18" />
                  <path
                    d="M9.5 14.5L12.5 17.5L18.5 11"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </h1>
            </div>

            {progress.last && (
              <button
                type="button"
                onClick={() => {
                  const hit = batches.find((b) => b.title === progress.last?.batchTitle);
                  if (hit) openBatch(hit, progress.last?.key);
                }}
                className="glass-card rounded-2xl px-4 py-2.5 flex items-center gap-3 text-left hover:border-sky-400 dark:hover:border-[#00bfff] transition-colors max-w-sm"
              >
                <span className="w-9 h-9 rounded-full bg-sky-600 dark:bg-[#00bfff] text-white dark:text-slate-950 flex items-center justify-center shrink-0">
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] font-bold text-sky-600 dark:text-[#00bfff] truncate">
                    Continue · {progress.last.batchTitle}
                  </span>
                  <span className="block text-xs font-bold text-slate-900 dark:text-white truncate">
                    {progress.last.title}
                  </span>
                </span>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            )}
          </div>

          {/* Live & Recorded Batches (3 Raised-Icon Glass Tiles matching Screenshot 1) */}
          <section className="mb-8" aria-label="Batch Modes">
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white mb-6">
              Live &amp; Recorded Batches
            </h2>
            <div className="grid grid-cols-3 gap-3 sm:gap-5 max-w-3xl">
              <button
                type="button"
                onClick={() => setModeFilter((m) => (m === 'my' ? 'all' : 'my'))}
                className={`relative glass-card rounded-2xl pt-9 pb-4 px-2.5 sm:pt-11 sm:pb-5 text-center flex flex-col items-center justify-end transition-all ${
                  modeFilter === 'my'
                    ? 'border-sky-500 dark:border-[#00bfff] ring-1 ring-sky-500/40'
                    : 'hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <div className="-mt-14 mb-2 drop-shadow-xl">
                  <MyBatchesSvg className="w-13 h-13 sm:w-16 sm:h-16" />
                </div>
                <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight">
                  My Batches
                </span>
              </button>

              <button
                type="button"
                onClick={() => setModeFilter((m) => (m === 'live' ? 'all' : 'live'))}
                className={`relative glass-card rounded-2xl pt-9 pb-4 px-2.5 sm:pt-11 sm:pb-5 text-center flex flex-col items-center justify-end transition-all ${
                  modeFilter === 'live'
                    ? 'border-rose-500 ring-1 ring-rose-500/40'
                    : 'hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <div className="-mt-14 mb-2 drop-shadow-xl">
                  <LiveBatchesSvg className="w-13 h-13 sm:w-16 sm:h-16" />
                </div>
                <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight">
                  Live Batches
                </span>
              </button>

              <button
                type="button"
                onClick={() => setModeFilter((m) => (m === 'recorded' ? 'all' : 'recorded'))}
                className={`relative glass-card rounded-2xl pt-9 pb-4 px-2.5 sm:pt-11 sm:pb-5 text-center flex flex-col items-center justify-end transition-all ${
                  modeFilter === 'recorded'
                    ? 'border-blue-500 ring-1 ring-blue-500/40'
                    : 'hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <div className="-mt-14 mb-2 drop-shadow-xl">
                  <RecordedBatchesSvg className="w-13 h-13 sm:w-16 sm:h-16" />
                </div>
                <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight">
                  Recorded Batches
                </span>
              </button>
            </div>
          </section>

          {/* Popular Batches + Featured Wide Slider */}
          <section aria-label="Batches Catalog">
            <div className="flex items-baseline justify-between gap-4 mb-3.5">
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                {sectionTitle}
              </h2>
              <div className="flex items-center gap-3">
                {modeFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setModeFilter('all')}
                    className="text-xs font-bold text-sky-600 dark:text-[#00bfff] hover:underline"
                  >
                    Show All
                  </button>
                )}
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                  {filteredBatches.length} batches
                </span>
              </div>
            </div>

            {/* Category Filter Tabs (Screenshot-Exact Glowing Cyan Active State) */}
            <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-3">
              {categories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`shrink-0 h-10 px-4 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap border transition-all ${
                      active
                        ? 'bg-sky-500/20 dark:bg-[#00a8d6]/25 border-sky-500 dark:border-[#00bfff] text-sky-800 dark:text-white shadow-[0_0_18px_-6px_rgba(0,191,255,0.5)]'
                        : 'glass-card text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/20'
                    }`}
                  >
                    {cat === 'all' ? 'All' : cat}
                  </button>
                );
              })}
            </div>

            {/* Search Input */}
            <div className="relative mb-5">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search SSC, Railways, Maths, Reasoning, Faculty..."
                className="w-full h-11 pl-10 pr-4 rounded-xl glass-card text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-sky-500 dark:focus:border-[#00bfff]"
              />
            </div>

            {/* Featured Horizontal Mini-Slider Strip (matching top of Screenshot 2 using wide `banner`) */}
            {!batchesLoading &&
              !batchesError &&
              modeFilter === 'all' &&
              selectedCategory === 'all' &&
              !searchQuery.trim() &&
              spotlightBatches.length > 0 && (
                <div className="glass-card rounded-2xl p-3 mb-6">
                  <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
                    {spotlightBatches.map((item) => (
                      <button
                        key={`spot-${item.ref}`}
                        type="button"
                        onClick={() => openBatch(item)}
                        className="shrink-0 w-56 sm:w-64 rounded-xl overflow-hidden bg-slate-900 border border-slate-200/70 dark:border-white/10 hover:border-[#00bfff] transition-all text-left group"
                      >
                        <div className="aspect-[16/9] w-full overflow-hidden bg-slate-950">
                          {item.banner && (
                            <img
                              src={item.banner}
                              alt={item.title}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          )}
                        </div>
                        <div className="px-2.5 py-2 bg-white dark:bg-[#11151e]">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] font-medium text-sky-600 dark:text-[#00bfff] truncate">
                            {item.mainCategory || 'Featured'} · Free Access
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

            {/* Main Batches Grid */}
            {batchesLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="h-80 rounded-2xl glass-card animate-pulse" />
                ))}
              </div>
            ) : batchesError ? (
              <div className="glass-card rounded-2xl p-10 text-center">
                <p className="text-base font-bold text-slate-900 dark:text-white">
                  Unable to load batches
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 mb-4">
                  {batchesError}
                </p>
                <button
                  type="button"
                  onClick={loadBatches}
                  className="px-5 py-2.5 rounded-xl bg-sky-600 dark:bg-[#00bfff] text-white dark:text-slate-950 text-xs font-bold"
                >
                  Retry
                </button>
              </div>
            ) : filteredBatches.length === 0 ? (
              <div className="glass-card rounded-2xl p-10 text-center">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  {modeFilter === 'my' && myBatchesCount === 0
                    ? 'You have not opened any batch yet. Explore any batch to add it here.'
                    : 'No batches match your search or category filter.'}
                </p>
                {modeFilter !== 'all' && (
                  <button
                    type="button"
                    onClick={() => {
                      setModeFilter('all');
                      setSelectedCategory('all');
                      setSearchQuery('');
                    }}
                    className="mt-4 px-4 py-2 rounded-xl bg-sky-600 dark:bg-[#00bfff] text-white dark:text-slate-950 text-xs font-bold"
                  >
                    Browse All Batches
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredBatches.map((batch) => (
                  <BatchCard
                    key={batch.ref}
                    batch={batch}
                    onExplore={(b) => openBatch(b)}
                    onStartLearning={(b) => openBatch(b)}
                  />
                ))}
              </div>
            )}
          </section>
        </main>
      )}

      {/* FLOATING GLASS BOTTOM NAVIGATION BAR (MATCHING SCREENSHOT, NO TEST RANKING) */}
      <nav
        aria-label="Primary Mobile Navigation"
        className="md:hidden fixed bottom-2.5 inset-x-3 z-40 h-[62px] rounded-full glass-dock flex items-center justify-around px-2"
      >
        <button
          type="button"
          onClick={() => {
            setScreen('home');
            setHomeTab('home');
            setModeFilter('all');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`flex flex-col items-center justify-center gap-0.5 px-6 py-1.5 rounded-full transition-all ${
            screen === 'home' && homeTab === 'home' && modeFilter === 'all'
              ? 'text-sky-600 dark:text-[#00bfff] bg-sky-500/10 dark:bg-[#00bfff]/12 border border-sky-500/70 dark:border-[#00bfff]'
              : 'text-slate-500 dark:text-slate-400 border border-transparent'
          }`}
        >
          <Home className="w-5 h-5" />
          <span className="text-[11px] font-bold whitespace-nowrap">Home</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setScreen('home');
            setHomeTab('free');
            setModeFilter('my');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`flex flex-col items-center justify-center gap-0.5 px-5 py-1.5 rounded-full transition-all ${
            screen === 'home' && (homeTab === 'free' || modeFilter === 'my')
              ? 'text-sky-600 dark:text-[#00bfff] bg-sky-500/10 dark:bg-[#00bfff]/12 border border-sky-500/70 dark:border-[#00bfff]'
              : 'text-slate-500 dark:text-slate-400 border border-transparent'
          }`}
        >
          <Flame className="w-5 h-5" />
          <span className="text-[11px] font-bold whitespace-nowrap">Free Access</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setScreen('home');
            setHomeTab('batches');
            setModeFilter('all');
            window.setTimeout(() => searchInputRef.current?.focus(), 100);
          }}
          className={`flex flex-col items-center justify-center gap-0.5 px-6 py-1.5 rounded-full transition-all ${
            screen === 'home' && homeTab === 'batches'
              ? 'text-sky-600 dark:text-[#00bfff] bg-sky-500/10 dark:bg-[#00bfff]/12 border border-sky-500/70 dark:border-[#00bfff]'
              : 'text-slate-500 dark:text-slate-400 border border-transparent'
          }`}
        >
          <PlayCircle className="w-5 h-5" />
          <span className="text-[11px] font-bold whitespace-nowrap">Batches</span>
        </button>
      </nav>

      {/* MOBILE DRAWER */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <aside className="w-72 max-w-[85vw] h-full glass-dock rounded-none border-y-0 border-l-0 p-5 flex flex-col">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2.5">
                <SelectionWayLogo size={34} />
                <span className="text-lg font-extrabold text-slate-900 dark:text-white">
                  SelectionWay
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5 flex-1">
              {(
                [
                  { label: 'All Batches', filter: 'all' },
                  { label: 'My Batches', filter: 'my' },
                  { label: 'Live Batches', filter: 'live' },
                  { label: 'Recorded Batches', filter: 'recorded' },
                ] as const
              ).map((item) => (
                <button
                  key={item.filter}
                  type="button"
                  onClick={() => {
                    setScreen('home');
                    setHomeTab('home');
                    setModeFilter(item.filter);
                    setDrawerOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-bold transition-colors ${
                    modeFilter === item.filter
                      ? 'bg-sky-500/15 text-sky-700 dark:text-[#00bfff]'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-white/10'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="pt-4 border-t border-slate-200/80 dark:border-white/10">
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full h-11 px-4 rounded-xl bg-slate-200/70 dark:bg-white/10 text-slate-800 dark:text-white text-xs font-bold flex items-center justify-between"
              >
                <span>{progress.theme === 'dark' ? 'Switch to White Theme' : 'Switch to Black Theme'}</span>
                {progress.theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* STUDENT PROFILE MODAL */}
      {profileOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setProfileOpen(false);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl glass-card p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Student Profile
              </h2>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                aria-label="Close profile"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5 mb-5 text-center">
              <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] p-3 border border-slate-200/70 dark:border-white/[0.08]">
                <div className="text-lg font-extrabold text-sky-600 dark:text-[#00bfff] tabular-nums">
                  {myBatchesCount}
                </div>
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Batches
                </div>
              </div>
              <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] p-3 border border-slate-200/70 dark:border-white/[0.08]">
                <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {completedTotal}
                </div>
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Completed
                </div>
              </div>
              <div className="rounded-xl bg-slate-100/80 dark:bg-white/[0.04] p-3 border border-slate-200/70 dark:border-white/[0.08]">
                <div className="text-lg font-extrabold text-amber-500 tabular-nums">
                  {starredTotal}
                </div>
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Starred
                </div>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleaned = nameInput.trim() || 'Student';
                setProgress((prev) => ({ ...prev, userName: cleaned }));
                setProfileOpen(false);
                notify('Profile updated');
              }}
              className="space-y-3"
            >
              <div>
                <label
                  htmlFor="student-name-input"
                  className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Display Name
                </label>
                <input
                  id="student-name-input"
                  type="text"
                  maxLength={32}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-slate-100/90 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2"
                >
                  {progress.theme === 'dark' ? (
                    <>
                      <Sun className="w-4 h-4 text-amber-400" />
                      White Theme
                    </>
                  ) : (
                    <>
                      <Moon className="w-4 h-4" />
                      Black Theme
                    </>
                  )}
                </button>

                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-sky-600 dark:bg-[#00bfff] text-white dark:text-slate-950 text-xs font-bold"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* IN-APP PDF VIEWER MODAL */}
      <PdfViewerModal session={pdfSession} onClose={() => setPdfSession(null)} />

      {/* TOAST */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-[120] px-4 py-2 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-bold shadow-xl pointer-events-none"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
