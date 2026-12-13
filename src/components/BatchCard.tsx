import React, { useEffect, useState } from 'react';
import { ArrowRight, Play, Radio, Video } from 'lucide-react';
import type { BatchSummary } from '../types';
import { SelectionWayLogo } from './SvgIcons';

interface BatchCardProps {
  batch: BatchSummary;
  onExplore: (batch: BatchSummary) => void;
  onStartLearning: (batch: BatchSummary) => void;
}

export const BatchCard: React.FC<BatchCardProps> = ({
  batch,
  onExplore,
  onStartLearning,
}) => {
  const [srcStage, setSrcStage] = useState<'square' | 'banner' | 'none'>(() =>
    batch.bannerSquare ? 'square' : batch.banner ? 'banner' : 'none',
  );

  useEffect(() => {
    setSrcStage(batch.bannerSquare ? 'square' : batch.banner ? 'banner' : 'none');
  }, [batch.banner, batch.bannerSquare, batch.ref]);

  const activeImgSrc =
    srcStage === 'square'
      ? batch.bannerSquare || ''
      : srcStage === 'banner'
        ? batch.banner || ''
        : '';

  const handleImageError = () => {
    if (srcStage === 'square' && batch.banner && batch.banner !== batch.bannerSquare) {
      setSrcStage('banner');
    } else {
      setSrcStage('none');
    }
  };

  return (
    <article className="group glass-card rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-400/70 dark:hover:border-[#00bfff]/45">
      {/* Poster Thumbnail (prefers bannerSquare like screenshot, falls back cleanly to banner) */}
      <button
        type="button"
        onClick={() => onExplore(batch)}
        className="relative w-full aspect-[4/3] sm:aspect-square bg-slate-100 dark:bg-[#0b0e14] overflow-hidden flex items-center justify-center text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00bfff]"
      >
        {activeImgSrc ? (
          <img
            src={activeImgSrc}
            alt={batch.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={handleImageError}
            className="w-full h-full object-contain group-hover:scale-[1.02] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-slate-100 via-sky-50 to-slate-200 dark:from-[#0e131d] dark:via-[#141d2d] dark:to-[#090c12] px-5">
            <SelectionWayLogo size={54} />
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300 text-center line-clamp-2">
              {batch.title}
            </span>
          </div>
        )}
      </button>

      {/* Card Body */}
      <div className="flex-1 flex flex-col p-4 gap-2">
        <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 text-sky-600 dark:text-[#00bfff]">
            {batch.isLive ? (
              <>
                <Radio className="w-3 h-3 text-rose-500" />
                Live Batch
              </>
            ) : (
              <>
                <Video className="w-3 h-3" />
                {batch.isRecorded ? 'Recorded VOD' : 'Full Course'}
              </>
            )}
          </span>
          {batch.mainCategory && (
            <>
              <span aria-hidden="true">·</span>
              <span>{batch.mainCategory}</span>
            </>
          )}
          {batch.validity && (
            <>
              <span aria-hidden="true">·</span>
              <span>{batch.validity.trim()}</span>
            </>
          )}
        </div>

        <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-snug line-clamp-2">
          {batch.title}
        </h3>

        {batch.facultyName && (
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
            {batch.facultyName}
          </p>
        )}

        {/* Access Row + Twin Screenshot Buttons */}
        <div className="mt-auto pt-3 border-t border-slate-200/70 dark:border-white/[0.07] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-extrabold text-sky-600 dark:text-[#00a8d6] tabular-nums">
                Free
              </span>
              <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                Full Batch
              </span>
            </div>
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              100% Free
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onExplore(batch)}
              className="h-10 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#191d26] dark:hover:bg-[#232936] border border-slate-200/80 dark:border-white/[0.08] text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <span>Explore</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onStartLearning(batch)}
              className="h-10 px-3 rounded-xl bg-gradient-to-r from-[#dc2626] to-[#e11d48] hover:from-[#ef4444] hover:to-[#f43f5e] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-md shadow-red-600/20 transition-all whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Join Now</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
