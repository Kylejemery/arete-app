// ─── "How Stoic is your week?": scoring ──────────────────────────────────────
// The Scoring section of the assessment doc, as code. Pure functions: the
// public page scores in the browser and the member page scores the same way
// before it saves, so both always agree. Checks in
// src/scripts/stoic-week-smoke.ts (npx tsx src/scripts/stoic-week-smoke.ts).

import {
  DISCIPLINES, VIRTUES, QUESTIONS, tagDiscipline,
  type Discipline, type Question, type Tag, type Virtue,
} from './questions';
import type { ProfileKey } from './results';

export type Version = 'free' | 'full';

/** Question number to answer id, or 'skip' for "Doesn't apply to me". */
export type Responses = Record<number, 'a' | 'b' | 'c' | 'd' | 'skip'>;

export type Band = 'Starting out' | 'Practicing' | 'Steady' | 'Well trained';

export interface Score {
  version: Version;
  /** Points and the most each discipline could score after skips. */
  points: Record<Discipline, { got: number; max: number }>;
  /** Discipline scores as whole percentages. */
  pct: Record<Discipline, number>;
  overall: number;
  band: Band;
  /** The weakest discipline, or null when the even profile applies. */
  weakest: Discipline | null;
  profile: ProfileKey;
  /** Most frequent misjudgment tag; null if every answer was the trained one. */
  topTag: Tag | null;
  tagCounts: Partial<Record<Tag, number>>;
  coldFlag: boolean;
  virtuePct: Record<Virtue, number | null>;
  /** The lowest virtue, named only when it sits 15 or more points below the highest. */
  weakVirtue: Virtue | null;
}

const TAG_ORDER: Tag[] = ['D1', 'D2', 'D3', 'A1', 'A2', 'A3', 'A4', 'S1', 'S2', 'S3', 'S4', 'C'];

export function questionsFor(version: Version): Question[] {
  return version === 'free' ? QUESTIONS.filter((q) => q.free) : QUESTIONS;
}

export function bandFor(score: number): Band {
  if (score >= 85) return 'Well trained';
  if (score >= 65) return 'Steady';
  if (score >= 40) return 'Practicing';
  return 'Starting out';
}

/**
 * True when every scene of the take has an answer (or a skip, where allowed).
 * `questions` is the take's scenes; by default the classic set.
 */
export function isComplete(version: Version, responses: Responses, questions: Question[] = questionsFor(version)): boolean {
  return questions.every((q) => {
    const r = responses[q.n];
    if (r === 'skip') return version === 'full' && !!q.canSkip;
    return !!r;
  });
}

/**
 * Score a take. `questions` is the scenes it showed: the classic set by
 * default, or a draw from the bank (draw.ts). Scores are always over the
 * scenes actually shown, so a drawn take scores on the same scale.
 */
export function score(version: Version, responses: Responses, questions: Question[] = questionsFor(version)): Score {
  const points = Object.fromEntries(DISCIPLINES.map((d) => [d, { got: 0, max: 0 }])) as Score['points'];
  const virtue = Object.fromEntries(VIRTUES.map((v) => [v, { got: 0, n: 0 }])) as Record<Virtue, { got: number; n: number }>;
  const tagCounts: Partial<Record<Tag, number>> = {};

  for (const q of questions) {
    const r = responses[q.n];
    if (!r) throw new Error(`Question ${q.n} has no answer.`);
    if (r === 'skip') {
      if (version !== 'full' || !q.canSkip) throw new Error(`Question ${q.n} cannot be skipped.`);
      continue;
    }
    const answer = q.answers.find((a) => a.id === r);
    if (!answer) throw new Error(`Question ${q.n} has no answer ${r}.`);
    points[q.discipline].got += answer.points;
    points[q.discipline].max += 3;
    virtue[q.virtue].got += answer.points;
    virtue[q.virtue].n += 1;
    if (answer.tag) tagCounts[answer.tag] = (tagCounts[answer.tag] ?? 0) + 1;
  }

  const raw = Object.fromEntries(
    DISCIPLINES.map((d) => [d, points[d].max ? (points[d].got / points[d].max) * 100 : 0]),
  ) as Record<Discipline, number>;
  const pct = Object.fromEntries(DISCIPLINES.map((d) => [d, Math.round(raw[d])])) as Record<Discipline, number>;
  const overall = Math.round((raw.desire + raw.action + raw.assent) / 3);
  const band = bandFor(overall);

  // Weakest: the lowest score; on a tie, desire, then action, then assent
  // (Epictetus's order of urgency, Discourses 3.2.3). DISCIPLINES is already
  // in that order, so the first minimum wins.
  let lowest: Discipline = 'desire';
  for (const d of DISCIPLINES) if (raw[d] < raw[lowest] - 1e-9) lowest = d;

  // Even profile: all three within 2 points of each other, measured against
  // a full discipline (9 questions, or 6 in the free quiz, whether classic or
  // drawn), and 65 or more overall. In percentage points that is 2/27 or
  // 2/18 of a discipline.
  const perDiscipline = (version === 'free' ? 6 : 9) * 3;
  const spread = Math.max(raw.desire, raw.action, raw.assent) - Math.min(raw.desire, raw.action, raw.assent);
  const even = spread <= (2 / perDiscipline) * 100 + 1e-9 && overall >= 65;
  const weakest = even ? null : lowest;

  // Where you go wrong: the most frequent tag; on a tie, the tag from the
  // weakest discipline; past that, the doc's order.
  let topTag: Tag | null = null;
  const most = Math.max(0, ...Object.values(tagCounts).map((n) => n ?? 0));
  if (most > 0) {
    const tied = TAG_ORDER.filter((t) => tagCounts[t] === most);
    topTag = tied.find((t) => tagDiscipline(t) === lowest) ?? tied[0];
  }

  const virtuePct = Object.fromEntries(
    VIRTUES.map((v) => [v, virtue[v].n ? Math.round((virtue[v].got / (virtue[v].n * 3)) * 100) : null]),
  ) as Record<Virtue, number | null>;
  const known = VIRTUES.filter((v) => virtuePct[v] !== null);
  let weakVirtue: Virtue | null = null;
  if (known.length > 1) {
    const low = known.reduce((a, b) => ((virtuePct[b]! < virtuePct[a]!) ? b : a));
    const high = known.reduce((a, b) => ((virtuePct[b]! > virtuePct[a]!) ? b : a));
    if (virtuePct[high]! - virtuePct[low]! >= 15) weakVirtue = low;
  }

  return {
    version,
    points,
    pct,
    overall,
    band,
    weakest,
    profile: weakest ?? 'steady',
    topTag,
    tagCounts,
    coldFlag: (tagCounts.C ?? 0) >= 3,
    virtuePct,
    weakVirtue,
  };
}

/**
 * The order questions are shown in: mixed across disciplines so nobody can
 * guess the theme from a run of questions. Deterministic for a given seed,
 * so a page reload keeps the same order.
 */
export function showOrder(questions: Question[], seed: number): Question[] {
  const rand = mulberry32(seed);
  const pools = Object.fromEntries(
    DISCIPLINES.map((d) => [d, shuffle(questions.filter((q) => q.discipline === d), rand)]),
  ) as Record<Discipline, Question[]>;
  // Deal one from each discipline in turn, in a fresh discipline order each
  // round, so the three never fall into a visible pattern.
  const out: Question[] = [];
  while (DISCIPLINES.some((d) => pools[d].length)) {
    for (const d of shuffle([...DISCIPLINES], rand)) {
      const next = pools[d].shift();
      if (next) out.push(next);
    }
  }
  return out;
}

/** Answer order for one question, deterministic for a seed. */
export function answerOrder(q: Question, seed: number): Question['answers'] {
  return shuffle([...q.answers], mulberry32(seed * 31 + q.n));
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
