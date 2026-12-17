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
//
// PHIL 702, sessions 1 to 9. Session 10 has none: the only session after it
// is the Qualifying Conversation, a capstone, where review does not run. The
// passages named (II.1, II.14, IV.3, V.20, VI.24, VIII.36, XI.18) are the ones
// the sessions themselves teach, checked against Long's translation in the
// corpus.
//
// PHIL 703, sessions 1 to 9, for the same reason (session 11 is the
// capstone). Session 3's fourth objective is left out, as in PHIL 701: it is
// a marker for PHIL 706 in Year 2. The passages named are the ones the
// sessions teach (Discourses I.1, I.11, I.16, I.17, I.18, II.1, II.5, II.8,
// II.10, II.16 to 18, III.2, III.5, III.22 to 24, IV.1; Enchiridion 5).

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
  'phil-702': {
    'phil702-s1-obj1': 'Why does Hadot read the Meditations as a practice log and not a treatise? Point to what in the way Marcus writes shows it.',
    'phil702-s1-obj2': 'What is a spiritual exercise, and which one is Marcus performing when he opens Book II by saying he will meet meddling and ungrateful people today?',
    'phil702-s1-obj3': 'Write a short morning premeditation, in the manner of Meditations II.1, for a real day coming up this week.',
    'phil702-s2-obj1': 'Name the three disciplines, with their Greek terms, and say what each one governs.',
    'phil702-s2-obj2': 'Meditations IV.3 begins, "Men seek retreats for themselves." Which discipline does that passage belong to, and why?',
    'phil702-s2-obj3': 'Think of something that disturbed you recently. Which of the three disciplines slipped?',
    'phil702-s3-obj1': 'What is the radical claim of the discipline of desire, and why is it not the same as wanting things moderately?',
    'phil702-s3-obj2': 'Explain the substitution method for retraining a desire.',
    'phil702-s3-obj3': 'Take one external thing you want right now. What would you put in its place by substitution?',
    'phil702-s4-obj1': "In the image of the archer, what is the archer's job, what is indifferent, and where does the reserve clause come in?",
    'phil702-s4-obj2': 'Marcus holds that nobody does wrong willingly. How should that change the way you respond to someone who wrongs you, and why is it not an excuse for them?',
    'phil702-s4-obj3': "Name a real duty of yours that depends partly on other people. What would doing it without requiring their cooperation look like?",
    'phil702-s5-obj1': 'What are the hēgemonikon and hupolēpsis, and what exactly does Marcus mean when he says "life is opinion"?',
    'phil702-s5-obj2': 'What is the guard at the gate, and what happens in the pause between an impression and your assent?',
    'phil702-s5-obj3': 'Describe one impression you caught at the gate recently. What did it claim, and what did you do with it?',
    'phil702-s6-obj1': 'Describe the two forms of the view from above, the spatial and the temporal.',
    'phil702-s6-obj2': 'Why is the view from above clarifying rather than nihilistic? Marcus on Alexander and his mule driver (VI.24) is a good place to start.',
    'phil702-s6-obj3': 'Run the zoom on something you are anxious about now. At which frame did it shrink, and what does that tell you?',
    'phil702-s7-obj1': 'What is the Stoic contemplation of death not, and what is it for?',
    'phil702-s7-obj2': 'Meditations II.14 says no one loses any life but the one they are now living. What does that teach, and what follows for how to live?',
    'phil702-s7-obj3': 'Pick a real decision in front of you. How does holding your death in view change it?',
    'phil702-s8-obj1': 'What is the principle of Meditations V.20, and how does the reserve clause let the obstacle become the way?',
    'phil702-s8-obj2': 'How does amor fati go beyond merely accepting what happens?',
    'phil702-s8-obj3': 'Take an obstacle in your life now. Which virtues does it give you the material to practise?',
    'phil702-s9-obj1': 'Why does Marcus treat anger as a failure of the discipline of desire, and what is the Socratic diagnosis of the wrongdoer behind it?',
    'phil702-s9-obj2': 'What is Book XI.18, and what does it correct when you use it in the moment?',
    'phil702-s9-obj3': 'Think of a recent time you were angry. Run the diagnostic: which desire was frustrated?',
    'phil702-s9-obj4': 'Name two of the arguments against anger in Meditations XI.18. Which of them depend on the claim that wrongdoers err unwillingly?',
  },
  'phil-703': {
    'phil703-s1-obj1': 'Discourses I.1 opens with one distinction. What is it, and what is the one thing given to us as fully our own?',
    'phil703-s1-obj2': 'Why is prohairesis, the faculty of choice, by nature unenslavable? Why can even Zeus not compel your assent?',
    'phil703-s1-obj3': 'Run the two-column audit on what is worrying you this week. Which item was hardest to place, and in which column did it belong?',
    'phil703-s2-obj1': 'What is the true measure of progress (prokopē) for Epictetus, and why is mastering the texts of Chrysippus not it?',
    'phil703-s2-obj2': 'Walk through how Epictetus questions the father who fled from his sick daughter (I.11). What does the exchange show about judgment?',
    'phil703-s2-obj3': 'Think of the last few times you blamed someone or something. Where do they fall on the scale of Enchiridion 5, and what does that say about where you stand?',
    'phil703-s3-obj1': 'Why does Epictetus hold that logic is necessary (I.17)? What can reason do that no other faculty can?',
    'phil703-s3-obj2': 'Why does the wrongdoer deserve pity rather than anger (I.18), and why does that pity not mean leaving him alone?',
    'phil703-s3-obj3': "Take one strong impression you had recently and put it through the assayer's test. What does it claim, is the good or harm it names within your prohairesis, and what is your verdict?",
    'phil703-s4-obj1': 'Where does confidence belong and where does caution belong (II.1)? How do most people get the two the wrong way round?',
    'phil703-s4-obj2': "Explain the image of the ball players (II.5). What is the ball, what is the play, and what does 'they can kill me, but they cannot harm me' mean?",
    'phil703-s4-obj3': 'Take a high-stakes situation of your own and split it into the ball and the play. What would you judge yourself on afterwards?',
    'phil703-s5-obj1': 'What does Epictetus mean in II.8 when he says your reason is a fragment of God, and what follows for how you regard people of any rank?',
    'phil703-s5-obj2': 'How does II.10 have you find your duties? When two of your roles pull against each other, which ranks first, and why?',
    'phil703-s5-obj3': 'Name three roles you hold. For one of them, what duty does it give you that you are not doing now?',
    'phil703-s6-obj1': 'State the law of habit from II.18. What is the gap between the classroom and life that II.16 describes?',
    'phil703-s6-obj2': 'According to II.17, people never disagree about their preconceptions. Where do their disputes actually begin? Give an example.',
    'phil703-s6-obj3': 'Describe a habit you have tried to starve as II.18 prescribes. What was it, how many days did you count, and what kept or broke the count?',
    'phil703-s7-obj1': 'Name the three fields of training in III.2, in order, and say why the discipline of desire has to come first.',
    'phil703-s7-obj2': 'In I.16 Epictetus says that a nightingale does the work of a nightingale. What can the rational creature do that nothing else in nature can, and what is its work?',
    'phil703-s7-obj3': 'Dedicate one real day as III.5 asks: which external would you hand back, and what is your post? If you have tried it, did you keep the post?',
    'phil703-s8-obj1': 'What does the Cynic of III.22 prove about the good and externals, and why is he a limit case rather than a model most students should copy?',
    'phil703-s8-obj2': 'What separates a teaching that is a show from one that is surgery (III.23)? Apply the exit test to something you have read, watched or heard lately.',
    'phil703-s8-obj3': "Apply 'given back, not lost' (III.24) to someone or something you love. What did calling it a loan do to how present you were with it?",
    'phil703-s9-obj1': 'What is the law of mastery in IV.1, and how does the census of supposedly free people show it?',
    'phil703-s9-obj2': 'Why does the open door matter in IV.1 even though it is rarely used? What does its existence do to every threat?',
    'phil703-s9-obj3': 'Name one of your own masters: something you cannot bear to lose, and who controls it. Which key have you revoked, or are you revoking, and how?',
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
