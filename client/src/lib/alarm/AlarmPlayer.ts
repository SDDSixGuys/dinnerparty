import type { AlarmSound } from "../../api/types";
import { renderAlarm, volumeToGain } from "./sounds";

/** Safari's Audio Session API (iOS 17+ / Safari 16.4+); not yet in TypeScript's DOM types. */
type AudioSessionType = "auto" | "playback" | "ambient";
interface AudioSessionNavigator {
  audioSession?: { type: AudioSessionType };
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

/**
 * Plays timer alarms through Web Audio.
 *
 * Browsers only let audio start after a user gesture, and iOS suspends the context again when
 * the screen locks or the tab is backgrounded. So `unlock()` is called on every tap, and `start()`
 * waits for the context to resume rather than scheduling sound into a suspended context.
 *
 * While ringing, iOS is switched to the "playback" audio session so the alarm sounds even with
 * the ringer switch on silent; it goes back to "auto" afterwards so an idle timer doesn't
 * interrupt the user's music.
 */
export class AlarmPlayer {
  private ctx: AudioContext | null = null;
  private readonly buffers = new Map<AlarmSound, AudioBuffer>();
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  /** Bumped by every start/stop so a start still awaiting resume() can tell it was superseded. */
  private generation = 0;

  /** Call from a user gesture (tap, key press) so audio is allowed to play later. */
  unlock(): void {
    const ctx = this.context();
    if (ctx && ctx.state !== "running") void ctx.resume().catch(() => undefined);
  }

  /**
   * Starts the alarm (looping until `stop()`) or a single preview. Resolves to false when audio
   * isn't available; if the browser is still blocking audio, the sound starts on the next tap.
   */
  async start(sound: AlarmSound, volume: number, { loop = true } = {}): Promise<boolean> {
    this.stop();
    const generation = this.generation;
    const ctx = this.context();
    if (!ctx) return false;

    setAudioSession("playback");
    if (ctx.state !== "running") {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    if (generation !== this.generation) return false;

    const source = ctx.createBufferSource();
    source.buffer = this.buffer(ctx, sound);
    source.loop = loop;
    const gain = ctx.createGain();
    gain.gain.value = volumeToGain(volume);
    source.connect(gain).connect(ctx.destination);
    source.onended = () => {
      if (this.source === source) this.release();
    };
    source.start();
    this.source = source;
    this.gain = gain;
    return true;
  }

  /** Changes the volume of a sound that is already playing (used by the settings slider). */
  setVolume(volume: number): void {
    if (this.gain) this.gain.gain.value = volumeToGain(volume);
  }

  stop(): void {
    this.generation++;
    if (this.source) {
      try {
        this.source.stop();
      } catch {
        // never started
      }
    }
    this.release();
  }

  private release(): void {
    this.source?.disconnect();
    this.gain?.disconnect();
    this.source = null;
    this.gain = null;
    setAudioSession("auto");
  }

  private context(): AudioContext | null {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  private buffer(ctx: AudioContext, sound: AlarmSound): AudioBuffer {
    let buffer = this.buffers.get(sound);
    if (!buffer) {
      const samples = renderAlarm(sound, ctx.sampleRate);
      buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.getChannelData(0).set(samples);
      this.buffers.set(sound, buffer);
    }
    return buffer;
  }
}

function setAudioSession(type: AudioSessionType): void {
  const session = (navigator as AudioSessionNavigator).audioSession;
  if (!session) return;
  try {
    session.type = type;
  } catch {
    // unsupported value on this browser
  }
}

export const alarmPlayer = new AlarmPlayer();
