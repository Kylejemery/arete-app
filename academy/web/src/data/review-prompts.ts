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
//
// PHIL 704, sessions 1 to 9 (session 11 is the capstone). The letters and
// essays named are the ones the sessions teach; the quoted phrases are
// the objectives' own words.
//
// PHIL 706, sessions 1 to 5 (session 7 is the capstone seminar, so a
// question for session 6 would never be asked). The passages named are the
// ones the sessions teach (Gorgias; Discourses 1.18, 1.28 and 1.29; On
// Anger 1 to 3).
//
// PHIL 707, sessions 1 to 7 (session 9 is the capstone seminar, so a
// question for session 8 would never be asked). The passages named are the
// ones the sessions teach (Discourses 2.18, 2.22, 4.12; Letters 9 and 13).
//
// PHIL 801, sessions 1 to 12 (session 14 is the viva, so a question for
// session 13 would never be asked). The questions keep to the objectives' own
// loci and ask for loci in the answer, as the doctoral rubric does.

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
  'phil-704': {
    'phil704-s1-obj1': 'Seneca opens the letters with vindica te tibi, claim yourself for yourself. What are the three ways time leaks away, and which does he call the most shameful, and why?',
    'phil704-s1-obj2': "Describe Seneca's method of reading: what is settled reading, what is unum aliquid, and what is the daily gift for?",
    'phil704-s1-obj3': 'What did your three-column time audit show? If you did not run it, run it on yesterday: what was snatched, what was stolen, and what seeped away?',
    'phil704-s2-obj1': "What does 'the way is long if one follows precepts, but short and helpful, if one follows patterns' mean, and how does the correspondence itself put it to work?",
    'phil704-s2-obj2': 'What happened to Seneca at the midday games (Ep. 7), and what rule about company does he draw from it, on both sides?',
    'phil704-s2-obj3': "Whom did you choose as your guardian for Ep. 11's exercise, and where did imagining them watching change what you did?",
    'phil704-s3-obj1': "What does Seneca mean by the god within (Ep. 41), and why should we praise in a man only 'that which is his own'?",
    'phil704-s3-obj2': 'Reconstruct the argument of Ep. 47 about slaves. What boundary does the letter not cross?',
    'phil704-s3-obj3': 'Who are the people your day looks through? Describe one act of full recognition toward one of them, and what it tested in you.',
    'phil704-s4-obj1': 'Why does Seneca hold that the quality of a life matters and not its length, and what work does the open door of Ep. 70 do even when it is never used?',
    'phil704-s4-obj2': 'What does it mean that a life is complete if it is honourable, whatever its length? Why can added years not complete a life that never found its form?',
    'phil704-s4-obj3': "When you closed a day with Ep. 12's sentence, 'I have lived', did it make the day heavier or lighter? Why?",
    'phil704-s5-obj1': 'In Ep. 90, what separates sagacity, or cleverness, from wisdom? What does each one make?',
    'phil704-s5-obj2': 'Why is the happy life perfected reason (Ep. 92), and why does Seneca still seek health and comfort, though not as goods?',
    'phil704-s5-obj3': 'Take one ordinary day of yours. Which activities made comfort and which made character? Which convenience has become a dependency?',
    'phil704-s6-obj1': 'What is the thesis of On the Shortness of Life, and who are the occupati? What is wrong with how they live?',
    'phil704-s6-obj2': 'What does Seneca say about the past, the present and the future, and why is a life as long as the past it can bear to visit?',
    'phil704-s6-obj3': 'Run the chapter 10 audit honestly: about how much of your life so far was claimed by others, lost to drift, or spent performing? Describe one hour you deliberately banked.',
    'phil704-s7-obj1': "What is Serenus's complaint at the start of On Tranquility of Mind, and what is euthymia? What does it exclude, and what does it leave in place?",
    'phil704-s7-obj2': 'What is calibrated engagement in public life, and what is the middle measure of property that Seneca recommends?',
    'phil704-s7-obj3': 'State the three articles of your own constitution: what is enough, where you are useful, and your rhythm. How often did you catch yourself renegotiating them?',
    'phil704-s8-obj1': 'On Providence turns two common ideas upside down. What are its two claims about the good person and hardship?',
    'phil704-s8-obj2': 'What is the training doctrine of On Providence, and what does it not license? Name its guard-rails.',
    'phil704-s8-obj3': "Take a hardship in your life now and give the soldier's reading of it: what does it demand, what could it prove, and what is the trained response?",
    'phil704-s9-obj1': 'Reconstruct the doctrine of On the Happy Life. Where does happiness come from, and where does pleasure come in?',
    'phil704-s9-obj2': "What is the strongest form of Seneca's answer to the charge that he lives worse than he speaks, and what is the strongest evidence against him that it never answers?",
    'phil704-s9-obj3': 'What is your own verdict on Seneca? Keep the doctrine, his sincerity and his life apart.',
  },
  'phil-706': {
    'phil706-s1-obj1': 'State the Socratic thesis that no one does wrong willingly in your own words. Where, on this view, does every wrong act go wrong: in the willing or in the judging?',
    'phil706-s1-obj2': 'In the Gorgias, the tyrant does "only what they think best" but "nothing which they will." Rebuild the argument: what does everyone will, and why does the tyrant fail to get it?',
    'phil706-s1-obj3': 'Hamartia is an archery word, missing the mark. How does that picture of wrongdoing differ from the picture of a willful stepping across a known line?',
    'phil706-s1-obj4': 'Put the strongest objection to intellectualism as an objector would: "I knew it was wrong and did it anyway." What would one clear case of that show?',
    'phil706-s2-obj1': 'Why does Epictetus treat the wrongdoer like someone with impaired vision rather than as an enemy? What would you have to believe about the offender to stay angry with him?',
    'phil706-s2-obj2': 'Using phantasia and sunkatathesis, say where the offender goes wrong. What is the impression, and what does he add to it?',
    'phil706-s2-obj3': 'Take a theft or an insult from your own life, as in Discourses 1.18. What did the offender take to be good, and what mistaken judgment drove the act?',
    'phil706-s2-obj4': 'Epictetus says the man who stole his lamp is the one actually harmed. What did the thief lose, and why does it count as harm on Stoic terms?',
    'phil706-s3-obj1': 'What is the first movement in Seneca\'s account of anger, and why is it not yet anger? At what point does responsibility begin?',
    'phil706-s3-obj2': 'Anger is made of a judgment with two clauses. State both in your own words, and say why refusing either one is enough to stop anger.',
    'phil706-s3-obj3': 'A driver cuts you off and heat rises in your chest. Has anger occurred yet? What exactly would have to happen next for it to become anger?',
    'phil706-s3-obj4': 'Why does the two movements doctrine make anger voluntary, and why does that make it something to eliminate rather than merely moderate?',
    'phil706-s4-obj1': 'Someone defends anger as the right response to injustice. Rebuild Seneca\'s answer: why does justice need a judge whose judgment is undistorted?',
    'phil706-s4-obj2': 'Without anger, what moves the sage to act hard against wrongdoing? Answer the claim that we need anger for motivation.',
    'phil706-s4-obj3': 'Eliminating anger is not the same as shrugging at injustice. Give an example of firm corrective action taken without anger, and say what drives it.',
    'phil706-s4-obj4': 'How does the modern anger management frame differ from the Stoic claim that anger can be eliminated, and why does elimination follow from sessions 1 and 2?',
    'phil706-s5-obj1': 'State the full syllogism from intellectualism to the elimination of anger. Which premise does anger deny?',
    'phil706-s5-obj2': 'Someone plans a harm for months and "knew what they were doing." What are they still mistaken about, and what did all that planning add to the error?',
    'phil706-s5-obj3': 'Medea says she understands the evil she is about to do. On the Stoic reading, what false judgment about the good is she still acting on?',
    'phil706-s5-obj4': 'Does this doctrine excuse wrongdoers? Separate explaining from excusing, and correction from retribution, and say which kind of responsibility survives.',
  },
  'phil-707': {
    'phil707-s1-obj1': 'Describe the attention economy in the impression and assent vocabulary. Who designs the impressions, what do they present as good, and what are they built to get past?',
    'phil707-s1-obj2': 'Pick one interface element you met this week, such as a badge, an autoplay or an infinite scroll. What good does it present, stated in plain words, and is that good real?',
    'phil707-s1-obj3': 'Why is the Stoic answer to engineered impressions trained assent rather than simply staying away? Where does a planned fast from a device still fit?',
    'phil707-s2-obj1': 'Prosoche is a standing guard over assent, not concentration on a task. Using Discourses 4.12, explain why constant interruption makes that guard impossible.',
    'phil707-s2-obj2': 'The problem with short video is its cadence, not its quality. Why can examination not keep pace with what it delivers, and what does that train the mind to do?',
    'phil707-s2-obj3': 'What is in your attention protocol for notifications, phone placement and single tasking? Give the Stoic reason for one rule, and say whether it has held.',
    'phil707-s2-obj4': 'From your own logged phone use, give one case of using the phone as a tool and one of consuming impressions. What told them apart?',
    'phil707-s3-obj1': 'Where does a like actually exist, and is it up to you? What happens to the maker whose standard moves from "is this good?" to "will this perform?"',
    'phil707-s3-obj2': 'Take an online pile-on. What good do the people joining it take themselves to be pursuing, and what are they mistaken about?',
    'phil707-s3-obj3': 'Why does a feed of other people\'s posts mislead you about how others live? Give an example from your own life of posting the peak of a day.',
    'phil707-s3-obj4': 'State your social media rule of life: your posting intention, your limits on consumption, and what you do when someone provokes you.',
    'phil707-s4-obj1': 'Using Discourses 2.18, explain how each assent to an appetite makes the next impression stronger. What is the counter-arithmetic?',
    'phil707-s4-obj2': 'Analyze pornography on Stoic terms: what false impression it presents, what it trains desire toward, and where the harm actually lands.',
    'phil707-s4-obj3': 'How does the Stoic case for temperance differ from moralism? Make the argument from freedom and self-command, with no appeal to shame.',
    'phil707-s4-obj4': 'Which appetite pattern did you choose for your graduated askesis? Describe your delay, your substitution and your fast, and what your relapse log has shown.',
    'phil707-s5-obj1': 'Wealth is a preferred indifferent. How should a career be pursued on that view, and what may it never become? Use the archer if it helps.',
    'phil707-s5-obj2': 'What does hustle culture mistake for the good, and what is the fear that gives it away?',
    'phil707-s5-obj3': 'Read day trading through Seneca on Fortuna. What has the speculator handed over to fortune, and how would you test whether a position is too large?',
    'phil707-s5-obj4': 'What did your possessions and purchases audit show? Name one thing you own for use, one for signal and one for consolation, and the test that sorted them.',
    'phil707-s6-obj1': 'Seneca says we suffer more often in imagination than in reality (Letters 13). How do you tell information you can act on from fear rehearsal in a news feed?',
    'phil707-s6-obj2': 'Describe your news protocol: what you follow, when, from where, and what you do with a headline before you assent to it.',
    'phil707-s6-obj3': 'Take a political opponent\'s position. State the good they believe it secures and why you judge them mistaken, without a straw man and without anger.',
    'phil707-s6-obj4': 'Apply the dichotomy to worry about your health. What is not up to you, what is your care, and where does rumination about a prognosis go wrong?',
    'phil707-s7-obj1': 'Using Discourses 2.22, compare what browsing people on a dating app trains you toward with what friendship requires.',
    'phil707-s7-obj2': 'What impression does a parasocial attachment ask you to assent to? Why is it false even when the feeling is real?',
    'phil707-s7-obj3': 'What can an AI companion honestly offer on Stoic terms, and what can it never be? State the boundary in a sentence.',
    'phil707-s7-obj4': 'Using Letters 9, distinguish solitude as deprivation from solitude as self-sufficiency. Why do many thin connections not cure loneliness?',
  },
  'phil-801': {
    'phil801-s1-obj1': 'Pick three witnesses to Stoic logic, say Diogenes Laertius, Sextus and Alexander. For each, give the date, what the writer wanted, and what his report can and cannot establish.',
    'phil801-s1-obj2': 'Run the admission tests on the abridged Sorites at DL 7.82. Which tests lower confidence in it, and what is your verdict, with reasons?',
    'phil801-s1-obj3': 'What is the difference between a reduction thesis for syllogisms and a completeness claim? Use DL 7.78 and Sextus PH 2.156 to 157 to show which the sources support.',
    'phil801-s2-obj1': 'How does an assertible differ from a sentence and from propositional content? Give a case of an assertible whose truth value changes over time.',
    'phil801-s2-obj2': 'Give one definite, one middle and one indefinite assertible, and state the truth conditions that connect them (Sextus M 8.96 to 100).',
    'phil801-s2-obj3': 'What is a destroyed assertible, as in "this one is dead" (Alexander in An. Pr. 177 to 178), and why is it not simply false?',
    'phil801-s2-obj4': 'Construe DL 7.69 on double negation. What does it settle about the contradictory of "not p", and what does it leave open?',
    'phil801-s3-obj1': 'State the Philonian, Diodorean, Chrysippean and emphasis accounts of the conditional (PH 2.110 to 112), and give one conditional that the accounts classify differently.',
    'phil801-s3-obj2': 'State the conflict criterion for a true conditional (DL 7.73). How does it explain Chrysippus\'s advice to the diviners in Cicero De Fato 12 to 15?',
    'phil801-s3-obj3': 'Does one notion of consequence serve both the conditional and validity? Take a side and name what your side costs.',
    'phil801-s4-obj1': 'State Chrysippus\'s four modal definitions with both clauses of each, and say how they differ from Diodorus\'s (DL 7.75; Boethius in Int. 234 to 235).',
    'phil801-s4-obj2': 'Reconstruct the Master Argument from Epictetus 2.19. Which premiss did Diodorus, Cleanthes and Chrysippus each reject?',
    'phil801-s4-obj3': 'Over a discrete time line, which inclusions hold among the three accounts of possibility? How does your result compare with Bobzien\'s 1993 reconstruction and her supplement to the definition of the impossible?',
    'phil801-s5-obj1': 'State the Stoic criterion of validity (PH 2.137) and the four ways an argument fails (PH 2.146 to 150), with an example of each.',
    'phil801-s5-obj2': 'Why does a redundant premiss make an argument invalid rather than merely inelegant, and what follows for weakening?',
    'phil801-s5-obj3': 'Set out the dispute between Chrysippus and Antipater on one-premiss arguments, with loci. What evidence could decide between them?',
    'phil801-s5-obj4': 'Explain the Themata F1 finding: how do S011 and S016 conflict under the strict reading of parelkon, and what does the Greek allow?',
    'phil801-s6-obj1': 'State the five indemonstrables in the order of DL 7.80 to 81, and distinguish argument, mode, type and account.',
    'phil801-s6-obj2': 'Why these five? Explain the role of the connective in the choice, and why the many-disjunct fifth (PH 1.69) does not reduce to the others.',
    'phil801-s6-obj3': 'Make up an argument whose premisses have negated or compound parts. Which indemonstrable is it, if any, and how do you tell?',
    'phil801-s7-obj1': 'Translate and construe the first thema (Apuleius Int. 209) and the two versions of the third (Alexander in An. Pr. 278; Simplicius in Cael. 237). Where do the two versions differ?',
    'phil801-s7-obj2': 'What is the evidence for the second and fourth themata (Alexander 284; Galen PHP 2.3; Sextus M 8.231), and what are the synthetic and dialectical theorems?',
    'phil801-s7-obj3': 'Bobzien prefers Simplicius to Alexander on the third thema. State her case, then the strongest reply on Alexander\'s behalf.',
    'phil801-s8-obj1': 'State Bobzien\'s T1 to T4 and Frede\'s rival rules. Why can Frede\'s second thema not reduce an argument on its own?',
    'phil801-s8-obj2': 'Take a three or four premiss argument and reduce it to indemonstrables step by step, naming the thema at each step.',
    'phil801-s8-obj3': 'Give an argument that cannot be reduced. Would the Stoics count it a syllogism, valid in the specific sense, or invalid, and why?',
    'phil801-s9-obj1': 'In Bobzien\'s system, which structural properties hold (cut, permutation, antilogism) and which fail (reflexivity, monotonicity, premiss repetition)? Give the reason for each.',
    'phil801-s9-obj2': 'What parallels does the Stoic system have with relevance and connexive logics (McCall), and where do the parallels stop?',
    'phil801-s9-obj3': 'What could completeness mean for the Stoic system, and why does Post\'s theorem not settle the question?',
    'phil801-s10-obj1': 'State the Themata research question and its parameter space. Present one finding with its caveats, as unreviewed work in progress.',
    'phil801-s10-obj2': 'Derive S020 (Origen Cels. 7.15) by hand under the Mates candidate, marking where contraction is used. Why does the attested-only candidate fail?',
    'phil801-s10-obj3': 'Check the Sugihara countermodel to S016, and say in plain words what the Lean statement S020_needs_first_thema claims.',
    'phil801-s11-obj1': 'Distinguish syllogisms, subsyllogistic arguments and unmethodically concluding arguments, with loci (DL 7.78; Alexander 84, 345, 373; Galen Inst. Log. 17 to 19).',
    'phil801-s11-obj2': 'Regiment an Aristotelian syllogism in Stoic form. Why is the result valid but not a syllogism?',
    'phil801-s11-obj3': 'Regiment a sentence with two quantifiers in both scope readings using only Stoic devices. Which steps rest on the summary of Bobzien and Shogry?',
    'phil801-s12-obj1': 'State Williamson\'s three arguments that the Stoics held sharp cut-offs, and Bobzien\'s reply to each, with loci.',
    'phil801-s12-obj2': 'On the dialectical reading, what is Chrysippus doing when he falls silent in the Sorites (Cicero Acad. 2.93 to 94; Sextus M 7.416 to 421), and why is it not an admission of ignorance?',
    'phil801-s12-obj3': 'Sketch two of Bobzien\'s models of higher-order obscurity and show that each is compatible with truth-value gaps.',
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
