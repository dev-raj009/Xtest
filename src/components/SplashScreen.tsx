import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { SelectionWayLogo } from './SvgIcons';

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish }) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 1250);
    const doneTimer = window.setTimeout(() => onFinish(), 1600);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinish]);

  return (
    <div
      className={`fixed inset-0 z-[200] flex items-center justify-center bg-[#eef4fa] dark:bg-[#05080f] px-6 overflow-hidden transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="status"
      aria-label="Loading SelectionWay"
    >
      {/* Subtle Ambient Radial Glow */}
      <div
        aria-hidden="true"
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[380px] h-[380px] rounded-full bg-sky-400/20 dark:bg-[#00bfff]/14 blur-[90px] pointer-events-none"
      />

      {/* Frosted Glass Centerpiece */}
      <div className="relative glass-card rounded-3xl px-8 py-10 max-w-sm w-full flex flex-col items-center text-center animate-logo-in">
        <div className="relative mb-6">
          <div
            aria-hidden="true"
            className="absolute -inset-2 rounded-[32px] bg-gradient-to-tr from-sky-500/35 to-cyan-300/20 blur-md"
          />
          <div className="relative rounded-[26px] p-1.5 bg-white dark:bg-[#0c121e] border border-slate-200/80 dark:border-white/15 shadow-lg">
            <SelectionWayLogo size={86} />
          </div>
        </div>

        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Selection<span className="text-sky-600 dark:text-[#00bfff]">Way</span>
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400">
          New Way of Learning · Live &amp; Recorded
        </p>

        <div className="mt-7 w-full max-w-[200px] h-1.5 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
          <div className="h-full w-full rounded-full bg-gradient-to-r from-sky-500 via-cyan-400 to-sky-500 animate-splash-bar" />
        </div>

        <button
          type="button"
          onClick={onFinish}
          className="mt-6 inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-colors px-3.5 py-1.5 rounded-xl hover:bg-slate-200/50 dark:hover:bg-white/10"
        >
          <span>Enter App</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
