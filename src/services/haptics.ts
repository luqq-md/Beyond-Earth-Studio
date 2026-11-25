export type HapticPatternId =
  | 'soft'
  | 'tap'
  | 'action'
  | 'toggle'
  | 'success'
  | 'warning';

export const HAPTIC_PATTERNS: Record<HapticPatternId, number[]> = {
  /** Ultra-light tick for checklist flips, tab switches, undo/redo, block inserts */
  soft: [5],
  /** Crisp micro-tap for toolbar buttons, navigation, and studio tabs */
  tap: [8],
  /** Confident tactile press for primary CTAs (New Page, Send, Start Focus) */
  action: [12],
  /** Mechanical two-stage click for mode switches (Theme, Zen, Socratic, Atmosphere) */
  toggle: [6, 26, 10],
  /** Satisfying double-pulse confirmation for completions, copies, and saves */
  success: [10, 42, 16],
  /** Distinct gentle nudge for destructive or stop actions */
  warning: [16, 36, 16],
};

const HAPTICS_STORAGE_KEY = 'be_study_haptics_enabled_v1';

export interface HapticEnvironment {
  vibrate?: (pattern: number | number[]) => boolean;
  prefersReducedMotion?: boolean;
}

export function getHapticPattern(kind: HapticPatternId): number[] {
  return [...HAPTIC_PATTERNS[kind]];
}

export function isHapticsEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(HAPTICS_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HAPTICS_STORAGE_KEY, enabled ? 'true' : 'false');
    window.dispatchEvent(new CustomEvent('be-haptics-change', { detail: enabled }));
  } catch {
    // ignore storage restrictions
  }
}

export function isHapticsSupported(env?: HapticEnvironment): boolean {
  if (env) return typeof env.vibrate === 'function';
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function triggerHaptic(
  kind: HapticPatternId = 'tap',
  options?: { enabled?: boolean; env?: HapticEnvironment },
): boolean {
  const enabled = options?.enabled ?? isHapticsEnabled();
  if (!enabled) return false;

  const prefersReduced =
    options?.env?.prefersReducedMotion ??
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  if (prefersReduced) return false;

  const vibrateFn =
    options?.env?.vibrate ??
    (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
      ? navigator.vibrate.bind(navigator)
      : undefined);

  if (!vibrateFn) return false;

  try {
    return Boolean(vibrateFn(getHapticPattern(kind)));
  } catch {
    return false;
  }
}

export const haptics = {
  soft: () => triggerHaptic('soft'),
  tap: () => triggerHaptic('tap'),
  action: () => triggerHaptic('action'),
  toggle: () => triggerHaptic('toggle'),
  success: () => triggerHaptic('success'),
  warning: () => triggerHaptic('warning'),
  isEnabled: isHapticsEnabled,
  setEnabled: setHapticsEnabled,
  isSupported: isHapticsSupported,
};
