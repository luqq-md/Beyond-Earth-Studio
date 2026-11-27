import { memo, useEffect, useRef, useState } from 'react';
import { isInteractiveClickElement, pruneActivePulses } from '../utils/workspaceHelpers';

interface ClickPulse {
  id: number;
  x: number;
  y: number;
  createdAt: number;
}

const INTERACTIVE_SELECTOR =
  'button, a[href], summary, [role="button"], [role="tab"], [role="switch"], [role="menuitem"], [role="option"], [role="checkbox"], input[type="checkbox"], input[type="radio"]';

/**
 * Lightweight, compositor-only global tactile click ring.
 * Emits a crisp 26px orbital hairline ring at exact pointer coordinates
 * whenever an interactive control is pressed. Respects prefers-reduced-motion
 * and never blocks pointer events or triggers layout reflows.
 */
export const TactileClickPulse = memo(function TactileClickPulse() {
  const [pulses, setPulses] = useState<ClickPulse[]>([]);
  const nextIdRef = useRef(1);
  const cleanupTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reducedQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');

    const onPointerDown = (e: PointerEvent) => {
      if (reducedQuery?.matches) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      const rawTarget = e.target;
      if (!(rawTarget instanceof Element)) return;

      const match = rawTarget.closest(INTERACTIVE_SELECTOR);
      if (!match) return;

      const htmlEl = match as HTMLElement & { disabled?: boolean; type?: string };
      if (
        !isInteractiveClickElement({
          tagName: htmlEl.tagName,
          role: htmlEl.getAttribute('role'),
          inputType: htmlEl.type,
          disabled: Boolean(htmlEl.disabled),
          ariaDisabled: htmlEl.getAttribute('aria-disabled'),
        })
      ) {
        return;
      }

      const now = Date.now();
      const pulse: ClickPulse = {
        id: nextIdRef.current++,
        x: e.clientX,
        y: e.clientY,
        createdAt: now,
      };

      setPulses((prev) => [...pruneActivePulses(prev, now, 320, 4), pulse]);

      if (cleanupTimerRef.current !== null) {
        window.clearTimeout(cleanupTimerRef.current);
      }
      cleanupTimerRef.current = window.setTimeout(() => {
        setPulses((prev) => pruneActivePulses(prev, Date.now(), 320, 5));
        cleanupTimerRef.current = null;
      }, 340);
    };

    window.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, { capture: true });
      if (cleanupTimerRef.current !== null) {
        window.clearTimeout(cleanupTimerRef.current);
      }
    };
  }, []);

  if (pulses.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="no-print fixed inset-0 pointer-events-none z-[110] overflow-hidden"
    >
      {pulses.map((p) => (
        <span key={p.id}>
          <span
            style={{ left: p.x, top: p.y }}
            className="be-click-ring fixed block w-7 h-7 rounded-full border-[1.5px] border-[#3F9E14]/75 dark:border-[#80FF3B]/80"
          />
          <span
            style={{ left: p.x, top: p.y }}
            className="be-click-dot fixed block w-1.5 h-1.5 rounded-full bg-[#3F9E14]/65 dark:bg-[#80FF3B]/75"
          />
        </span>
      ))}
    </div>
  );
});
