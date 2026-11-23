import { useEffect, useRef } from 'react';
import { PointerFrameData } from '../types/hero';

export interface CustomCursorProps {
  /** Shared mutable ref updated by the 3D scene loop every frame */
  pointerRef: React.MutableRefObject<PointerFrameData>;
}

/**
 * Subtle, lag-smoothed magnetic pointer ring that reacts smoothly when hovering
 * over the midground 3D character or top navigation pills.
 *
 * Strictly GPU-accelerated via `transform: translate3d(...)`, auto-disabled on
 * touch devices and when `prefers-reduced-motion: reduce` is active.
 */
export function CustomCursor({ pointerRef }: CustomCursorProps) {
  const outerRingRef = useRef<HTMLDivElement | null>(null);
  const innerDotRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const coarse = window.matchMedia('(hover: none), (pointer: coarse)');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (coarse.matches || reduced.matches) return;

    let hoveringNav = false;
    const handlePointerOver = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      hoveringNav = Boolean(target?.closest('[data-cursor-interactive="true"], button, a'));
    };
    window.addEventListener('pointerover', handlePointerOver, { passive: true });

    let ringX = window.innerWidth * 0.5;
    let ringY = window.innerHeight * 0.5;
    let dotX = ringX;
    let dotY = ringY;
    let ringScale = 1;
    let opacity = 0;
    let rafId = 0;
    let lastTime = performance.now();

    const animate = () => {
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const data = pointerRef.current;
      const ringAlpha = 1 - Math.exp(-10.5 * dt);
      const dotAlpha = 1 - Math.exp(-26.0 * dt);

      ringX += (data.rawClientX - ringX) * ringAlpha;
      ringY += (data.rawClientY - ringY) * ringAlpha;
      dotX += (data.rawClientX - dotX) * dotAlpha;
      dotY += (data.rawClientY - dotY) * dotAlpha;

      const activeHalo = hoveringNav || data.hoveringCharacter;
      const targetScale = hoveringNav ? 1.55 : data.hoveringCharacter ? 1.85 : 1.0;
      ringScale += (targetScale - ringScale) * (1 - Math.exp(-12 * dt));

      const targetOpacity = data.pointerActive ? 1 : 0;
      opacity += (targetOpacity - opacity) * (1 - Math.exp(-10 * dt));

      if (outerRingRef.current) {
        outerRingRef.current.style.opacity = opacity.toFixed(3);
        outerRingRef.current.style.transform = `translate3d(${ringX - 20}px, ${ringY - 20}px, 0) scale(${ringScale.toFixed(3)})`;
        outerRingRef.current.style.borderColor = activeHalo
          ? 'rgba(128, 255, 59, 0.85)'
          : 'rgba(255, 255, 255, 0.62)';
        outerRingRef.current.style.backgroundColor = data.hoveringCharacter
          ? 'rgba(128, 255, 59, 0.10)'
          : hoveringNav
            ? 'rgba(255, 255, 255, 0.08)'
            : 'rgba(255, 255, 255, 0)';
      }

      if (innerDotRef.current) {
        innerDotRef.current.style.opacity = (opacity * 0.9).toFixed(3);
        innerDotRef.current.style.transform = `translate3d(${dotX - 3}px, ${dotY - 3}px, 0)`;
      }

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointerover', handlePointerOver);
    };
  }, [pointerRef]);

  return (
    <>
      <div
        ref={outerRingRef}
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 z-50 w-10 h-10 rounded-full border border-white/60 shadow-[0_0_24px_rgba(128,255,59,0.22)] opacity-0 will-change-transform hidden md:block"
      />
      <div
        ref={innerDotRef}
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-0 z-50 w-1.5 h-1.5 rounded-full bg-[#80FF3B] shadow-[0_0_10px_rgba(128,255,59,0.9)] opacity-0 will-change-transform hidden md:block"
      />
    </>
  );
}
