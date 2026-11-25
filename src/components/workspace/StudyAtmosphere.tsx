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
      <AnimatePresence mode="wait" initial={false}>
        {atmosphere === 'clean' && (
          <motion.div
            key="atmo-clean"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
          >
            <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[780px] h-[340px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(148,163,184,0.08),transparent_70%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(128,255,59,0.035),transparent_72%)]" />
          </motion.div>
        )}

        {atmosphere === 'alpine' && (
          <motion.div
            key="atmo-alpine"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
          >
            {/* Soft sunlit alpine sky canopy */}
            <div className="absolute -top-36 left-[8%] w-[760px] h-[440px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.14)_0%,rgba(56,189,248,0.04)_45%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.09)_0%,rgba(56,189,248,0.03)_45%,transparent_72%)]" />
            {/* Fresh emerald meadow mist along the horizon */}
            <div className="absolute -bottom-36 right-[6%] w-[740px] h-[420px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(63,158,20,0.12)_0%,rgba(63,158,20,0.035)_45%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(128,255,59,0.085)_0%,rgba(128,255,59,0.025)_45%,transparent_72%)]" />
          </motion.div>
        )}

        {atmosphere === 'library' && (
          <motion.div
            key="atmo-library"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
          >
            {/* Warm golden desk-lamp radiance */}
            <div className="absolute -top-28 right-[12%] w-[720px] h-[460px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(245,158,11,0.13)_0%,rgba(245,158,11,0.04)_45%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(245,158,11,0.095)_0%,rgba(245,158,11,0.03)_45%,transparent_72%)]" />
            {/* Subtle parchment tone along bottom left */}
            <div className="absolute -bottom-32 left-[10%] w-[660px] h-[380px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(217,119,6,0.09)_0%,rgba(217,119,6,0.025)_45%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(180,83,9,0.07)_0%,rgba(180,83,9,0.02)_45%,transparent_72%)]" />
          </motion.div>
        )}

        {atmosphere === 'aurora' && (
          <motion.div
            key="atmo-aurora"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0"
          >
            {/* Tranquil northern-lights emerald ribbon */}
            <div className="absolute -top-40 left-[16%] w-[840px] h-[440px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.14)_0%,rgba(16,185,129,0.04)_45%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(128,255,59,0.105)_0%,rgba(16,185,129,0.035)_45%,transparent_72%)]" />
            {/* Deep polar-night indigo depth */}
            <div className="absolute -bottom-36 right-[10%] w-[760px] h-[440px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(14,165,233,0.12)_0%,rgba(14,165,233,0.035)_45%,transparent_72%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.095)_0%,rgba(56,189,248,0.03)_45%,transparent_72%)]" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
