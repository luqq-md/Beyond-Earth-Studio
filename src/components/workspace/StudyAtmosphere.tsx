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
            <div className="be-ambient-drift absolute -top-40 left-[6%] w-[860px] h-[480px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.22)_0%,rgba(56,189,248,0.07)_45%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.13)_0%,rgba(56,189,248,0.04)_45%,transparent_72%)]" />
            {/* Fresh emerald meadow mist along the horizon */}
            <div className="absolute -bottom-40 right-[4%] w-[840px] h-[460px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(63,158,20,0.18)_0%,rgba(63,158,20,0.05)_45%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(128,255,59,0.11)_0%,rgba(128,255,59,0.035)_45%,transparent_72%)]" />
            {/* Delicate architectural alpine ridge contour lines along lower horizon */}
            <svg
              viewBox="0 0 1440 280"
              preserveAspectRatio="none"
              className="absolute inset-x-0 bottom-0 w-full h-44 sm:h-56 text-sky-900/[0.065] dark:text-emerald-300/[0.08]"
              fill="none"
            >
              <path
                d="M0 210 Q 220 120 440 170 T 940 135 T 1440 185 L 1440 280 L 0 280 Z"
                fill="currentColor"
              />
              <path
                d="M0 235 Q 280 165 560 205 T 1120 175 T 1440 215"
                stroke="currentColor"
                strokeWidth="1.5"
                opacity="0.9"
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
            <div className="be-ambient-drift absolute -top-32 right-[10%] w-[820px] h-[520px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(245,158,11,0.22)_0%,rgba(245,158,11,0.07)_46%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(245,158,11,0.14)_0%,rgba(245,158,11,0.045)_46%,transparent_72%)]" />
            {/* Subtle parchment warmth along bottom left */}
            <div className="absolute -bottom-36 left-[8%] w-[760px] h-[440px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(217,119,6,0.14)_0%,rgba(217,119,6,0.04)_46%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(180,83,9,0.11)_0%,rgba(180,83,9,0.03)_46%,transparent_72%)]" />
            {/* Minimalist reading-desk brass arch hairline */}
            <svg
              viewBox="0 0 1440 320"
              preserveAspectRatio="none"
              className="absolute inset-x-0 top-0 w-full h-56 text-amber-800/[0.06] dark:text-amber-300/[0.07]"
              fill="none"
            >
              <path
                d="M160 0 Q 720 190 1280 0"
                stroke="currentColor"
                strokeWidth="1.25"
              />
              <path
                d="M320 0 Q 720 135 1120 0"
                stroke="currentColor"
                strokeWidth="1"
                strokeDasharray="4 8"
              />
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
            <div className="be-ambient-drift absolute -top-44 left-[12%] w-[940px] h-[500px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.22)_0%,rgba(16,185,129,0.065)_46%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(128,255,59,0.14)_0%,rgba(16,185,129,0.05)_46%,transparent_72%)]" />
            {/* Deep polar-night cyan depth */}
            <div className="absolute -bottom-40 right-[8%] w-[860px] h-[480px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(14,165,233,0.18)_0%,rgba(14,165,233,0.05)_46%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.13)_0%,rgba(56,189,248,0.04)_46%,transparent_72%)]" />
            {/* Subtle astronomical zenith orbital arcs */}
            <svg
              viewBox="0 0 1440 360"
              preserveAspectRatio="none"
              className="absolute inset-x-0 top-0 w-full h-64 text-teal-800/[0.065] dark:text-emerald-300/[0.09]"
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
                opacity="0.7"
              />
            </svg>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
