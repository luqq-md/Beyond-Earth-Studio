import { useEffect, useId, useState } from 'react';
import { motion } from 'motion/react';

export interface BeyondEarthSplashProps {
  /**
   * - `boot`: Full-viewport signature start loading screen on initial visit
   * - `route`: Full-viewport fallback during route code-splitting
   * - `inline`: Compact branded orbital loader inside the workspace main pane
   */
  mode?: 'boot' | 'route' | 'inline';
  /** Current friendly readiness caption */
  caption?: string;
  /** Optional click-to-skip callback for the initial boot screen */
  onSkip?: () => void;
}

const BOOT_CAPTIONS = [
  'Opening your study desk…',
  'Syncing notes, formulas & study tools…',
  'Ready to focus',
];

/**
 * Signature orbital horizon + drafting-desk emblem loading screen tailored
 * specifically to Beyond Earth Study. Theme-aware, compositor-only animations,
 * and WCAG AA high contrast in both Alpine Daylight and Obsidian Studio.
 */
export function BeyondEarthSplash({
  mode = 'boot',
  caption,
  onSkip,
}: BeyondEarthSplashProps) {
  const uid = useId().replace(/:/g, '');
  const rimGradId = `be-horizon-rim-${uid}`;
  const lightFillId = `be-planet-fill-light-${uid}`;
  const darkFillId = `be-planet-fill-dark-${uid}`;
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (mode !== 'boot' || caption) return;
    const t1 = window.setTimeout(() => setStepIdx(1), 320);
    const t2 = window.setTimeout(() => setStepIdx(2), 680);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [mode, caption]);

  const activeCaption =
    caption ??
    (mode === 'boot'
      ? BOOT_CAPTIONS[stepIdx]
      : mode === 'route'
        ? 'Preparing your study space…'
        : 'Opening study tool…');

  if (mode === 'inline') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex-1 flex flex-col items-center justify-center p-8 bg-[#F8FAFC] dark:bg-[#0D131C]"
      >
        <div className="relative w-12 h-12 flex items-center justify-center">
          <svg
            viewBox="0 0 64 64"
            className="w-12 h-12 overflow-visible"
            aria-hidden="true"
          >
            <circle
              cx="32"
              cy="32"
              r="24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeDasharray="3 5"
              className="text-slate-300 dark:text-slate-700 be-orbit-counter"
            />
            <g className="be-orbit-spin">
              <ellipse
                cx="32"
                cy="32"
                rx="22"
                ry="11"
                transform="rotate(-24 32 32)"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="text-[#3F9E14]/55 dark:text-[#80FF3B]/55"
              />
              <circle
                cx="52"
                cy="23"
                r="3.2"
                className="fill-[#3F9E14] dark:fill-[#80FF3B]"
              />
            </g>
            {/* Minimal open-book core */}
            <path
              d="M23 26.5c3 0 6.5 1.1 9 3.2 2.5-2.1 6-3.2 9-3.2v11.5c-3 0-6.5 1-9 3-2.5-2-6-3-9-3V26.5Z"
              className="fill-white dark:fill-[#141D2B] stroke-slate-800 dark:stroke-slate-100"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <line
              x1="32"
              y1="29.7"
              x2="32"
              y2="41"
              className="stroke-[#3F9E14] dark:stroke-[#80FF3B]"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <span className="mt-3 text-xs font-medium tracking-tight text-slate-500 dark:text-slate-400">
          {activeCaption}
        </span>
      </div>
    );
  }

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label="Loading Beyond Earth Study"
      data-testid="beyond-earth-splash"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.015 }}
      transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
      onClick={onSkip}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden select-none bg-[#F6F8FB] dark:bg-[#090D12] text-slate-900 dark:text-slate-100 ${
        onSkip ? 'cursor-pointer' : ''
      }`}
    >
      {/* Architectural Drafting Dot-Grid matching Workspace Atmosphere */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.45] dark:opacity-[0.22]"
        style={{
          backgroundImage:
            'radial-gradient(circle, rgba(100, 116, 139, 0.28) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* Subtle Ambient Zenith Halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[540px] h-[280px] rounded-full blur-3xl opacity-50 dark:opacity-35 be-horizon-breathe"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(63,158,20,0.16) 0%, rgba(128,255,59,0.06) 45%, transparent 72%)',
        }}
      />

      {/* Planetary Horizon Arc ("Beyond Earth" Signature) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[34vh] min-h-[180px] overflow-hidden"
      >
        <svg
          viewBox="0 0 1440 320"
          preserveAspectRatio="none"
          className="w-full h-full"
        >
          <defs>
            <linearGradient id={rimGradId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="rgba(63,158,20,0)" />
              <stop offset="28%" stopColor="rgba(63,158,20,0.35)" />
              <stop offset="50%" stopColor="#80FF3B" stopOpacity="0.92" />
              <stop offset="72%" stopColor="rgba(63,158,20,0.35)" />
              <stop offset="100%" stopColor="rgba(63,158,20,0)" />
            </linearGradient>
            <linearGradient id={lightFillId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#EAF1F8" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#E1EAF4" stopOpacity="0.96" />
            </linearGradient>
            <linearGradient id={darkFillId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#111A27" stopOpacity="0.94" />
              <stop offset="100%" stopColor="#090D12" stopOpacity="1" />
            </linearGradient>
          </defs>

          {/* Subtle upper orbital guide arc + constellation ticks */}
          <path
            d="M -60 218 Q 720 42 1500 218"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.15"
            strokeDasharray="4 8"
            className="text-slate-300/85 dark:text-slate-700/75"
          />
          <circle cx="420" cy="144" r="2.6" className="fill-[#3F9E14]/55 dark:fill-[#80FF3B]/65" />
          <circle cx="1020" cy="144" r="2.2" className="fill-slate-400/60 dark:fill-slate-500/70" />

          {/* Planet curvature fill */}
          <path
            d="M -40 250 Q 720 76 1480 250 L 1480 340 L -40 340 Z"
            fill={`url(#${lightFillId})`}
            className="dark:hidden"
          />
          <path
            d="M -40 250 Q 720 76 1480 250 L 1480 340 L -40 340 Z"
            fill={`url(#${darkFillId})`}
            className="hidden dark:block"
          />

          {/* Soft atmospheric halo under horizon rim */}
          <path
            d="M -40 250 Q 720 76 1480 250"
            fill="none"
            stroke={`url(#${rimGradId})`}
            strokeWidth="9"
            opacity="0.22"
          />

          {/* Crisp luminous atmospheric rim */}
          <path
            d="M -40 250 Q 720 76 1480 250"
            fill="none"
            stroke={`url(#${rimGradId})`}
            strokeWidth="2.5"
          />
        </svg>
      </div>

      {/* Centerpiece Orbital Study Emblem + Wordmark */}
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10 flex flex-col items-center px-6 text-center -mt-8"
      >
        <div className="relative w-28 h-28 flex items-center justify-center">
          <svg
            viewBox="0 0 120 120"
            className="w-28 h-28 overflow-visible"
            aria-hidden="true"
          >
            {/* Outer compass graduation ring */}
            <g className="be-orbit-counter">
              <circle
                cx="60"
                cy="60"
                r="49"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
                strokeDasharray="2 7"
                className="text-slate-300 dark:text-slate-700"
              />
              {/* Four cardinal star ticks */}
              <line x1="60" y1="6" x2="60" y2="13" stroke="currentColor" strokeWidth="1.5" className="text-slate-400 dark:text-slate-600" />
              <line x1="60" y1="107" x2="60" y2="114" stroke="currentColor" strokeWidth="1.5" className="text-slate-400 dark:text-slate-600" />
              <line x1="6" y1="60" x2="13" y2="60" stroke="currentColor" strokeWidth="1.5" className="text-slate-400 dark:text-slate-600" />
              <line x1="107" y1="60" x2="114" y2="60" stroke="currentColor" strokeWidth="1.5" className="text-slate-400 dark:text-slate-600" />
            </g>

            {/* Inclined orbital trajectory + satellite node */}
            <g className="be-orbit-spin">
              <ellipse
                cx="60"
                cy="60"
                rx="43"
                ry="19"
                transform="rotate(-26 60 60)"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                className="text-[#3F9E14]/65 dark:text-[#80FF3B]/60"
              />
              <circle
                cx="99"
                cy="41"
                r="4.6"
                className="fill-[#3F9E14] dark:fill-[#80FF3B]"
              />
              <circle
                cx="99"
                cy="41"
                r="8.5"
                className="fill-[#3F9E14]/20 dark:fill-[#80FF3B]/20"
              />
            </g>

            {/* Core Emblem Disc */}
            <circle
              cx="60"
              cy="60"
              r="28"
              className="fill-white dark:fill-[#111927] stroke-[#DCE3EC] dark:stroke-[#233148]"
              strokeWidth="1.5"
            />

            {/* Crisp Open Notebook + Knowledge Constellation */}
            <path
              d="M44 50.5c5 0 11.2 1.8 16 5.4 4.8-3.6 11-5.4 16-5.4v18.8c-5 0-11.2 1.7-16 5-4.8-3.3-11-5-16-5V50.5Z"
              className="fill-[#F8FAFC] dark:fill-[#0B111B] stroke-slate-800 dark:stroke-slate-100"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <line
              x1="60"
              y1="55.9"
              x2="60"
              y2="74.3"
              className="stroke-[#3F9E14] dark:stroke-[#80FF3B]"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            {/* Minimal page lines */}
            <line
              x1="48.5"
              y1="57"
              x2="55.5"
              y2="58.6"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              className="text-slate-400 dark:text-slate-500"
            />
            <line
              x1="48.5"
              y1="62.2"
              x2="55.5"
              y2="63.8"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              className="text-slate-400 dark:text-slate-500"
            />
            <line
              x1="64.5"
              y1="58.6"
              x2="71.5"
              y2="57"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              className="text-[#3F9E14] dark:text-[#80FF3B]"
            />
            <line
              x1="64.5"
              y1="63.8"
              x2="71.5"
              y2="62.2"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              className="text-slate-400 dark:text-slate-500"
            />
          </svg>
        </div>

        {/* Brand Wordmark */}
        <h1 className="mt-4 text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white">
          Beyond Earth{' '}
          <span className="text-[#2E7D10] dark:text-[#80FF3B]">Study</span>
        </h1>

        <p className="mt-1.5 text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400 min-h-[1.25rem]">
          {activeCaption}
        </p>

        {/* Precision Orbital Progress Rail */}
        <div className="mt-5 w-44 h-[3px] rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden">
          <div className="w-full h-full rounded-full bg-gradient-to-r from-transparent via-[#3F9E14] dark:via-[#80FF3B] to-transparent be-progress-sweep" />
        </div>

        {onSkip && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSkip();
            }}
            className="mt-6 text-[11px] font-medium text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3F9E14] rounded px-2 py-1"
          >
            Tap anywhere to enter
          </button>
        )}
      </motion.div>
    </motion.div>
  );
}
