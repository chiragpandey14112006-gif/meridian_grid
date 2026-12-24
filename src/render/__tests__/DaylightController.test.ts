import { describe, expect, it } from 'vitest';
import { computeDaylightSample } from '../DaylightController';

describe('DaylightController progression', () => {
  it('progresses smoothly from bright midday to warm golden hour and readable twilight', () => {
    const midday = computeDaylightSample(12 * 60 + 30, false);
    const golden = computeDaylightSample(17 * 60 + 30, false);
    const twilight = computeDaylightSample(22 * 60, false);

    expect(midday.sunIntensity).toBeGreaterThan(golden.sunIntensity);
    expect(midday.windowGlow).toBe(0);
    expect(golden.windowGlow).toBeGreaterThan(0);
    expect(twilight.windowGlow).toBeGreaterThan(golden.windowGlow);
    // Twilight never drops to pitch-black darkness
    expect(twilight.sunIntensity).toBeGreaterThanOrEqual(1.0);
    expect(twilight.hemiIntensity).toBeGreaterThanOrEqual(0.6);
  });

  it('locks permanent bright midday lighting when lockMidday is true', () => {
    const midnightLocked = computeDaylightSample(23 * 60 + 45, true);
    const midday = computeDaylightSample(12 * 60 + 30, false);

    expect(midnightLocked.sunIntensity).toBe(midday.sunIntensity);
    expect(midnightLocked.windowGlow).toBe(0);
    expect(midnightLocked.skyHex).toBe(midday.skyHex);
  });
});
