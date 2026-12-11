// ─── "How Stoic is your week?": which scenes a take shows ────────────────────
// The "Rotation and difficulty" section of the assessment doc, as code.
//
// A first take is always the classic set (the free 18, or the full 27), so
// first results stay comparable with each other. After that every take is
// drawn from the bank, discipline by discipline:
//
//   Each discipline sits at a stage, 1 to 3. The stage sets the mix of
//   levels it gets (MIX below). Score 65 or more in a discipline and it moves
//   up a stage next time; under 40 and it moves down; otherwise it stays.
//   Within a level, scenes you have seen least recently come first, so the
//   last take's scenes come back only when a level runs short.
//
// Nothing about the stage is stored: a past take's stage is read from its own
// scenes (how many level 3 scenes it had), so saved results need no new
// column. Pure functions, checked in src/scripts/stoic-week-smoke.ts.

import { DISCIPLINES, QUESTIONS, FREE_QUESTIONS, type Discipline, type Level, type Question } from './questions';
import { ACTIVE, sceneByNumber } from './bank';
import type { Responses, Version } from './scoring';

export type Stage = 1 | 2 | 3;
export type Stages = Record<Discipline, Stage>;

/** Scenes per discipline at level 1, 2 and 3, by stage. */
export const MIX: Record<Version, Record<Stage, [number, number, number]>> = {
  full: { 1: [6, 3, 0], 2: [4, 3, 2], 3: [3, 3, 3] },
  free: { 1: [4, 2, 0], 2: [3, 2, 1], 3: [2, 2, 2] },
};

export const PER_DISCIPLINE: Record<Version, number> = { full: 9, free: 6 };

/** Move a discipline up a stage at this score or above. */
export const STAGE_UP = 65;
/** Move it down a stage below this score. */
export const STAGE_DOWN = 40;

/** What a draw needs to know about an earlier take. */
export interface PastTake {
  /** Scene numbers the take showed, answered or skipped. */
  items: number[];
  pct: Record<Discipline, number>;
}

/** The scene numbers a set of responses covers. */
export function itemsOf(responses: Responses): number[] {
  return Object.keys(responses).map(Number).filter((n) => Number.isInteger(n) && n > 0);
}

/** The scenes behind a list of numbers, skipping any this build does not know. */
export function scenesOf(items: number[]): Question[] {
  return items.map(sceneByNumber).filter((q): q is Question => !!q);
}

/** The classic set for a version: what every first take shows. */
export function classicSet(version: Version): Question[] {
  return version === 'free' ? FREE_QUESTIONS : QUESTIONS;
}

/**
 * The stage a take was drawn at in one discipline, read from its scenes: no
 * level 3 scene means stage 1; a third or more at level 3 means stage 3;
 * anything between is stage 2. Classic sets read as stage 1.
 */
export function stageOf(items: number[], d: Discipline): Stage {
  const qs = scenesOf(items).filter((q) => q.discipline === d);
  const hard = qs.filter((q) => q.level === 3).length;
  if (!hard) return 1;
  return hard >= Math.ceil(qs.length / 3) ? 3 : 2;
}

/** The stages a take was drawn at, one per discipline. */
export function stagesOf(items: number[]): Stages {
  return Object.fromEntries(DISCIPLINES.map((d) => [d, stageOf(items, d)])) as Stages;
}

/** Each discipline's stage for the next take, from the last one. */
export function nextStages(last: PastTake | undefined): Stages {
  const out = { desire: 1, action: 1, assent: 1 } as Stages;
  if (!last) return out;
  for (const d of DISCIPLINES) {
    const s = stageOf(last.items, d);
    const pct = last.pct[d];
    out[d] = (pct >= STAGE_UP ? Math.min(3, s + 1) : pct < STAGE_DOWN ? Math.max(1, s - 1) : s) as Stage;
  }
  return out;
}

/**
 * The disciplines where this take was drawn harder than the one before, so
 * the result can say a lower number there is expected.
 */
export function harderThan(items: number[], before: number[] | undefined): Discipline[] {
  if (!before?.length) return [];
  return DISCIPLINES.filter((d) => stageOf(items, d) > stageOf(before, d));
}

/**
 * The scenes for a take. `past` is earlier takes, newest first. With none,
 * the classic set; otherwise a fresh draw at the stages the last take earned.
 * Deterministic for a seed, so a reload shows the same scenes.
 */
export function planTake(version: Version, past: PastTake[], seed: number): Question[] {
  if (!past.length) return classicSet(version);
  return drawTake(version, nextStages(past[0]), past.map((t) => t.items), seed);
}

/** Draw a whole take at the given stages. */
export function drawTake(version: Version, stages: Stages, seen: number[][], seed: number): Question[] {
  return extendTake([], version, stages, seen, seed);
}

/**
 * Top a set of scenes up to a full take: used when a member carries answers
 * over from the free quiz. Each discipline is filled to its size, levels the
 * stage wants and the set lacks first, then whatever has been seen least.
 */
export function extendTake(
  base: Question[], version: Version, stages: Stages, seen: number[][], seed: number,
): Question[] {
  const rand = mulberry32(seed ^ 0x5eed);
  const have = new Set(base.map((q) => q.n));
  const out = [...base];
  const lastSeen = (n: number) => {
    const i = seen.findIndex((items) => items.includes(n));
    return i < 0 ? Infinity : i;
  };
  // Least recently seen first; never seen counts as longest ago. Ties are
  // broken by a seeded shuffle so two people at the same stage differ.
  const ranked = (pool: Question[]) =>
    shuffle([...pool], rand).sort((a, b) => lastSeen(b.n) - lastSeen(a.n));

  for (const d of DISCIPLINES) {
    const mix = MIX[version][stages[d]];
    const pool = ACTIVE.filter((q) => q.discipline === d && !have.has(q.n) && (version === 'full' || !q.canSkip));
    let room = PER_DISCIPLINE[version] - out.filter((q) => q.discipline === d).length;
    const take = (qs: Question[], count: number) => {
      for (const q of qs) {
        if (count <= 0 || room <= 0) break;
        if (have.has(q.n)) continue;
        have.add(q.n);
        out.push(q);
        count--;
        room--;
      }
    };
    // The levels this stage asks for, hardest first so a short pool at
    // level 3 is noticed before the easier levels fill the room.
    for (const level of [3, 2, 1] as Level[]) {
      const want = mix[level - 1] - out.filter((q) => q.discipline === d && q.level === level).length;
      if (want > 0) take(ranked(pool.filter((q) => q.level === level)), want);
    }
    // Any room left (a level ran short): the nearest levels to the stage.
    if (room > 0) {
      const near = (q: Question) => Math.abs(q.level - stages[d]);
      take(ranked(pool).sort((a, b) => near(a) - near(b)), room);
    }
  }
  return out;
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
