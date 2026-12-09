import type { AlarmSound } from "../../api/types";

export const ALARM_SOUNDS: { id: AlarmSound; label: string }[] = [
  { id: "chime", label: "Chime" },
  { id: "beep", label: "Beep" },
  { id: "bell", label: "Bell" },
  { id: "digital", label: "Digital" },
];

/** A sine partial: frequency as a multiple of the note, relative amplitude, decay rate (1/s). */
type Partial = [ratio: number, amp: number, decay: number];

interface Note {
  /** Start, in seconds from the beginning of the loop. */
  at: number;
  freq: number;
  /** How long the note sounds before being cut (with a short fade). */
  length: number;
  partials: Partial[];
}

interface Pattern {
  /** Loop length in seconds, including the silence after the last note. */
  period: number;
  notes: Note[];
}

const ATTACK = 0.005;
const RELEASE = 0.02;
const PEAK = 0.9;

const beepPartials: Partial[] = [
  [1, 1, 0],
  [3, 0.25, 0],
];

const PATTERNS: Record<AlarmSound, Pattern> = {
  // Two-note descending chime, struck like a vibraphone.
  chime: {
    period: 1.6,
    notes: [1318.5, 1046.5].map((freq, i) => ({
      at: i * 0.35,
      freq,
      length: 0.9,
      partials: [
        [1, 1, 4],
        [2, 0.35, 7],
        [3, 0.12, 10],
      ],
    })),
  },
  // Classic kitchen timer: three short beeps, then a pause.
  beep: {
    period: 1.2,
    notes: [0, 1, 2].map((i) => ({
      at: i * 0.2,
      freq: 1000,
      length: 0.12,
      partials: beepPartials,
    })),
  },
  // Inharmonic partials (from an ideal struck bell) with a long ring.
  bell: {
    period: 2.2,
    notes: [
      {
        at: 0,
        freq: 523.25,
        length: 2.1,
        partials: [
          [1, 1, 1.6],
          [2.76, 0.5, 2.6],
          [5.4, 0.25, 4],
          [8.93, 0.12, 6],
        ],
      },
    ],
  },
  // Fast alternating pulses, like a digital watch.
  digital: {
    period: 1.0,
    notes: [0, 1, 2, 3].map((i) => ({
      at: i * 0.11,
      freq: i % 2 ? 2048 : 2400,
      length: 0.06,
      partials: [[1, 1, 0]],
    })),
  },
};

/**
 * Renders one loop of an alarm sound as mono PCM samples in [-PEAK, PEAK]. Rendering ahead of
 * time (rather than scheduling notes from a timer) lets the audio thread loop it seamlessly even
 * when the browser throttles timers in a background tab.
 */
export function renderAlarm(sound: AlarmSound, sampleRate: number): Float32Array {
  const { period, notes } = PATTERNS[sound];
  const out = new Float32Array(Math.round(period * sampleRate));

  for (const note of notes) {
    const start = Math.round(note.at * sampleRate);
    const len = Math.min(Math.round(note.length * sampleRate), out.length - start);
    for (let i = 0; i < len; i++) {
      const t = i / sampleRate;
      const envelope = Math.min(1, t / ATTACK, (note.length - t) / RELEASE);
      let v = 0;
      for (const [ratio, amp, decay] of note.partials) {
        v += amp * Math.exp(-decay * t) * Math.sin(2 * Math.PI * note.freq * ratio * t);
      }
      out[start + i] += v * envelope;
    }
  }

  let max = 0;
  for (const v of out) max = Math.max(max, Math.abs(v));
  if (max > 0) for (let i = 0; i < out.length; i++) out[i] = (out[i] / max) * PEAK;
  return out;
}

/** Maps the 0–100 volume setting to gain on a square curve, which sounds closer to linear. */
export function volumeToGain(volume: number): number {
  const v = Math.min(100, Math.max(0, volume)) / 100;
  return v * v;
}
