// ─── "How Stoic is your week?": the result text ──────────────────────────────
// Profiles, practices, readings, "where you go wrong" lines and Academy
// lessons, from the Results and "Academy lessons for each result" sections of
// the assessment doc. Copy rule: no dashes. Quotes are Epictetus in George
// Long's words (the doc's translation decision).
//
// Lessons link to the course page, not the session itself, with "start at
// session N" beside the link: sessions unlock in order once the previous
// session's quiz is passed, so a deep link would land a new member on a
// locked page. Only PHIL 701 is free.

import type { Discipline, Tag } from './questions';

export interface Lesson {
  course: string;      // e.g. 'phil-701'
  code: string;        // e.g. 'PHIL 701'
  session: number;
  title: string;
  free: boolean;
}

export interface Practice {
  name: string;
  text: string;
  reading: string;
  lesson: Lesson | null;
  /** A passage from the reading, verbatim in George Long's translation. */
  quote?: Quote;
}

/**
 * Epictetus in George Long's translation (The Discourses of Epictetus, with
 * the Encheiridion and Fragments, 1890), the quiz's chosen translation. Each
 * quote is checked word for word against the source file in
 * data/raw/epictetus-enchiridion-long-1890 by the smoke script. Pieces of one
 * chapter that are not contiguous are joined with " … ".
 */
export interface Quote {
  text: string;
  /** The Encheiridion chapter, or chapter.section, the text comes from. */
  chapter: string;
}

export function quoteCitation(quote: Quote): string {
  return `Epictetus, Enchiridion ${quote.chapter}, tr. George Long`;
}

export type ProfileKey = Discipline | 'steady';

export interface Profile {
  key: ProfileKey;
  heading: string;
  body: string;
  /** Shown first, and the only one on the free result: it has a free lesson. */
  practices: Practice[];
  cabinetQuestion: string;
  overview: Lesson | null;
}

const L = (course: string, session: number, title: string): Lesson => ({
  course,
  code: course.replace('phil-', 'PHIL '),
  session,
  title,
  free: course === 'phil-701',
});

export function lessonHref(lesson: Lesson): string {
  return `/dashboard/courses/${lesson.course}`;
}

const MORNING_SORT: Practice = {
  name: 'Morning sort',
  text: 'Each morning, write the three things on your mind. Mark each as up to you or not. For each one that is not, write the part of it that is.',
  reading: 'Enchiridion 1 and Discourses 1.1',
  quote: { chapter: '1', text: 'Of things some are in our power, and others are not. … And the things in our power are by nature free, not subject to restraint nor hindrance: but the things not in our power are weak, slavish, subject to restraint, in the power of others.' },
  lesson: L('phil-701', 4, 'The Discipline of Desire'),
};
const GIVE_IT_BACK: Practice = {
  name: 'Give it back',
  text: 'When you feel a loss or the fear of one, say to yourself that it was lent, not owned.',
  reading: 'Enchiridion 3 and 11',
  quote: { chapter: '11', text: 'Never say about any thing, I have lost it, but say I have restored it. … So long as he may allow you, take care of it as a thing which belongs to another, as travellers do with their inn.' },
  lesson: L('phil-703', 8, 'The Cynic Ideal and the Inviolable Self'),
};
const PRACTICE_FEAR: Practice = {
  name: 'Practice the thing you fear',
  text: 'Pick one day to live more plainly than usual, with simple food and no small comforts, and ask at the end, "Is this what I was afraid of?"',
  reading: 'Seneca, Letter 18.5 to 7',
  lesson: L('phil-707', 8, 'The Digital Askesis'),
};
const LOOK_ODD: Practice = {
  name: 'Look odd for a good reason',
  text: 'Do one thing this week you think is right that will look odd to others.',
  reading: 'Enchiridion 13 and Meditations 12.4',
  quote: { chapter: '13', text: 'If you would improve, submit to be considered without sense and foolish with respect to externals.' },
  lesson: L('phil-707', 3, 'The Opinion of Others, Industrialized'),
};

const ROLES_LIST: Practice = {
  name: 'Roles list',
  text: 'Write down your roles: parent, partner, colleague, friend, neighbour, citizen. Next to each, one thing you owe this week. Do them.',
  reading: 'Discourses 2.10 and Enchiridion 30',
  quote: { chapter: '30', text: 'Does a brother wrong you? Maintain then your own position towards him, and do not examine what he is doing, but what you must do that your will shall be conformable to nature.' },
  lesson: L('phil-701', 5, 'The Discipline of Action, Living Among Others'),
};
const RESERVE_CLAUSE: Practice = {
  name: 'Reserve clause',
  text: 'Before each important task, say "I will do this, if nothing prevents it," and judge yourself on how you did it, not on how it landed.',
  reading: 'Enchiridion 4 and Seneca, On Tranquility of Mind 13',
  quote: { chapter: '4', text: 'If any hindrance to bathing shall happen, let this thought be ready: it was not this only that I intended, but I intended also to maintain my will in a way conformable to nature; but I shall not maintain it so, if I am vexed at what happens.' },
  lesson: L('phil-702', 4, 'The Discipline of Action'),
};
const DO_IT_FIRST: Practice = {
  name: 'Do it first',
  text: 'Each morning, do the one task you most want to put off before anything else.',
  reading: 'Meditations 5.1',
  lesson: L('phil-701', 10, 'Living According to Nature'),
};
const MORNING_REMINDER: Practice = {
  name: 'The morning reminder',
  text: 'Before you leave the house, expect to meet difficult people today, and recall that they do wrong from ignorance, as you sometimes do.',
  reading: 'Meditations 2.1, Meditations 11.18 and Discourses 1.28',
  lesson: L('phil-706', 6, 'The Practice, Living Without Anger'),
};

const THE_PAUSE: Practice = {
  name: 'The pause',
  text: 'When something jolts you, say "You are an impression, not the thing itself," and ask whether it concerns what is up to you.',
  reading: 'Enchiridion 1.5 and Discourses 2.18',
  quote: { chapter: '1.5', text: 'Straightway then practise saying to every harsh appearance, You are an appearance, and in no manner what you appear to be.' },
  lesson: L('phil-701', 3, 'Impressions, Assent, and the Ruling Faculty'),
};
const TWO_LINES: Practice = {
  name: 'Two lines',
  text: 'Once a day, write a moment that upset you in two lines. First line: what a camera would have recorded. Second line: what you added.',
  reading: 'Meditations 8.49 and 6.13',
  // No lesson teaches 8.49 or 6.13 yet; this is the nearest.
  lesson: L('phil-702', 5, 'The Discipline of Assent'),
};
const EVENING_REVIEW: Practice = {
  name: 'Evening review',
  text: 'Before sleep, ask three questions. What did I do well? Where did I slip? What will I do differently?',
  reading: 'Seneca, On Anger 3.36',
  lesson: L('phil-706', 6, 'The Practice, Living Without Anger'),
};

const SIGNS_OF_PROGRESS: Practice = {
  name: 'Signs of progress',
  text: 'At the end of the week, read Epictetus\'s signs of a person making progress and mark the ones that were true of you.',
  reading: 'Enchiridion 48',
  quote: { chapter: '48', text: 'The signs (marks) of one who is making progress are these: he censures no man, he praises no man, he blames no man, he accuses no man, he says nothing about himself as if he were somebody or knew something.' },
  lesson: L('phil-701', 9, 'The Stoic Sage and the Prokopton'),
};
const COUNT_THE_DAYS: Practice = {
  name: 'Count the days',
  text: 'Count the days without anger or complaint, as Epictetus suggests, and watch the gaps between lapses grow.',
  reading: 'Discourses 2.18.11 to 14',
  lesson: L('phil-703', 6, 'Living Among Others'),
};

export const PROFILES: Record<ProfileKey, Profile> = {
  desire: {
    key: 'desire',
    heading: 'Your peace is on loan from things you don\'t control',
    body: 'You care about the right things, but you let health, money, plans and other people\'s opinions decide whether you are well. When they go your way you are fine. When they don\'t, the day goes with them. The judgment underneath is that these things are goods and evils in themselves, rather than material for how you act.',
    practices: [MORNING_SORT, GIVE_IT_BACK, PRACTICE_FEAR],
    cabinetQuestion: 'What did I want this week that I would have been fine without?',
    overview: L('phil-702', 3, 'The Discipline of Desire'),
  },
  action: {
    key: 'action',
    heading: 'You know what\'s right. Doing it is the gap.',
    body: 'You often see the right thing clearly and then hold back, because the result is uncertain, because it is uncomfortable, or because "it\'s not up to me" sounds like wisdom. Or you act, but your own plans crowd out what you owe the people around you. The judgment underneath is that acting well depends on the outcome, when the Stoics hold that the acting is the good part.',
    practices: [ROLES_LIST, RESERVE_CLAUSE, DO_IT_FIRST],
    cabinetQuestion: 'What did I owe someone this week that I put off, and why?',
    overview: L('phil-702', 4, 'The Discipline of Action'),
  },
  assent: {
    key: 'assent',
    heading: 'You agree with your first impression too fast',
    body: 'Something happens, a story arrives with it, and you accept the story as fact: they meant it, this is a disaster, I am bad at this. Most of the distress comes from that added verdict, not from the event. The judgment underneath is that what seems true at first glance is true.',
    practices: [THE_PAUSE, TWO_LINES, EVENING_REVIEW],
    cabinetQuestion: 'What did I believe this week that turned out not to be true?',
    overview: L('phil-701', 6, 'Philosophy as Attention'),
  },
  steady: {
    key: 'steady',
    heading: 'Steady across all three',
    body: 'No discipline lags far behind, so the work is refinement. Your most frequent slip is named below, with its reading.',
    practices: [SIGNS_OF_PROGRESS, COUNT_THE_DAYS],
    cabinetQuestion: 'Where did I slip this week, and what was I telling myself just before?',
    overview: null,
  },
};

/**
 * The practices shown for a profile, after the variants for the top tag:
 * D3 and A4 swap in their own third practice, S2 adds a line to the evening
 * review, and S4 adds a reading on attention.
 */
export function practicesFor(profile: ProfileKey, topTag: Tag | null): Practice[] {
  const list = [...PROFILES[profile].practices];
  if (profile === 'desire' && topTag === 'D3') list[2] = LOOK_ODD;
  if (profile === 'action' && topTag === 'A4') list[2] = MORNING_REMINDER;
  if (profile === 'assent' && topTag === 'S2') {
    list[2] = {
      ...EVENING_REVIEW,
      text: `${EVENING_REVIEW.text} Add one more: whose behaviour did I take personally, and what else might explain it?`,
      reading: `${EVENING_REVIEW.reading}; Enchiridion 42 and Discourses 1.18`,
      lesson: L('phil-706', 2, 'The Thief and the Mistaken Judgment'),
    };
  }
  if (profile === 'assent' && topTag === 'S4') {
    list[2] = {
      ...EVENING_REVIEW,
      text: `${EVENING_REVIEW.text} Your attention goes wherever it is pulled, so read Epictetus on attention too.`,
      reading: `${EVENING_REVIEW.reading}; Discourses 4.12`,
      lesson: L('phil-707', 2, 'Prosoche Under Siege'),
    };
  }
  return list;
}

/** The free result's one practice: the one with a free PHIL 701 lesson. */
export function freePractice(profile: ProfileKey): Practice {
  return PROFILES[profile].practices[0];
}

export const TAG_LINES: Record<Tag, { line: string; reading: string }> = {
  D1: { line: 'You treat outcomes and things as if your good depended on them.', reading: 'Enchiridion 1' },
  D2: { line: 'You fight what has already happened or cannot be stopped.', reading: 'Enchiridion 8' },
  D3: { line: 'You let other people\'s opinion set your worth.', reading: 'Meditations 12.4' },
  A1: { line: 'You mistake stepping back for wisdom when the situation asks you to act.', reading: 'Meditations 5.1' },
  A2: { line: 'You wait for a guaranteed result before you act.', reading: 'Meditations 9.29' },
  A3: { line: 'Your own plans crowd out what you owe others.', reading: 'Discourses 2.10' },
  A4: { line: 'You meet wrongdoing with anger instead of correction or patience.', reading: 'Meditations 11.18' },
  S1: { line: 'You take your first impression as the truth.', reading: 'Enchiridion 1.5' },
  S2: { line: 'You read intent into other people\'s actions.', reading: 'Enchiridion 42' },
  S3: { line: 'You find reasons for what you already wanted.', reading: 'Meditations 6.21' },
  S4: { line: 'Your attention goes wherever it is pulled.', reading: 'Discourses 4.12' },
  C: { line: 'You treat feeling nothing as the goal.', reading: 'Discourses 3.2.4' },
};

export const COLD_NOTE = {
  text: 'Several of your answers lean toward shutting feeling off or stepping away from people. That is a common picture of Stoicism, but not the one the Stoics held. Epictetus says he should not be unfeeling like a statue, but should keep his relationships as a son, a brother, a father and a citizen (Discourses 3.2.4). Marcus admired his teacher Sextus for being free of passion and full of affection at the same time (Meditations 1.9). The aim is to feel and act rightly, not to feel nothing.',
  lesson: L('phil-701', 7, 'Passions, Emotions, and the Eupatheiai'),
};

export const BAND_TEXT: Record<string, string> = {
  'Starting out': 'The ideas are new or not yet in your reactions.',
  'Practicing': 'You know the principle and sometimes act on it.',
  'Steady': 'The training shows under ordinary pressure.',
  'Well trained': 'It holds under real pressure. Keep going; progress is the whole game.',
};

/** The Cabinet member the result's question opens: Marcus is free for every member. */
export const CABINET_COUNSELOR = { slug: 'marcus', name: 'Marcus Aurelius' };
