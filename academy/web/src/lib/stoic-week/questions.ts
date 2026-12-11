// ─── "How Stoic is your week?" ───────────────────────────────────────────────
// The 27 scenarios of the Stoic life assessment, from Kyle's Claude Doc
// "Stoic life assessment: questions and scoring" (Dec 2026). Nine per
// discipline, in Epictetus's three areas of training (Discourses 3.2.1 to 5):
// desire 1 to 9, action 10 to 18, assent 19 to 27.
//
// Each answer is worth 3, 2, 1 or 0 points; every answer below 3 carries a
// misjudgment tag. Point values and tags are for scoring only: answers are
// shuffled when shown and questions are mixed across disciplines, so nobody
// can read the right answer off the order or the theme.
//
// `free` marks the 18 questions of the public quiz (six per discipline); the
// full 27 run for signed-in members. `canSkip` marks the two questions that
// assume a particular life (an aging parent, a child or partner): in the full
// version they offer "Doesn't apply to me", which drops the question from
// that discipline's total.
//
// `level` is how hard a scene is: 1 everyday, 2 harder, 3 a hard case where
// the trained answer is less obvious and a wrong answer can look like
// philosophy. The 27 here are the classic set, still what everyone sees on a
// first take; scenes 28 onward live in bank.ts and rotate in on retakes
// (see draw.ts).
//
// Keep this file in step with the doc. Copy rule: no dashes, and no answer
// uses the word "Stoic", "virtue" or "indifferent".

export type Discipline = 'desire' | 'action' | 'assent';
export type Virtue = 'wisdom' | 'justice' | 'courage' | 'moderation';
export type Level = 1 | 2 | 3;
export type Tag =
  | 'D1' | 'D2' | 'D3'
  | 'A1' | 'A2' | 'A3' | 'A4'
  | 'S1' | 'S2' | 'S3' | 'S4'
  | 'C';

export interface Answer {
  /** Stable within its question: the saved record refers to answers by id. */
  id: 'a' | 'b' | 'c' | 'd';
  text: string;
  points: 0 | 1 | 2 | 3;
  /** Every answer below 3 points carries one. */
  tag?: Tag;
}

export interface Question {
  n: number;
  discipline: Discipline;
  virtue: Virtue;
  title: string;
  scene: string;
  answers: Answer[];
  source: string;
  free: boolean;
  canSkip?: boolean;
  level: Level;
}

export const DISCIPLINES: Discipline[] = ['desire', 'action', 'assent'];
export const VIRTUES: Virtue[] = ['wisdom', 'justice', 'courage', 'moderation'];

export const DISCIPLINE_LABEL: Record<Discipline, string> = {
  desire: 'Desire',
  action: 'Action',
  assent: 'Assent',
};

export const DISCIPLINE_GLOSS: Record<Discipline, string> = {
  desire: 'Wanting only what is up to you, accepting what is not',
  action: 'Acting well in your roles, for others, with a reserve clause',
  assent: 'Testing impressions before agreeing to them',
};

export const VIRTUE_LABEL: Record<Virtue, string> = {
  wisdom: 'wisdom',
  justice: 'justice',
  courage: 'courage',
  moderation: 'moderation',
};

/** Which discipline a tag belongs to; C can come from any. */
export function tagDiscipline(tag: Tag): Discipline | null {
  if (tag.startsWith('D')) return 'desire';
  if (tag.startsWith('A')) return 'action';
  if (tag.startsWith('S')) return 'assent';
  return null;
}

/** The classic scenes the doc marks as harder; every other classic one is level 1. */
const CLASSIC_LEVEL_2 = new Set([7, 11, 17, 26]);

/** Builds a scene from its four answers, best first. Exported for bank.ts. */
export function scene(
  n: number,
  discipline: Discipline,
  virtue: Virtue,
  level: Level,
  title: string,
  text: string,
  answers: [string, [string, Tag], [string, Tag], [string, Tag]],
  source: string,
  canSkip = false,
): Question {
  return { ...q(n, discipline, virtue, title, text, answers, source, false, canSkip), level };
}

function q(
  n: number,
  discipline: Discipline,
  virtue: Virtue,
  title: string,
  scene: string,
  answers: [string, [string, Tag], [string, Tag], [string, Tag]],
  source: string,
  free: boolean,
  canSkip = false,
): Question {
  const [best, two, one, zero] = answers;
  return {
    n, discipline, virtue, title, scene, source, free,
    ...(canSkip ? { canSkip } : {}),
    level: CLASSIC_LEVEL_2.has(n) ? 2 : 1,
    answers: [
      { id: 'a', text: best, points: 3 },
      { id: 'b', text: two[0], points: 2, tag: two[1] },
      { id: 'c', text: one[0], points: 1, tag: one[1] },
      { id: 'd', text: zero[0], points: 0, tag: zero[1] },
    ],
  };
}

export const QUESTIONS: Question[] = [
  // ── Desire and aversion ──────────────────────────────────────────────────
  q(1, 'desire', 'justice', 'Passed over',
    'You were sure the promotion was yours. It went to a colleague.',
    [
      'It stings. You ask what was in your hands, the quality of your work and how you treated people, and put your attention there. You congratulate your colleague and mean it.',
      ['You are disappointed for a few days, keep doing good work, and start looking for a place where you will be appreciated.', 'D1'],
      ['You replay it for weeks and feel your worth at work has dropped.', 'D3'],
      ['You decide you never cared about the job and stop putting in effort.', 'C'],
    ],
    'Enchiridion 25', true),
  q(2, 'desire', 'moderation', 'Cracked screen',
    'On the way to an important meeting your phone slips and the screen shatters.',
    [
      'It was always breakable. You note a repair for later and give the meeting your full attention.',
      ['You are irritated through the meeting and over it by evening.', 'D2'],
      ['It ruins the morning and you tell everyone about it.', 'D2'],
      ['You buy the newest model that afternoon to feel better.', 'D1'],
    ],
    'Enchiridion 3', false),
  q(3, 'desire', 'courage', 'Waiting on tests',
    'Your doctor orders tests after a worrying result. You will hear back in a week.',
    [
      'You book the tests, tell the person closest to you, remind yourself your body was always mortal, and live the week fully.',
      ['You keep busy every waking hour so you do not have to think about it.', 'D2'],
      ['You search symptoms every night and settle on the worst one.', 'D2'],
      ['You put off the tests, since worrying will not change the result.', 'A1'],
    ],
    'Enchiridion 21; Seneca, Letter 24', true),
  q(4, 'desire', 'justice', 'Their good news',
    'A friend gets the thing you have wanted for years: the house, the book deal, the role.',
    [
      'You are glad for them. Their good fortune takes nothing from you, and you ask whether you want it for good reasons.',
      ['You congratulate them warmly and feel a private sting that passes.', 'D1'],
      ['You find yourself pointing out its downsides to other people.', 'D1'],
      ['You see less of them for a while.', 'D3'],
    ],
    'Enchiridion 25', true),
  q(5, 'desire', 'wisdom', 'Criticized in front of others',
    'In a meeting, a colleague says your work on a project was sloppy.',
    [
      'You ask yourself whether it is true. If it is, you fix it. If not, the mistake is theirs and you have lost nothing.',
      ['You stay calm in the room and rehearse replies in your head for a day.', 'D3'],
      ['You push back hard on the spot to protect your standing.', 'D3'],
      ['You act as if it did not touch you and never consider whether they had a point.', 'C'],
    ],
    'Enchiridion 33.9', true),
  q(6, 'desire', 'moderation', 'Cancelled plans',
    'The weekend trip you looked forward to all week is cancelled at the last minute.',
    [
      'You wanted it and it did not happen. You turn to what the weekend now holds.',
      ['You sulk for an hour, then adjust.', 'D2'],
      ['You stay irritable all weekend and the people around you feel it.', 'D2'],
      ['You resolve not to look forward to things, so you cannot be let down.', 'C'],
    ],
    'Enchiridion 8', true),
  q(7, 'desire', 'courage', 'A parent declining',
    'Someone you love is getting older and weaker, and it is not going to reverse.',
    [
      'You grieve honestly, spend time with them now, and remember they were given to you, not owned by you.',
      ['You visit less, because seeing it hurts.', 'D2'],
      ['You argue with doctors and family as if someone trying harder could stop it.', 'D2'],
      ['You tell yourself it is natural, so you should not feel anything.', 'C'],
    ],
    'Enchiridion 11; Seneca, Letter 63', false, true),
  q(8, 'desire', 'wisdom', 'A market drop',
    'Your savings fall by a fifth in a month.',
    [
      'You review your plan, change it if it was unwise, and notice your character did not fall with the market.',
      ['You check the balance several times a day for weeks.', 'D1'],
      ['You lose sleep and are short with your family.', 'D1'],
      ['You sell everything in a panic.', 'S1'],
    ],
    'Enchiridion 1; Seneca, Letter 18', false),
  q(9, 'desire', 'moderation', 'Friday night',
    'After a hard week you feel a strong pull toward a third drink, or two more hours of scrolling.',
    [
      'You notice the pull, ask what you actually want from it, and choose what you will approve of tomorrow.',
      ['You give in and feel bad about it.', 'D1'],
      ['You tell yourself you have earned it, as you do most Fridays.', 'S3'],
      ['You swear off all pleasure for a month.', 'C'],
    ],
    'Enchiridion 34', true),

  // ── Action ───────────────────────────────────────────────────────────────
  q(10, 'action', 'justice', 'Shared blame',
    'A project at work went wrong. Your boss blames a colleague, but part of the mistake was yours.',
    [
      'You tell your boss plainly which part was yours.',
      ['You tell your colleague privately that you share the blame, and say nothing to the boss.', 'A3'],
      ['You stay quiet and let it blow over.', 'A1'],
      ['You point to their part to protect your own standing.', 'D3'],
    ],
    'Discourses 2.10; Meditations 6.30', true),
  q(11, 'action', 'courage', 'A meeting that matters',
    'Your town is deciding something you think is unjust. You doubt one more voice will change the vote.',
    [
      'You prepare, go, and speak, knowing the vote is not yours to decide but your part is.',
      ['You sign the petition but skip the meeting.', 'A2'],
      ['It will not change anything, so you stay home.', 'A2'],
      ['Outcomes are not up to you, so you decide it does not concern you.', 'A1'],
    ],
    'Meditations 9.29; Seneca, On Tranquility of Mind 13', false),
  q(12, 'action', 'justice', 'The evening',
    'You planned to spend tonight on a personal project. Your child, or partner, clearly needs you.',
    [
      'Unless the project is truly urgent, you give them the evening and set another time for the work.',
      ['You give them the evening with half your mind on the project.', 'S4'],
      ['You work, and promise them tomorrow.', 'A3'],
      ['You tell them the project is really for the family in the long run, and work.', 'S3'],
    ],
    'Discourses 2.10; Enchiridion 30', false, true),
  q(13, 'action', 'courage', 'An unnoticed mistake',
    'You find an error in work you already handed in. Nobody would ever notice.',
    [
      'You fix it and tell the person it affects.',
      ['You fix it quietly so nobody knows it happened.', 'D3'],
      ['You leave it unless someone asks.', 'A3'],
      ['You decide it is too small to matter and would deflect if it came up.', 'S3'],
    ],
    'Meditations 10.16', true),
  q(14, 'action', 'courage', 'The thing you keep avoiding',
    'A hard conversation, a doctor\'s appointment, a form you dread. It has sat on your list for weeks.',
    [
      'You do it this morning, first.',
      ['You put it on the calendar for next week.', 'A2'],
      ['You wait until you feel ready.', 'S3'],
      ['You decide it was never that important.', 'A1'],
    ],
    'Meditations 5.1; Enchiridion 51', true),
  q(15, 'action', 'moderation', 'A rude stranger',
    'A customer service agent is curt and unhelpful while you try to fix a billing error.',
    [
      'You stay civil, ask clearly for what you need, and allow that they may be having a day you cannot see.',
      ['You stay polite and complain about them for the rest of the afternoon.', 'A4'],
      ['You give the rudeness back.', 'A4'],
      ['You say nothing, get nowhere, and seethe.', 'C'],
    ],
    'Meditations 2.1; Meditations 11.18', true),
  q(16, 'action', 'wisdom', 'Too many yeses',
    'You realize you have agreed to more than you can do well this month.',
    [
      'You look at what you owe most, keep that, and tell the others honestly and early.',
      ['You keep everything, because saying no feels worse, and do it all badly.', 'D3'],
      ['You quietly let some of it drop without telling anyone.', 'A3'],
      ['You quit all of it.', 'A1'],
    ],
    'Meditations 4.24', true),
  q(17, 'action', 'justice', 'A friend\'s choice',
    'Someone close to you is making a choice you think will hurt them.',
    [
      'You tell them once, honestly and kindly. Then you accept the choice is theirs and stay close.',
      ['You hint at it but never say it, for fear of their reaction.', 'D3'],
      ['You keep pressing until they change, as if their choice were yours to make.', 'D1'],
      ['You say nothing. It is their life.', 'A1'],
    ],
    'Meditations 8.59; Meditations 5.28', false),
  q(18, 'action', 'wisdom', 'A setback',
    'The project you worked on for a year is rejected, or launches to silence.',
    [
      'You read the feedback, fix what is yours to fix, and try again. The work was yours; the verdict never was.',
      ['You keep going but promise yourself you will quit if the next try fails.', 'A2'],
      ['You shelve it for months.', 'A2'],
      ['You blame the people who judged it.', 'S2'],
    ],
    'Meditations 5.20; Enchiridion 1', true),

  // ── Assent ───────────────────────────────────────────────────────────────
  q(19, 'assent', 'wisdom', 'No reply',
    'A friend has not answered your message in three days.',
    [
      'You notice the story you are telling, that they are upset with you, and set it aside as unproven. You check in lightly if it matters.',
      ['You feel a little hurt but wait it out.', 'S1'],
      ['You decide they are annoyed with you and go cool on them.', 'S2'],
      ['You send several messages asking what you did wrong.', 'D3'],
    ],
    'Enchiridion 45', true),
  q(20, 'assent', 'wisdom', 'A headline',
    'You read a headline that makes you furious.',
    [
      'Before reacting, you sort what is reported from what is spin, and ask whether any of it is yours to act on.',
      ['You are angry, but read the whole story before sharing it.', 'S1'],
      ['You share it with a sharp comment.', 'S1'],
      ['You keep scrolling related stories for an hour.', 'S4'],
    ],
    'Enchiridion 1.5; Discourses 3.12.15', false),
  q(21, 'assent', 'justice', 'Credit taken',
    'In a meeting, a colleague presents an idea you raised last week as their own.',
    [
      'You allow they may not remember where it came from. You mention your part calmly where it matters for the work, and the idea is no worse for it.',
      ['You let it go and resent them for a week.', 'D3'],
      ['You decide they are a credit thief and stop sharing ideas with them.', 'S2'],
      ['You call them out in front of the team.', 'A4'],
    ],
    'Enchiridion 42; Discourses 1.18', true),
  q(22, 'assent', 'courage', 'One bad presentation',
    'It went poorly, and you catch yourself thinking, "I am terrible at this."',
    [
      'You separate what happened, one talk went badly, from the verdict you added, and name one thing to change next time.',
      ['You feel bad for a day, then move on without looking at what went wrong.', 'S4'],
      ['You turn down the next chance to present.', 'S1'],
      ['You decide it went fine and the audience was the problem.', 'S3'],
    ],
    'Meditations 8.49', true),
  q(23, 'assent', 'wisdom', 'End of the day',
    'The day is over. What happens next?',
    [
      'You take a few minutes to review it: what went well, where you slipped, what you will do differently.',
      ['You look back only when something went badly.', 'S4'],
      ['You replay the worst moment over and over.', 'S1'],
      ['The day ends on your phone, with no look back at all.', 'S4'],
    ],
    'Seneca, On Anger 3.36', true),
  q(24, 'assent', 'moderation', 'A remark at home',
    'Someone close to you makes a comment you hear as criticism.',
    [
      'You ask what they meant before you answer.',
      ['You answer calmly but stay hurt all evening.', 'S1'],
      ['You take it as what they have always secretly thought of you.', 'S2'],
      ['You snap back.', 'A4'],
    ],
    'Enchiridion 43', true),
  q(25, 'assent', 'moderation', 'Something you want',
    'You want an expensive thing and notice you are building reasons for it.',
    [
      'You notice you decided first and are hunting for reasons after. You wait two days and see whether the want survives.',
      ['You buy it and feel a bit uneasy.', 'D1'],
      ['You read only the reviews that agree with you.', 'S3'],
      ['You buy it on the spot.', 'S4'],
    ],
    'Meditations 6.13', false),
  q(26, 'assent', 'wisdom', 'A smart opponent',
    'You hold a strong view on a contested question and meet a thoughtful person who disagrees.',
    [
      'You ask for their best reason and test your view against it, ready to change your mind.',
      ['You listen politely without really weighing what they say.', 'S3'],
      ['You conclude they must be uninformed or arguing in bad faith.', 'S2'],
      ['You steer away from the subject to avoid friction.', 'D3'],
    ],
    'Meditations 6.21', false),
  q(27, 'assent', 'courage', 'A change you did not choose',
    'A big, uncertain change is coming: a move, a restructuring at work, a diagnosis in the family.',
    [
      'You separate what you know from what you fear, plan for the realistic bad case, then come back to today.',
      ['You plan for every possible outcome late into the night.', 'S1'],
      ['You picture the worst version and treat it as what will happen.', 'S1'],
      ['You refuse to think about it at all.', 'S4'],
    ],
    'Seneca, Letter 13.4; Letter 91', true),
];

export const FREE_QUESTIONS = QUESTIONS.filter((x) => x.free);

export function questionByNumber(n: number): Question | undefined {
  return QUESTIONS.find((x) => x.n === n);
}
