// Review questions for spaced review (lib/spaced-review.ts).
//
// One short question for each objective that can come back at the opening of
// a later dialogue. Each asks, in the second person, for what the objective
// in data/objectives.ts describes, so a student can answer it from memory in
// a few sentences. The Evaluator judges the answer against the objective's
// own description, not against these words.
//
// PHIL 701, sessions 2 to 10: the sessions with a quiz to pass. An objective
// with no question here is never reviewed (session 3's fourth objective is a
// marker for Year 2, and session 12's are about the student's own paper).

import { SESSION_OBJECTIVES } from '@/data/objectives';
import type { ReviewObjective } from '@/lib/spaced-review';

const REVIEW_PROMPTS: Record<string, Record<string, string>> = {
  'phil-701': {
    'phil701-s2-obj1': 'What are the three Stoic categories of value? Give one example of each.',
    'phil701-s2-obj2': 'What is a preferred indifferent, and why does health or wealth not count as a good for the Stoics?',
    'phil701-s2-obj3': 'Suppose keeping something you prefer, such as your wealth, would take an act against virtue. What does the claim that virtue is sufficient tell you to do, and why?',
    'phil701-s3-obj1': 'Name the steps that lead from an impression to an action, in order, and say at which step you become responsible.',
    'phil701-s3-obj2': 'Why is having an impression not up to you, while assenting to it is?',
    'phil701-s3-obj3': 'Epictetus says people are disturbed not by things but by their opinions about things. Take something that disturbed you lately and say what the opinion was.',
    'phil701-s4-obj1': 'What does the discipline of desire tell you to do with your desires and with your aversions?',
    'phil701-s4-obj2': 'What is the reserve clause (hupexhairesis)? Apply it to one thing you are aiming at now.',
    'phil701-s4-obj3': 'How does redirected desire differ from resignation? Why does the Stoic still pursue goals fully?',
    'phil701-s5-obj1': 'What is a kathēkon, and how does it differ from a katorthōma?',
    'phil701-s5-obj2': 'What is oikeiōsis, and what picture of our obligations to others does it give?',
    'phil701-s5-obj3': 'Pick one role you actually hold. What appropriate actions follow from it?',
    'phil701-s6-obj1': 'What is prosochē, and what are the three steps for testing an impression?',
    'phil701-s6-obj2': 'How does the Sage differ from the person making progress (the prokoptōn) when it comes to assent?',
    'phil701-s6-obj3': 'Take an impression you had today and put it through the test, one step at a time.',
    'phil701-s7-obj1': 'What is a passion (pathos) for the Stoics, and what are the four passions?',
    'phil701-s7-obj2': 'What separates a propatheia from a full passion?',
    'phil701-s7-obj3': 'Take an emotion you felt recently. What judgment was inside it, and does it have a eupatheia as its counterpart?',
    'phil701-s8-obj1': 'How are logos, fate and nature related for the Stoics, and what does the cylinder argument show about responsibility?',
    'phil701-s8-obj2': 'How does amor fati differ from merely accepting what happens?',
    'phil701-s8-obj3': 'Take a setback, your own or an invented one. How would a Stoic reason about it as providence, or as the forming of character?',
    'phil701-s9-obj1': 'For the Stoics virtue is all or nothing. How can there still be real progress?',
    'phil701-s9-obj2': 'Describe premeditatio malorum, the evening review and the view from above. What is each one for?',
    'phil701-s9-obj3': 'Which spiritual exercise would you choose for one specific weakness of yours, and why that one?',
    'phil701-s10-obj1': 'State the Stoic formula for the telos. In what three senses is "nature" meant in it?',
    'phil701-s10-obj2': 'Where do the Stoics and Aristotle part ways on whether virtue is enough for eudaimonia?',
    'phil701-s10-obj3': 'What does it mean to be engaged without being attached? Give an example from your own life.',
  },
};

/** The objectives of sessions before `beforeSession` that have a review question. */
export function reviewObjectives(courseId: string, beforeSession: number): ReviewObjective[] {
  const prompts = REVIEW_PROMPTS[courseId];
  const sessions = SESSION_OBJECTIVES[courseId];
  if (!prompts || !sessions) return [];
  const out: ReviewObjective[] = [];
  for (const [n, objectives] of Object.entries(sessions)) {
    const session = Number(n);
    if (!(session < beforeSession)) continue;
    for (const o of objectives) {
      const prompt = prompts[o.id];
      if (prompt) out.push({ id: o.id, session, prompt, description: o.description });
    }
  }
  return out;
}
