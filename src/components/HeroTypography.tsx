import { forwardRef } from 'react';

export interface HeroTypographyProps {
  /** Optional subtle interactive tag shown only when hovering or exploring */
  className?: string;
}

/**
 * Bottom-Left Massive Condensed Hero Typography + Neon-Green Brush Script Accent.
 *
 * Receives a forwarded ref so the parent animation loop applies GPU-accelerated
 * counter-parallax (`transform: translate3d(±6px, ±6px, 0)`) at 60fps with zero
 * React re-renders.
 */
export const HeroTypography = forwardRef<HTMLDivElement, HeroTypographyProps>(
  function HeroTypography({ className = '' }, ref) {
    return (
      <>
        {/* Subtle bottom gradient vignette behind text so off-white display type remains razor-sharp over the sunlit grassy hill */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 bottom-0 h-[48vh] z-10 bg-gradient-to-t from-zinc-950/75 via-zinc-950/32 to-transparent"
        />

        <section
          aria-label="Hero headline"
          className={`pointer-events-none fixed bottom-6 left-5 sm:bottom-9 sm:left-9 lg:bottom-11 lg:left-12 z-20 max-w-[92vw] ${className}`}
        >
          <div
            ref={ref}
            className="relative inline-block will-change-transform"
          >
            {/* Vibrant Neon-Green Cursive / Brush-Script Overlay angled across top-right of headline */}
            <span
              className="font-hero-script pointer-events-none select-none absolute -top-5 right-0 sm:-top-7 sm:right-2 md:-top-9 md:right-4 -rotate-6 text-[#80FF3B] text-[clamp(1.35rem,3.1vw,2.85rem)] leading-none tracking-tight drop-shadow-[0_4px_14px_rgba(10,36,8,0.62)] z-10 whitespace-nowrap"
            >
              NFT collection
            </span>

            {/* Massive Tight-Tracking All-Caps Condensed Headline */}
            <h1 className="font-hero-display uppercase text-[#F7F8F3] text-[clamp(2.85rem,7.8vw,7.4rem)] leading-[0.89] tracking-[-0.02em] drop-shadow-[0_10px_28px_rgba(8,24,14,0.45)] select-none">
              <span className="block">BEYOND EARTH</span>
              <span className="block">
                AND <span className="text-[#E7F4E2]/95 font-normal">( ITS )</span> FAMILIAR
              </span>
              <span className="block">BOUNDARIES</span>
            </h1>
          </div>
        </section>
      </>
    );
  },
);
