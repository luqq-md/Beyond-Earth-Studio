import { memo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { StudyAtmosphereId } from '../../services/atmosphere';

interface StudyAtmosphereProps {
  atmosphere: StudyAtmosphereId;
}

/**
 * Calm, compositor-only ambient study environment backdrop.
 * Strictly pointer-events-none and ultra-low visual noise so typography and
 * equations always retain crisp WCAG AA contrast in both Light and Dark themes.
 */
export const StudyAtmosphere = memo(function StudyAtmosphere({
  atmosphere,
}: StudyAtmosphereProps) {
  return (
    <div
      aria-hidden="true"
      data-atmosphere={atmosphere}
      className="no-print pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Signature ultra-subtle architectural dot-grid drafting surface */}
      <div
        className="absolute inset-0 opacity-[0.38] dark:opacity-[0.18]"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(100, 116, 139, 0.24) 1px, transparent 0)',
          backgroundSize: '24px 24px',
        }}
      />

      <AnimatePresence mode="wait" initial={false}>
        {atmosphere === 'clean' && (
          <motion.div
            key="atmo-clean"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
          >
            <div className="absolute -top-36 left-1/2 -translate-x-1/2 w-[900px] h-[380px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(63,158,20,0.08),transparent_70%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(128,255,59,0.06),transparent_72%)]" />
          </motion.div>
        )}

        {atmosphere === 'alpine' && (
          <motion.div
            key="atmo-alpine"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
          >
            {/* Soft sunlit alpine sky canopy */}
            <div className="be-ambient-drift absolute -top-40 left-[6%] w-[880px] h-[500px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.22)_0%,rgba(56,189,248,0.075)_45%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.14)_0%,rgba(56,189,248,0.045)_45%,transparent_72%)]" />
            {/* Fresh emerald meadow mist along the horizon */}
            <div className="absolute -bottom-40 right-[4%] w-[860px] h-[480px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(63,158,20,0.19)_0%,rgba(63,158,20,0.055)_45%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(128,255,59,0.12)_0%,rgba(128,255,59,0.04)_45%,transparent_72%)]" />
            {/* Layered alpine mountain ridge silhouettes + elevation contour lines */}
            <svg
              viewBox="0 0 1440 300"
              preserveAspectRatio="none"
              className="absolute inset-x-0 bottom-0 w-full h-48 sm:h-60 text-sky-900/[0.06] dark:text-emerald-300/[0.075]"
              fill="none"
            >
              <path
                d="M0 198 L 195 124 L 370 172 L 590 96 L 830 162 L 1075 108 L 1280 158 L 1440 132 L 1440 300 L 0 300 Z"
                fill="currentColor"
                opacity="0.55"
              />
              <path
                d="M0 226 Q 230 138 450 184 T 950 148 T 1440 196 L 1440 300 L 0 300 Z"
                fill="currentColor"
              />
              <path
                d="M0 248 Q 290 178 580 216 T 1140 186 T 1440 224"
                stroke="currentColor"
                strokeWidth="1.4"
                opacity="0.95"
              />
            </svg>
          </motion.div>
        )}

        {atmosphere === 'library' && (
          <motion.div
            key="atmo-library"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
          >
            {/* Warm golden desk-lamp radiance */}
            <div className="be-ambient-drift absolute -top-32 right-[10%] w-[860px] h-[540px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(245,158,11,0.23)_0%,rgba(245,158,11,0.075)_46%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(245,158,11,0.16)_0%,rgba(245,158,11,0.05)_46%,transparent_72%)]" />
            {/* Subtle parchment warmth along bottom left */}
            <div className="absolute -bottom-36 left-[6%] w-[780px] h-[460px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(217,119,6,0.15)_0%,rgba(217,119,6,0.045)_46%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(180,83,9,0.13)_0%,rgba(180,83,9,0.035)_46%,transparent_72%)]" />
            {/* Minimalist reading-room arched skylight hairlines */}
            <svg
              viewBox="0 0 1440 340"
              preserveAspectRatio="none"
              className="absolute inset-x-0 top-0 w-full h-60 text-amber-800/[0.065] dark:text-amber-300/[0.08]"
              fill="none"
            >
              <path
                d="M120 0 Q 720 210 1320 0"
                stroke="currentColor"
                strokeWidth="1.3"
              />
              <path
                d="M280 0 Q 720 150 1160 0"
                stroke="currentColor"
                strokeWidth="1.05"
                strokeDasharray="4 8"
              />
              <line x1="720" y1="0" x2="720" y2="105" stroke="currentColor" strokeWidth="1" opacity="0.65" />
            </svg>
          </motion.div>
        )}

        {atmosphere === 'aurora' && (
          <motion.div
            key="atmo-aurora"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
          >
            {/* Tranquil northern-lights emerald ribbon */}
            <div className="be-ambient-drift absolute -top-44 left-[10%] w-[980px] h-[520px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.23)_0%,rgba(16,185,129,0.07)_46%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(128,255,59,0.15)_0%,rgba(16,185,129,0.055)_46%,transparent_72%)]" />
            {/* Deep polar-night cyan depth */}
            <div className="absolute -bottom-40 right-[6%] w-[900px] h-[500px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(14,165,233,0.19)_0%,rgba(14,165,233,0.055)_46%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.14)_0%,rgba(56,189,248,0.045)_46%,transparent_72%)]" />
            {/* Subtle astronomical zenith orbital arcs + star ticks */}
            <svg
              viewBox="0 0 1440 360"
              preserveAspectRatio="none"
              className="absolute inset-x-0 top-0 w-full h-64 text-teal-800/[0.07] dark:text-emerald-300/[0.1]"
              fill="none"
            >
              <path
                d="M-80 260 Q 420 60 880 140 T 1520 55"
                stroke="currentColor"
                strokeWidth="1.25"
              />
              <path
                d="M-40 300 Q 460 110 920 185 T 1520 110"
                stroke="currentColor"
                strokeWidth="1"
                opacity="0.72"
              />
              <circle cx="290" cy="144" r="2.2" fill="currentColor" opacity="0.85" />
              <circle cx="780" cy="126" r="2.6" fill="currentColor" opacity="0.9" />
              <circle cx="1160" cy="118" r="2" fill="currentColor" opacity="0.75" />
              <circle cx="520" cy="178" r="1.8" fill="currentColor" opacity="0.65" />
            </svg>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
