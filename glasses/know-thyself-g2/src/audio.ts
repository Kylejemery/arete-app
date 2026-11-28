// Audio from the G2 microphone arrives as processed 16 kHz signed 16-bit
// little-endian PCM, about 100 ms per frame (Even Hub SDK 0.0.16). Two jobs
// here, both pure so they can be tested off the glasses:
//
//   Recorder   hold-to-ask: keep every frame until released, capped.
//   Segmenter  listen mode: cut continuous audio into utterances with an
//              energy gate, so each one can be transcribed on its own.

export const SAMPLE_RATE = 16000;
export const FRAME_MS = 100;

export type Speaker = 'me' | 'other' | 'unknown';

export function concat(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

/** Root mean square of one s16le frame, 0..32768. */
export function rms(frame: Uint8Array): number {
  const n = Math.floor(frame.length / 2);
  if (!n) return 0;
  const view = new DataView(frame.buffer, frame.byteOffset, n * 2);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const s = view.getInt16(i * 2, true);
    sum += s * s;
  }
  return Math.sqrt(sum / n);
}

export function bytesForSeconds(s: number): number {
  return Math.round(s * SAMPLE_RATE * 2);
}

export class Recorder {
  private chunks: Uint8Array[] = [];
  private size = 0;
  private maxSeconds: number;
  constructor(maxSeconds = 30) {
    this.maxSeconds = maxSeconds;
  }
  push(frame: Uint8Array): void {
    if (this.size + frame.length > bytesForSeconds(this.maxSeconds)) return;
    this.chunks.push(frame);
    this.size += frame.length;
  }
  get seconds(): number {
    return this.size / (SAMPLE_RATE * 2);
  }
  take(): Uint8Array {
    const out = concat(this.chunks);
    this.chunks = [];
    this.size = 0;
    return out;
  }
}

export interface Utterance {
  pcm: Uint8Array;
  speaker: Speaker;
  seconds: number;
}

export interface SegmenterOptions {
  /** Frames of quiet that end an utterance. */
  hangFrames?: number;
  /** Longest utterance before it is cut anyway. */
  maxFrames?: number;
  /** Fewer voiced frames than this and the segment is dropped as noise. */
  minVoicedFrames?: number;
  /** Absolute floor below which nothing counts as speech. */
  minLevel?: number;
  /** Speech must be this many times the tracked noise floor. */
  ratio?: number;
}

/**
 * Energy-gated utterance cutter. The noise floor tracks quiet frames slowly,
 * so a fan or a café raises the gate instead of producing a stream of
 * empty segments. Two frames of pre-roll keep the first syllable.
 */
export class Segmenter {
  private floor = 200;
  private active: Uint8Array[] = [];
  private roles: Speaker[] = [];
  private preroll: Uint8Array[] = [];
  private quiet = 0;
  private voiced = 0;
  private o: Required<SegmenterOptions>;

  constructor(opts: SegmenterOptions = {}) {
    this.o = {
      hangFrames: opts.hangFrames ?? 12,
      maxFrames: opts.maxFrames ?? 250,
      minVoicedFrames: opts.minVoicedFrames ?? 6,
      minLevel: opts.minLevel ?? 300,
      ratio: opts.ratio ?? 3,
    };
  }

  /** Feed one frame; returns a finished utterance when one closes. */
  push(frame: Uint8Array, speaker: Speaker = 'unknown'): Utterance | null {
    const level = rms(frame);
    const speech = level > Math.max(this.o.minLevel, this.floor * this.o.ratio);

    if (!this.active.length) {
      if (!speech) {
        this.floor = this.floor * 0.95 + level * 0.05;
        this.preroll.push(frame);
        if (this.preroll.length > 2) this.preroll.shift();
        return null;
      }
      this.active = [...this.preroll];
      this.preroll = [];
      this.quiet = 0;
      this.voiced = 0;
      this.roles = [];
    }

    this.active.push(frame);
    if (speech) {
      this.voiced++;
      this.quiet = 0;
      this.roles.push(speaker);
    } else {
      this.quiet++;
    }

    if (this.quiet >= this.o.hangFrames || this.active.length >= this.o.maxFrames) {
      return this.close();
    }
    return null;
  }

  /** Close whatever is open (listen mode turned off mid-sentence). */
  flush(): Utterance | null {
    return this.active.length ? this.close() : null;
  }

  private close(): Utterance | null {
    const frames = this.active;
    const voiced = this.voiced;
    const speaker = majority(this.roles);
    this.active = [];
    this.roles = [];
    this.voiced = 0;
    this.quiet = 0;
    if (voiced < this.o.minVoicedFrames) return null;
    const pcm = concat(frames);
    return { pcm, speaker, seconds: pcm.length / (SAMPLE_RATE * 2) };
  }
}

function majority(roles: Speaker[]): Speaker {
  const n = { me: 0, other: 0, unknown: 0 };
  for (const r of roles) n[r]++;
  if (n.me > n.other && n.me >= n.unknown) return 'me';
  if (n.other > n.me && n.other >= n.unknown) return 'other';
  return n.me || n.other ? (n.me >= n.other ? 'me' : 'other') : 'unknown';
}
