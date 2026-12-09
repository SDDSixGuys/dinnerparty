import { describe, expect, it } from "vitest";
import { ALARM_SOUNDS, renderAlarm, volumeToGain } from "./sounds";

const RATE = 48000;

describe("renderAlarm", () => {
  it.each(ALARM_SOUNDS.map((s) => s.id))("renders an audible, unclipped loop for %s", (sound) => {
    const samples = renderAlarm(sound, RATE);
    expect(samples.length).toBeGreaterThan(RATE / 2);

    const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    expect(peak).toBeGreaterThan(0.8);
    expect(peak).toBeLessThanOrEqual(0.9 + 1e-6);
    expect(samples.every(Number.isFinite)).toBe(true);
  });

  it("starts and ends near silence so the loop doesn't click", () => {
    for (const { id } of ALARM_SOUNDS) {
      const samples = renderAlarm(id, RATE);
      expect(Math.abs(samples[0])).toBeLessThan(0.01);
      expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.01);
    }
  });
});

describe("volumeToGain", () => {
  it("maps 0–100 onto a square curve and clamps out-of-range values", () => {
    expect(volumeToGain(0)).toBe(0);
    expect(volumeToGain(50)).toBeCloseTo(0.25);
    expect(volumeToGain(100)).toBe(1);
    expect(volumeToGain(150)).toBe(1);
    expect(volumeToGain(-5)).toBe(0);
  });
});
