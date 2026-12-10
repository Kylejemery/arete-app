// The Circles of Concern: Hierocles' circles, as a Garden exhibit.
//
// Mirrored in the web app at web/src/lib/circles.ts. Keep the two in step:
// they are byte-identical apart from the import line and this note.
//
// What the exhibit holds is the visitor's own list of the people in each of
// their circles, and the people they have drawn inward. That is private, so it
// lives in its own table, concern_circles, one row per visitor, readable and
// writable only by its owner under row-level security (see
// supabase/migrations/20261210204500_concern_circles.sql). It never travels on
// the exhibit row, never reaches another visitor, and is never sent to a
// model. A visitor who is not signed in can still fill the circles; they stay
// on the screen and are gone when it closes.
//
// The text. Hierocles' circles survive in one passage of Stobaeus, Anthology
// 4.84.23 (Hense). Thomas Taylor's 1822 translation is public domain, but it
// is not in the corpus and could not be checked word for word when this was
// written, so nothing below quotes Hierocles. Every line attributed to him is
// a paraphrase and says so. The two passages that are quoted, Epictetus and
// Marcus Aurelius, are verbatim from George Long's translations in rag_corpus.
import { supabase } from '@/lib/supabase';

/** A ring's place, counted from the centre. 1 is the innermost ring a person can stand in. */
export type RingIndex = 1 | 2 | 3 | 4 | 5 | 6;

export interface Ring {
  index: RingIndex;
  name: string;
  /** Who belongs here, in a line. */
  gloss: string;
  /** What Hierocles put in this ring, in our words. */
  hierocles: string;
}

// Hierocles counts more rings than this: after the household he has the
// nearer relations and then the rest of the kin, and after the district he
// has the tribe and then the city. Each pair is folded into one ring here,
// because the distinction no longer maps onto anything a reader has.
export const CENTRE = {
  name: 'You',
  gloss: 'Your own mind, and close around it your body.',
  hierocles: 'The first circle is drawn round the mind itself, and it holds the body and what is kept for the body\'s sake.',
} as const;

export const RINGS: readonly Ring[] = [
  {
    index: 1,
    name: 'Household',
    gloss: 'Parents, brothers and sisters, a partner, children.',
    hierocles: 'The second circle holds parents, brothers and sisters, wife and children.',
  },
  {
    index: 2,
    name: 'Kin',
    gloss: 'Grandparents, uncles and aunts, cousins, nieces and nephews, and the rest of your relations.',
    hierocles: 'Then come uncles and aunts, grandparents, nephews and nieces, cousins, and after them every other relation.',
  },
  {
    index: 3,
    name: 'Neighbours',
    gloss: 'The people of your own district, the ones you pass on the street.',
    hierocles: 'Next, the people of your own deme, the local district.',
  },
  {
    index: 4,
    name: 'Fellow citizens',
    gloss: 'Your town or city.',
    hierocles: 'Then the members of your tribe, and then your fellow citizens.',
  },
  {
    index: 5,
    name: 'Countrymen',
    gloss: 'People of the towns around yours, and of your own country.',
    hierocles: 'Then the people of the neighbouring towns, and those who share your country.',
  },
  {
    index: 6,
    name: 'The human race',
    gloss: 'Everyone, the people you will never meet included.',
    hierocles: 'The outermost and largest circle holds the whole human race.',
  },
] as const;

export function ringOf(index: number): Ring | undefined {
  return RINGS.find(r => r.index === index);
}

// What Hierocles told his reader to do with the circles, in our words.
export const DRAW_INWARD =
  'Hierocles said the task of a well-tempered person is to draw the circles together toward the centre: to keep moving people from the outer circles into the inner ones, and to treat each as if they stood one ring closer.';

export const DRAW_INWARD_PRACTICE =
  'He meant it practically. Call a cousin brother, an uncle father, an aunt mother, and let the name carry the treatment with it.';

export const HIEROCLES_CITATION = 'Hierocles, in Stobaeus, Anthology 4.84.23 · paraphrased';

// Verbatim, from rag_corpus. Epictetus, Discourses 2.10 (Long, 1877) and
// Marcus Aurelius, Meditations 6.44 (Long, 1862).
export const EPICTETUS_PASSAGE =
  'Consider who you are. In the first place, you are a man... Further, you are a citizen of the world, and a part of it... After this remember that you are a son... After this know that you are a brother also...';
export const EPICTETUS_CITATION = 'Epictetus, Discourses 2.10 · tr. George Long';

export const MARCUS_PASSAGE =
  'But my nature is rational and social; and my city and country, so far as I am Antoninus, is Rome, but so far as I am a man, it is the world.';
export const MARCUS_CITATION = 'Marcus Aurelius, Meditations 6.44 · tr. George Long';

// ── the visitor's circles ───────────────────────────────────────────────

export interface Person {
  id: string;
  name: string;
  /** Where the person stands now. */
  ring: RingIndex;
  /** Where the visitor first placed them, so a drawing in can be undone. */
  home: RingIndex;
}

export interface Drawing {
  id: string;
  personId: string;
  /** The name at the time, so the history still reads after a removal. */
  name: string;
  from: RingIndex;
  to: RingIndex;
  /** One thing the visitor means to do. May be empty. */
  intention: string;
  at: string;
}

export interface Circles {
  people: Person[];
  drawings: Drawing[];
}

export const EMPTY_CIRCLES: Circles = { people: [], drawings: [] };

export const MAX_NAME_CHARS = 60;
export const MAX_INTENTION_CHARS = 200;
export const MAX_PEOPLE = 200;
const MAX_DRAWINGS = 100;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function isRing(v: unknown): v is RingIndex {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 6;
}

function cleanText(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/**
 * The stored value made safe to draw. Anything that is not a well formed
 * person or drawing is dropped rather than trusted, since the column is
 * plain jsonb.
 */
export function cleanCircles(raw: unknown): Circles {
  const r = (raw ?? {}) as { people?: unknown; drawings?: unknown };
  const people: Person[] = [];
  if (Array.isArray(r.people)) {
    for (const p of r.people.slice(0, MAX_PEOPLE)) {
      const o = (p ?? {}) as Record<string, unknown>;
      const name = cleanText(o.name, MAX_NAME_CHARS);
      if (!name || typeof o.id !== 'string' || !isRing(o.ring)) continue;
      people.push({ id: o.id, name, ring: o.ring, home: isRing(o.home) ? o.home : o.ring });
    }
  }
  const drawings: Drawing[] = [];
  if (Array.isArray(r.drawings)) {
    for (const d of r.drawings.slice(-MAX_DRAWINGS)) {
      const o = (d ?? {}) as Record<string, unknown>;
      const name = cleanText(o.name, MAX_NAME_CHARS);
      if (!name || typeof o.id !== 'string' || typeof o.personId !== 'string') continue;
      if (!isRing(o.from) || !isRing(o.to) || typeof o.at !== 'string') continue;
      drawings.push({
        id: o.id, personId: o.personId, name, from: o.from, to: o.to,
        intention: cleanText(o.intention, MAX_INTENTION_CHARS), at: o.at,
      });
    }
  }
  return { people, drawings };
}

// ── changes. Each returns a new value and leaves its argument alone. ─────

export function addPerson(c: Circles, name: string, ring: RingIndex): Circles {
  const clean = cleanText(name, MAX_NAME_CHARS);
  if (!clean || c.people.length >= MAX_PEOPLE) return c;
  return { ...c, people: [...c.people, { id: newId(), name: clean, ring, home: ring }] };
}

export function removePerson(c: Circles, id: string): Circles {
  return { ...c, people: c.people.filter(p => p.id !== id) };
}

/** People who can be drawn in: anyone outside the household ring. */
export function drawable(c: Circles): Person[] {
  return c.people.filter(p => p.ring > 1).sort((a, b) => a.ring - b.ring || a.name.localeCompare(b.name));
}

/** Moves a person one ring toward the centre and records it. */
export function drawInward(c: Circles, personId: string, intention: string, now = new Date()): Circles {
  const person = c.people.find(p => p.id === personId);
  if (!person || person.ring <= 1) return c;
  const to = (person.ring - 1) as RingIndex;
  const drawing: Drawing = {
    id: newId(), personId, name: person.name, from: person.ring, to,
    intention: cleanText(intention, MAX_INTENTION_CHARS), at: now.toISOString(),
  };
  return {
    people: c.people.map(p => (p.id === personId ? { ...p, ring: to } : p)),
    drawings: [...c.drawings, drawing].slice(-MAX_DRAWINGS),
  };
}

/** Undoes a drawing in: the person goes back out one ring and the record goes. */
export function letGo(c: Circles, drawingId: string): Circles {
  const d = c.drawings.find(x => x.id === drawingId);
  if (!d) return c;
  return {
    people: c.people.map(p => (p.id === d.personId && p.ring === d.to ? { ...p, ring: d.from } : p)),
    drawings: c.drawings.filter(x => x.id !== drawingId),
  };
}

/** The drawings made in the last seven days, newest first. */
export function thisWeek(c: Circles, now = new Date()): Drawing[] {
  const since = now.getTime() - WEEK_MS;
  return c.drawings.filter(d => Date.parse(d.at) >= since).sort((a, b) => b.at.localeCompare(a.at));
}

/** The drawings before this week, newest first. */
export function earlier(c: Circles, now = new Date()): Drawing[] {
  const since = now.getTime() - WEEK_MS;
  return c.drawings.filter(d => Date.parse(d.at) < since).sort((a, b) => b.at.localeCompare(a.at));
}

export function peopleIn(c: Circles, ring: RingIndex): Person[] {
  return c.people.filter(p => p.ring === ring);
}

// ── storage ──────────────────────────────────────────────────────────────

/**
 * The signed-in visitor's circles, or null when nobody is signed in. Throws
 * on a failed read so the screen can say so rather than show empty circles
 * that a later save would write over.
 */
export async function loadCircles(): Promise<{ userId: string; circles: Circles } | null> {
  const { data: { session } } = await supabase.auth.getSession();
  const userId = session?.user?.id;
  if (!userId) return null;
  const { data, error } = await supabase
    .from('concern_circles')
    .select('people, drawings')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return { userId, circles: cleanCircles(data ?? EMPTY_CIRCLES) };
}

/** Writes the whole value. Row-level security limits it to the caller's own row. */
export async function saveCircles(userId: string, c: Circles): Promise<void> {
  const clean = cleanCircles(c);
  const { error } = await supabase
    .from('concern_circles')
    .upsert(
      { user_id: userId, people: clean.people, drawings: clean.drawings, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' },
    );
  if (error) throw error;
}
