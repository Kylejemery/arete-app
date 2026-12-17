// The Proctor's first words in a session.
//
// Until December 2026 the seminar panel opened empty ("The Proctor awaits")
// and waited for the student to bring a prepared response. Every real member
// who reached PHIL 701 session 1 left without sending a message. So the
// Proctor now opens with one short question a student can answer from their
// own life, in a sentence or two, before they have read anything closely.
//
// The opener is shown when a session's thread is empty and is saved to the
// thread with the student's first reply (web: dashboard/courses/[courseId];
// app: api/app/academy/.../proctor). The model sees it as its own first turn;
// the Railway route puts a stage direction in front of it, because the
// Messages API wants the first turn to be the user's.
//
// PHIL 701 only for now. Other courses keep the empty panel until they have
// openers of their own.

const OPENERS: Record<string, Record<number, string>> = {
  'phil-701': {
    1: 'Welcome. Before we get to Hadot, one question about you. What brought you to Stoicism: something you read, or something that happened to you? A few sentences is plenty.',
    2: 'Name one thing you would be devastated to lose: your health, a person, your work, your savings. The Stoics call it indifferent. Before we read why, what do you think they mean by that, and are they wrong?',
    3: 'Think of the last time you were angry, even for a moment. What was the very first thought you had, before the anger arrived? Write it as close to the actual words as you can.',
    4: 'Name three things you want right now, large or small. Which of them is fully up to you?',
    5: 'Pick one role you hold: parent, colleague, friend, citizen. What is one thing that role asks of you this week that you would rather not do?',
    6: 'When did you last agree with an impression too quickly? You believed something or judged someone, and then found you were wrong. What happened?',
    7: 'Which feeling visits you most often: anger, worry, envy, or something else? Name it, and tell me what it assumes is good or bad.',
    8: 'Think of something in your life you did not choose and would not have chosen. Could you come to love it, as the Stoics ask, or only put up with it?',
    9: 'Where are you a better person than you were a year ago? Be specific. What do you do now that you did not do then?',
    10: 'In one sentence, what is your life for? Do not polish it. Give me the honest first version.',
    11: 'Which of the seminar questions pulls at you most? Give me your opening statement, or just its first sentence, and we will build from there.',
    12: 'Give me one sentence about a Stoic doctrine that a careful reader could dispute. Make it specific enough to be wrong.',
    13: 'Which objection to Stoicism do you find hardest to answer? State it as strongly as its best defender would.',
    14: 'This is a conversation, not an ambush. Which doctrine from the course do you feel least sure of? We will start there.',
  },
};

/** The Proctor's opening question for a session, or null when it has none. */
export function proctorOpener(courseId: string, sessionNumber: number, agentId = 'socratic-proctor'): string | null {
  if (agentId !== 'socratic-proctor') return null;
  return OPENERS[courseId]?.[sessionNumber] ?? null;
}

/**
 * The thread as the student should see it: the saved thread, or, when the
 * session has none yet, the Proctor's opener alone. `unsaved` is the opener
 * message when it still has to be written to the thread with the first reply.
 *
 * With spaced review (lib/spaced-review.ts), a session opens on the review
 * question when one is due: `review` carries its words and the objective it
 * asks about, and the message is marked so the reply that follows and the
 * next assessment know what was asked. The Proctor's next reply then asks the
 * session's own opening question, or, in a course with no openers yet (PHIL
 * 702 and later), one opening question of its own. With no review due, a session with
 * no opener still opens empty.
 *
 * With practice follow up (lib/proctor-methods.ts), `practice` carries the
 * question about the last session's practice and the session it came from.
 * With no review due it is the opener, marked so the reply that follows
 * responds to the report. With a review due the review opens, and the reply
 * to the review answer asks about the practice instead of the session's
 * opener (the caller sees to that).
 */
export function withOpener<T extends { role: 'user' | 'assistant'; content: string; timestamp?: number }>(
  thread: T[],
  courseId: string,
  sessionNumber: number,
  agentId = 'socratic-proctor',
  now = Date.now(),
  review: { objective: string; text: string } | null = null,
  practice: { session: number; text: string } | null = null,
): { messages: T[]; unsaved: T | null } {
  if (thread.length > 0) return { messages: thread, unsaved: null };
  if (agentId !== 'socratic-proctor') return { messages: thread, unsaved: null };
  const text = proctorOpener(courseId, sessionNumber, agentId);
  if (!text && !review && !practice) return { messages: thread, unsaved: null };
  const opener = (review
    ? { role: 'assistant', content: review.text, timestamp: now, review: { objective: review.objective } }
    : practice
      ? { role: 'assistant', content: practice.text, timestamp: now, practice: { session: practice.session } }
      : { role: 'assistant', content: text, timestamp: now }) as unknown as T;
  return { messages: [opener], unsaved: opener };
}
