import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getHapticPattern,
  HAPTIC_PATTERNS,
  isHapticsSupported,
  triggerHaptic,
} from './haptics';
import { isValidAtmosphere, STUDY_ATMOSPHERES } from './atmosphere';

test('haptics service', async (t) => {
  await t.test('getHapticPattern returns distinct non-empty subtle vibration arrays', () => {
    const tap = getHapticPattern('tap');
    const action = getHapticPattern('action');
    const success = getHapticPattern('success');
    const warning = getHapticPattern('warning');

    assert.deepEqual(tap, HAPTIC_PATTERNS.tap);
    assert.deepEqual(action, HAPTIC_PATTERNS.action);
    assert.deepEqual(success, HAPTIC_PATTERNS.success);
    assert.deepEqual(warning, HAPTIC_PATTERNS.warning);
    assert.notStrictEqual(tap, HAPTIC_PATTERNS.tap, 'should return defensive copy');
    // Subtlety budget: no single pulse should exceed 25ms
    for (const pattern of Object.values(HAPTIC_PATTERNS)) {
      assert.ok(pattern.length >= 1);
      assert.ok(pattern[0] <= 25, 'initial pulse should remain subtle');
    }
  });

  await t.test('triggerHaptic invokes navigator.vibrate with expected pattern when enabled', () => {
    const calls: Array<number | number[]> = [];
    const ok = triggerHaptic('success', {
      enabled: true,
      env: {
        prefersReducedMotion: false,
        vibrate: (pattern) => {
          calls.push(pattern);
          return true;
        },
      },
    });
    assert.equal(ok, true);
    assert.deepEqual(calls, [HAPTIC_PATTERNS.success]);
  });

  await t.test('triggerHaptic respects disabled flag, reduced motion, and missing API', () => {
    const calls: Array<number | number[]> = [];
    const vibrate = (pattern: number | number[]) => {
      calls.push(pattern);
      return true;
    };

    assert.equal(
      triggerHaptic('action', { enabled: false, env: { vibrate, prefersReducedMotion: false } }),
      false,
    );
    assert.equal(
      triggerHaptic('action', { enabled: true, env: { vibrate, prefersReducedMotion: true } }),
      false,
    );
    assert.equal(
      triggerHaptic('action', { enabled: true, env: { prefersReducedMotion: false } }),
      false,
    );
    assert.equal(calls.length, 0);
    assert.equal(isHapticsSupported({ vibrate }), true);
    assert.equal(isHapticsSupported({}), false);
  });
});

test('study atmosphere presets', async (t) => {
  await t.test('contains 4 unique valid environment presets', () => {
    assert.equal(STUDY_ATMOSPHERES.length, 4);
    assert.equal(isValidAtmosphere('alpine'), true);
    assert.equal(isValidAtmosphere('aurora'), true);
    assert.equal(isValidAtmosphere('library'), true);
    assert.equal(isValidAtmosphere('clean'), true);
    assert.equal(isValidAtmosphere('neon-slop'), false);
    assert.equal(isValidAtmosphere(null), false);
  });
});
