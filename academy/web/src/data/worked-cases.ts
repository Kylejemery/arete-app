// Worked cases with fading help, from the teaching proposal that gave the
// stuck student ladder and spaced review.
//
// Each lesson gets one method in a few named steps and three cases:
//   1. a worked case, with every step done;
//   2. a half done case, with the first steps done and the rest left to the
//      student, then a model completion to compare against once they have
//      written theirs;
//   3. the student's own case, with no help.
//
// PHIL 701 first, sessions 2 to 10 and the paper workshop (12). Session 1 is
// the course's opening conversation, and 11, 13 and 14 are seminars and the
// examination, which have no lesson of this kind. The other courses get
// theirs one course at a time, by hand.
//
// Written for this file. The cases avoid the session's exercises, quiz and
// the ladder's own examples, so none of them gives an answer away. No quoted
// translation: where a case reads a passage, it names it and says what it
// says, and the student quotes it from their own edition.
//
// No imports that run, so the tests load this file directly.

export interface WorkedCase {
  /** The method in one line, for the heading. */
  method: string;
  /** The steps, in order; every case below fills them in this order. */
  steps: string[];
  worked: { situation: string; steps: string[] };
  /** `given` fills the first steps; `answer` is a model for the rest. */
  faded: { situation: string; given: string[]; answer: string[] };
  /** The student's own case. */
  own: string;
}

export const WORKED_CASES: Record<string, Record<number, WorkedCase>> = {
  'phil-701': {
    2: {
      method: 'Sort what is at stake into good, bad or indifferent, and say how to choose well about it.',
      steps: [
        'Name what is at stake',
        'Apply the benefit test',
        'Classify it',
        'Say what choosing well looks like',
      ],
      worked: {
        situation: 'A runner badly wants to finish her first marathon in under four hours.',
        steps: [
          'A finishing time. It rests on her training, but also on the weather, the course and how her body holds up on the day.',
          'A fast time can sit alongside vanity, or alongside months of neglecting her family to train. It can be had and used badly, so it does not always benefit, and having it makes no one a better person.',
          'A preferred indifferent. Fitness and achievement are in accord with nature and worth aiming at, but they are not good.',
          'Train well and aim for the time in earnest. Hold that the race is a good one if she runs it honestly and with effort, whatever the clock says, and that missing the time is no harm to her.',
        ],
      },
      faded: {
        situation: 'A student is offered a place at a famous university, and a friend is not.',
        given: [
          'A place at a prestigious university: the teaching, the name on a degree, the people it leads to.',
          'The same place can be used to learn and to serve, or to look down on others and coast on the name. It can be used badly, so it fails the test.',
        ],
        answer: [
          'A preferred indifferent. Education and the chances it opens are worth selecting, but the place itself does not make the student better.',
          'Take the place if it is the wise choice, and use it well. Treat the friend the same as before: their worth has not changed, and neither has the student\'s.',
        ],
      },
      own: 'Choose something you would be upset to lose this week. Take it through the four steps.',
    },
    3: {
      method: 'Separate what appeared from what you added, and assent only to what is there.',
      steps: [
        'State the impression in words',
        'Mark what is added',
        'Assent to one thing, withhold from the rest',
        'Name the impulse and the action that follow',
      ],
      worked: {
        situation: 'A colleague walks past you in the corridor without saying hello.',
        steps: [
          'Sam walked past me and said nothing. And with it, at once: Sam is snubbing me.',
          'That it was a snub, that it was aimed at me, and that it does me harm. All that happened is that Sam passed in silence.',
          'Assent to "Sam passed without speaking." Withhold assent from "Sam is snubbing me, and that is an injury."',
          'No resentment to act on. Greet Sam later as usual, or ask whether all is well.',
        ],
      },
      faded: {
        situation: 'At ten at night your manager emails: "Can we talk first thing tomorrow?"',
        given: [
          'My manager wants to talk tomorrow. And with it: I am in trouble.',
          'That it is about trouble, and that trouble would be a disaster for me. The email says only that a talk is wanted.',
        ],
        answer: [
          'Assent to "my manager wants to talk tomorrow morning." Withhold assent from "I am in trouble, and that is terrible."',
          'An impulse to be ready, not to dread. Reply that you will be there, note what you are working on, and sleep.',
        ],
      },
      own: 'Take one impression from today that you assented to quickly. Write the four steps.',
    },
    4: {
      method: 'Split a desire into what is up to you and what is not, and aim it at the part that is.',
      steps: [
        'State the desire or fear as you hold it',
        'Split it',
        'Redirect it to what is up to you',
        'Add the reserve clause for the rest',
      ],
      worked: {
        situation: 'I own a small bakery and I want good reviews online.',
        steps: [
          'I want good reviews.',
          'Up to me: baking with care, serving people honestly, answering complaints fairly. Not up to me: what customers decide to write.',
          'I want to bake and serve well every day.',
          'And I will be glad of good reviews, if nothing prevents it. They are worth pursuing, but they are not what I want most.',
        ],
      },
      faded: {
        situation: 'I am afraid my teenage son will fail his exams.',
        given: [
          'An aversion: I fear his failing.',
          'Up to me: helping him plan, keeping a quiet place to study, how I speak to him about it, how I respond to the result. Not up to me: his effort on the day, the questions, the grade.',
        ],
        answer: [
          'What I should turn away from is my own part going wrong: being harsh, neglectful, or so anxious that I make things worse. What I want is to support him well.',
          'I hope he passes, if nothing prevents it. If he does not, I will help him with whatever comes next.',
        ],
      },
      own: 'Write down one thing you want, or fear, right now. Take it through the four steps.',
    },
    5: {
      method: 'Find the appropriate action from your roles, and do it without staking yourself on the outcome.',
      steps: [
        'Name your roles here',
        'Say what each role asks',
        'Weigh them where they pull apart',
        'State the appropriate action',
      ],
      worked: {
        situation: 'Your brother asks to borrow money again. He has not repaid the last loan.',
        steps: [
          'Brother. Partner and parent in your own household.',
          'As a brother: care for him, help him when he is in need, and be honest with him. As a householder: do not put your family\'s rent at risk.',
          'His failure to repay does not end your role as his brother, but it does not oblige you to pretend it did not happen. Your household comes before a loan you cannot afford to lose.',
          'Give him what you can afford to give, as a gift rather than a loan, and tell him plainly why. Whether he takes it well is not up to you.',
        ],
      },
      faded: {
        situation: 'You are on a jury. A fellow juror, who is a friend, wants to vote quickly so everyone can go home.',
        given: [
          'Juror. Friend.',
          'As a juror: weigh the evidence carefully and judge fairly. As a friend: kindness, and honesty.',
        ],
        answer: [
          'The juror\'s role is the weightier here: someone else\'s liberty or money turns on it, and nothing in friendship asks you to judge carelessly. Honesty serves both roles.',
          'Say kindly that you need to go through the evidence first, do so, and vote as it warrants. How your friend takes it is not up to you.',
        ],
      },
      own: 'Think of a moment this week when two of your roles pulled against each other. Take it through the four steps.',
    },
    6: {
      method: 'Test an impression with three questions before you act on it.',
      steps: [
        'Is it up to me?',
        'Is it really good or bad, or indifferent?',
        'Is the content accurate, with nothing added?',
        'How do I respond?',
      ],
      worked: {
        situation: 'Guests are due in an hour and you burn the main dish. The impression: "The evening is ruined, and they will think I am useless."',
        steps: [
          'The burnt dish and what the guests think are not up to me. What I do in the next hour is.',
          'A burnt dish is a dispreferred indifferent. Their opinion of my cooking is an indifferent too. Neither is bad for me.',
          'Accurate: the dish is burnt. Added: "ruined", "useless".',
          'Make something quick or order food, tell the guests with good humour, and give them my attention.',
        ],
      },
      faded: {
        situation: 'Your flight is cancelled at the gate. The impression: "This always happens to me, and the trip is wrecked."',
        given: [
          'The cancellation is not up to me. How I spend the next few hours is.',
          'A cancelled flight and a delayed trip are dispreferred indifferents, not evils.',
        ],
        answer: [
          'Accurate: this flight is cancelled. Added: "always", "wrecked", and "to me", as if the airline had chosen me.',
          'Join the queue for rebooking, let the people waiting for me know, and use the wait for something worth doing.',
        ],
      },
      own: 'Take one impression from the last day that unsettled you. Put the three questions to it, then say how you would respond.',
    },
    7: {
      method: 'Find the judgment inside an emotion and test it.',
      steps: [
        'Name the emotion',
        'Find the judgment inside it',
        'Test the judgment',
        'Say what should take its place',
      ],
      worked: {
        situation: 'A friend\'s novel is accepted by a publisher in the same week yours is turned down. You feel envy.',
        steps: [
          'Envy, a kind of distress: a tight, sour feeling when I think of the news.',
          'That their success is a good I lack, that my lacking it is bad, and that it is right to feel pained about it.',
          'Publication is a preferred indifferent. Their success takes nothing from me, and my worth does not turn on it. The judgment is false.',
          'Distress has no good counterpart among the Stoic good feelings, so nothing replaces the envy as such. What remains is wishing my friend well and keeping to my own honest work. The first sting at the news was a first movement, not yet a passion; the envy began when I agreed with it.',
        ],
      },
      faded: {
        situation: 'You are waiting for the result of a medical test, and you feel fear.',
        given: [
          'Fear: a tightness, and the mind running ahead to bad news.',
          'That a bad result would be a real evil coming toward me, and that it is right to shrink from it.',
        ],
        answer: [
          'Illness is a dispreferred indifferent, not an evil. The judgment is false, though a bad result would be worth avoiding and treating.',
          'Caution can take the place of fear: a reasoned watchfulness against what is truly bad, here responding to the result with despair or cowardice. The jolt when the phone rings is a first movement, not yet fear.',
        ],
      },
      own: 'Take one emotion you felt this week. Take it through the four steps.',
    },
    8: {
      method: 'Separate what happened to you from your own part in it, and look for the virtue it calls for.',
      steps: [
        'Separate the outer cause from your own part',
        'Say what was fated and what is yours',
        'Name the virtue this calls for',
        'Move from accepting it toward willing it',
      ],
      worked: {
        situation: 'A storm closes the only road, and you miss your sister\'s wedding.',
        steps: [
          'The outer cause is the storm. My own part is how I take it, as in the cylinder argument the push comes from outside but the rolling comes from the cylinder\'s own shape.',
          'Fated: the storm and the closed road. Mine: whether I rage, sulk, or respond.',
          'Justice and kindness toward my sister: call her, send words to be read at the dinner, arrange to visit soon. Self-command against self-pity.',
          'Not pretending it does not matter, but willing the order this is a part of, and making the day the occasion for that call rather than a grievance.',
        ],
      },
      faded: {
        situation: 'You are passed over for a job in favour of a candidate who knew the hiring manager.',
        given: [
          'The outer cause is the hiring decision and whoever made it. My own part is how I judge it and what I do next.',
          'Fated: the decision, now made. Mine: my assent, my response, my next application.',
        ],
        answer: [
          'Justice, in not slandering the other candidate. Courage, in applying again. If hiring by acquaintance is unfair there, saying so in the right place is also justice.',
          'Willing it as part of the whole does not forbid wanting the other result or naming an unfairness. It means taking this outcome as the ground I now act from, without resentment.',
        ],
      },
      own: 'Choose something that happened to you this month that you resisted. Take it through the four steps.',
    },
    9: {
      method: 'Look at a lapse honestly, as someone making progress rather than as the sage.',
      steps: [
        'Name the lapse in one act',
        'Say what the sage would have judged',
        'Look for the sign of progress',
        'Choose the exercise for next time',
      ],
      worked: {
        situation: 'After a long day you snapped at your child at bedtime.',
        steps: [
          'I raised my voice and said something unkind when he would not settle.',
          'That the delay was no evil, that my tiredness was an impression to examine and not a reason, and that patience was the whole task in that moment.',
          'I noticed within a minute and apologised; a month ago I would have sulked all evening. It was still a fault: being a little way under water is still being under water. But noticing sooner is progress.',
          'Morning preparation: tell myself before the day starts that bedtime will be hard and what I will do. And an evening review to look at this one honestly.',
        ],
      },
      faded: {
        situation: 'You resolved to stop checking your phone in conversations, and today you did it twice.',
        given: [
          'Twice today I looked at my phone while a friend was speaking to me.',
          'That nothing on the phone was worth more than the person in front of me, and that the urge to look was an impression I did not have to follow.',
        ],
        answer: [
          'The second time I caught myself and put it away. Last month I would not have noticed at all. Still a lapse, but a shorter one.',
          'Before the next conversation, a brief preparation: phone in my bag. And an evening review that names the moment the urge came.',
        ],
      },
      own: 'Choose one lapse from this week. Take it through the four steps, honestly but without contempt for yourself.',
    },
    10: {
      method: 'Weigh a choice by human nature and by universal nature.',
      steps: [
        'Name the choice',
        'What do reason and your social nature ask?',
        'What here is not yours to change, and how does it fit the whole?',
        'State the choice and why it is the virtuous one',
      ],
      worked: {
        situation: 'You discover that a well liked colleague has been padding their expense claims.',
        steps: [
          'Whether to report it, speak to the colleague, or say nothing.',
          'Reason asks for honesty and justice. Social nature asks for care: for the colleague, for the coworkers whose budget it comes out of, and for the workplace you share.',
          'How the colleague reacts, and what the company does, are not up to me. They are part of a whole that runs without my say.',
          'Speak to the colleague first and give them the chance to put it right; if they will not, report it. That joins justice and kindness, and it does not depend on how either step turns out.',
        ],
      },
      faded: {
        situation: 'You are offered a well paid job writing advertising for a payday lender.',
        given: [
          'Whether to take the job.',
          'Reason asks what the work is for. Social nature asks what it does to the people it reaches: here, it would use my skill to lead people in money trouble toward loans that make it worse.',
        ],
        answer: [
          'Whether someone else takes the job, and what borrowers choose, are not up to me. My own part in it is.',
          'Decline it. The money is a preferred indifferent, but the work itself would set my reason against the good of others, which is against my nature as a rational and social being.',
        ],
      },
      own: 'Think of a decision you are facing. Take it through the four steps.',
    },
    12: {
      method: 'Build a paper in four moves: thesis, evidence, objection, answer.',
      steps: [
        'A thesis a careful reader could dispute',
        'One passage, read in four moves',
        'The strongest objection, stated fairly',
        'Answer it, or concede',
      ],
      worked: {
        situation: 'A short paper on the reserve clause.',
        steps: [
          'Epictetus\'s reserve clause does not weaken a desire; it changes what is desired, so that someone who wants an outcome "with reservation" wants something other than the outcome.',
          'Enchiridion 2 (quote it from your own translation). What it claims: the beginner should set desire aside for now and use only impulse toward and away, lightly and with reservation. What it presupposes: that impulse and desire are different, so one can move toward a thing without desiring it. What follows for the thesis: the reserved impulse aims at acting well toward the outcome, not at the outcome.',
          'Plutarch\'s objection: if the outcomes chosen are not goods, choosing them well cannot be the end of life, since a choice takes its point from what is chosen. Stated fairly, a Stoic should accept it as the sharpest form of the worry.',
          'Partly answer, partly concede. The Stoic reply is that the outcomes have real value of a different kind, worth selecting though not good, and that selecting well is the good. That answers the charge of incoherence. But it concedes that in practice the line between selecting and wanting is thinner than the theory needs, so what survives is: the reserve clause changes the object of desire for someone trained, and is a goal for everyone else.',
        ],
      },
      faded: {
        situation: 'A short paper on freedom in Epictetus.',
        given: [
          'In Discourses 1.1 Epictetus grounds freedom in the right use of impressions, so the freedom he offers is a freedom of judgment, not of action.',
          'Discourses 1.1 (quote it from your own translation). What it claims: of all our faculties, only the one that deals with impressions is given to us as wholly our own. What it presupposes: that what is ours is what nothing outside can hinder. What follows: freedom, for Epictetus, lives in that faculty and nowhere else.',
        ],
        answer: [
          'The objection: a freedom that leaves a prisoner in chains and a slave at his master\'s orders is not freedom in any sense people care about. Calling it freedom changes the subject, much as Cicero said the Stoics invent new words for old things.',
          'Concede the word and keep the claim. Epictetus does mean something other than freedom of action, and the paper should say so. But he argues that freedom of action, unlike freedom of judgment, is never secure, so what survives is the thesis plus a claim worth defending: only the freedom he names cannot be taken away.',
        ],
      },
      own: 'Take the thesis you are drafting for your paper and write the four moves, one or two sentences each.',
    },
  },
};

/** The worked case for a session, or null when it has none. */
export function workedCase(courseId: string, sessionId: number): WorkedCase | null {
  return WORKED_CASES[courseId]?.[sessionId] ?? null;
}

/** The situations a session's lesson works in full, for the Proctor's context. */
export function workedCaseSituations(courseId: string, sessionId: number): string[] {
  const c = workedCase(courseId, sessionId);
  return c ? [c.worked.situation, c.faded.situation] : [];
}
