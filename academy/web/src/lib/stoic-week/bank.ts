// ─── "How Stoic is your week?": the scenario bank ────────────────────────────
// Scenes 28 to 63, from the "Scenario bank" section of the assessment doc.
// Twelve per discipline, four at each level: desire 28 to 39, action 40 to
// 51, assent 52 to 63. Same scoring as the classic 27 (3, 2, 1, 0 with a
// misjudgment tag below 3). They never appear on a first take; draw.ts mixes
// them in on retakes, harder ones as a discipline improves.
//
// A shipped scene is never renumbered or rescored, because saved results
// refer to scenes by number. To change one, retire it (leave it out of
// ACTIVE) and add a new number.
//
// Copy rule as in questions.ts: no dashes, and no answer uses the word
// "Stoic", "virtue" or "indifferent".

import { QUESTIONS, scene, type Question } from './questions';

const MORE: Question[] = [
  // ── Desire and aversion ──────────────────────────────────────────────────
  scene(28, 'desire', 'moderation', 1, 'Rain all day',
    'You planned a day outside for weeks. It pours from morning to night.',
    [
      'You let the plan go and find something good to do indoors.',
      ['You make the best of it, but keep checking the forecast and grumbling about the waste.', 'D2'],
      ['The day feels wasted, and you say so to anyone who will listen.', 'D2'],
      ['You take it as proof that nothing you plan ever works out.', 'S1'],
    ],
    'Enchiridion 8', false),
  scene(29, 'desire', 'wisdom', 1, 'Stolen bag',
    'Your bag is taken from a café table: wallet, keys, and a notebook you loved.',
    [
      'You cancel the cards, report it, and think of the things as given back rather than taken. The notebook hurts a little, and you let it.',
      ['You sort out the cards and spend the evening angry about the notebook.', 'D1'],
      ['You decide the city is full of thieves and stop trusting strangers.', 'S2'],
      ['You spend the next day searching the area and checking listings for your things.', 'D2'],
    ],
    'Enchiridion 11', false),
  scene(30, 'desire', 'moderation', 1, 'A quiet post',
    'You share something you worked hard on. A day later it has three reactions.',
    [
      'It was worth making. You note what you might do better and start the next piece.',
      ['You feel flat all afternoon and check again before bed.', 'D3'],
      ['You tell yourself people just did not understand it.', 'S3'],
      ['You decide to post only what you know will do well from now on, and delete the rest.', 'D3'],
    ],
    'Enchiridion 23', false),
  scene(31, 'desire', 'courage', 1, 'Stopped traffic',
    'You are running late for something that matters, and the road ahead has stopped.',
    [
      'You send a short message saying you will be late, then use the time instead of fighting it.',
      ['You send the message but grip the wheel and check the map every minute.', 'D2'],
      ['You blame the driver ahead out loud and arrive tense.', 'A4'],
      ['You weave between lanes to win back two minutes.', 'D2'],
    ],
    'Meditations 8.47', false),
  scene(32, 'desire', 'courage', 2, 'Laid off',
    'Your role is cut in a restructuring. You did good work, and it made no difference.',
    [
      'It is a real loss and you let yourself feel it. Then you ask what is still yours: your skill, your character, how you treat the people leaving with you. You start there.',
      ['You start looking at once, but feel your worth went with the job title.', 'D1'],
      ['You avoid telling friends for weeks out of embarrassment.', 'D3'],
      ['You tell yourself it means nothing to you and refuse to feel anything about it.', 'C'],
    ],
    'Enchiridion 1', false),
  scene(33, 'desire', 'justice', 2, 'A rival stumbles',
    'Someone who undermined you at work makes a public mistake and is criticized for it.',
    [
      'You do not join in. If there is a fair way to help, you help.',
      ['You stay quiet, but privately enjoy watching them get what they had coming.', 'D1'],
      ['You pass the story on to a colleague, with a little extra.', 'A4'],
      ['You make sure the right people know you saw this coming.', 'D3'],
    ],
    'Meditations 6.6', false),
  scene(34, 'desire', 'courage', 2, 'A friend your age',
    'Someone your own age, a friend from school, dies suddenly.',
    [
      'You grieve and go to the funeral. Afterwards you look at how you spend your days and change one thing you have been putting off.',
      ['You grieve, but keep circling how unfair it is.', 'D2'],
      ['You throw yourself into work so you do not have to think about it.', 'S4'],
      ['You start reading every ache as a sign and check your health constantly.', 'S1'],
    ],
    'Enchiridion 21', false),
  scene(35, 'desire', 'wisdom', 2, 'After you signed',
    'A month after buying a home, a better one comes up nearby for less.',
    [
      'You decided well with what you knew then, and get back to making this place home.',
      ['You know it is done, but the listing stays open on your phone for a week.', 'D2'],
      ['You decide you always make the wrong call with money, and resolve to ask others next time.', 'S1'],
      ['You look into selling at a loss to buy the other one.', 'D1'],
    ],
    'Enchiridion 8', false),
  scene(36, 'desire', 'courage', 3, 'Serious illness',
    'Someone you love is seriously ill. The doctors are honest that it could go either way.',
    [
      'You stay close, help with what can be done, and say what you would want said. You let yourself be afraid, and remember that this life was always on loan.',
      ['You give every spare hour to research and second opinions, sure something must change the outcome.', 'D2'],
      ['You remind yourself everyone is mortal and keep a calm distance so it will hurt less.', 'C'],
      ['You find reasons to visit less, because it is too painful.', 'A1'],
    ],
    'Enchiridion 3; Discourses 3.24', false),
  scene(37, 'desire', 'justice', 3, 'The wrong winner',
    'An award you were up for goes to work you honestly think is weaker. The judges know the winner well.',
    [
      'You raise the conflict once with the right person, making no case for your own work, then let the award go.',
      ['You let it go entirely. Prizes are not up to you, and so how they are judged is none of your business either.', 'C'],
      ['You tell colleagues you were robbed.', 'D1'],
      ['You start courting the judges for next year.', 'D3'],
    ],
    'Enchiridion 24', false),
  scene(38, 'desire', 'moderation', 3, 'The trip you saved for',
    'You saved for two years for a long trip. Now that you can go, part of you says spending it on yourself is indulgent.',
    [
      'You go and enjoy it, simply enough that you could do without it.',
      ['You go, but spend the trip feeling guilty about the money.', 'S1'],
      ['You cancel. Wanting nothing is the better way, and this is a chance to prove you can do without it.', 'C'],
      ['You keep adding upgrades until it costs twice what you planned.', 'D1'],
    ],
    'Enchiridion 15', false),
  scene(39, 'desire', 'justice', 3, 'Left out',
    'Your child is the only one in their class not invited to a party, and they are crushed.',
    [
      'You stay with them in it, help them see it does not decide who they are, and plan something good together.',
      ['You comfort them and quickly arrange a bigger outing so nobody sees them as left out.', 'D3'],
      ['You tell them that what others do is not up to them, so there is nothing to be upset about.', 'C'],
      ['You message the other parent to say what you think of them.', 'A4'],
    ],
    'Discourses 1.11', true),

  // ── Action ───────────────────────────────────────────────────────────────
  scene(40, 'action', 'justice', 1, 'A found wallet',
    'You find a wallet on the pavement with cash and an ID inside.',
    [
      'You get it back to the owner with everything in it, and do not wait for thanks.',
      ['You return it, and feel a little let down when the owner barely bothers to say thank you.', 'A2'],
      ['You leave it where it is. Someone else will deal with it.', 'A1'],
      ['You keep the cash and post the rest back.', 'A3'],
    ],
    'Meditations 5.6', false),
  scene(41, 'action', 'justice', 1, 'Next door',
    'An elderly neighbor asks if you could help carry groceries up most weeks. You are busy.',
    [
      'You help when you can and say plainly when you cannot.',
      ['You help every time, but keep a quiet tally of how much you have done for them.', 'A2'],
      ['You start timing your comings and goings to avoid them.', 'A1'],
      ['You tell them they should really get a delivery service.', 'A4'],
    ],
    'Discourses 2.10', false),
  scene(42, 'action', 'moderation', 1, 'Six in the morning',
    'You promised yourself you would train at six. The alarm goes and the bed is warm.',
    [
      'You get up. Keeping small promises to yourself is the point.',
      ['You get up, but train half heartedly with one eye on your phone.', 'S4'],
      ['You reset the alarm and tell yourself rest is the wiser choice today.', 'S3'],
      ['You skip it, and since the week is broken anyway, you drop the plan.', 'A1'],
    ],
    'Meditations 5.1', false),
  scene(43, 'action', 'justice', 1, 'Credit',
    'In a meeting, your boss praises you for an idea a colleague gave you.',
    [
      'You say right there that it was your colleague\'s idea.',
      ['You thank your boss, then tell your colleague privately that the credit was theirs.', 'A3'],
      ['You accept the praise and feel uneasy about it for days.', 'D3'],
      ['You accept it and present the next stage as yours too.', 'D1'],
    ],
    'Meditations 12.17', false),
  scene(44, 'action', 'courage', 2, 'The joke',
    'At a work dinner, a senior colleague makes a joke at a junior colleague\'s expense. People laugh.',
    [
      'You do not laugh. Later you check in with the junior colleague, and tell the senior one it landed badly.',
      ['You do not laugh, but you let it pass and say nothing afterwards. It is not really your place, and they are senior.', 'A1'],
      ['You call the senior colleague out sharply in front of the table.', 'A4'],
      ['You laugh along so as not to be awkward.', 'D3'],
    ],
    'Enchiridion 33', false),
  scene(45, 'action', 'justice', 2, 'Selling the car',
    'You are selling your car. It has a fault that only shows in cold weather, and it is summer.',
    [
      'You tell buyers about it and price the car to match.',
      ['You mention it only if someone asks you directly.', 'S3'],
      ['You say nothing. Checking the car is the buyer\'s job.', 'A3'],
      ['You book test drives for the warmest part of the day so it cannot show.', 'D1'],
    ],
    'Cicero, On Duties 3.57', false),
  scene(46, 'action', 'moderation', 2, 'Too tired',
    'You get home drained. Your partner or housemate wants to talk through something hard that happened to them today.',
    [
      'You say you are tired, then sit down and really listen anyway, or agree a time later this evening and keep it.',
      ['You listen, but make sure they know how tired you are.', 'S3'],
      ['You nod along while scrolling your phone.', 'A1'],
      ['You say you cannot deal with anyone else\'s problems tonight.', 'A4'],
    ],
    'Discourses 2.10', true),
  scene(47, 'action', 'courage', 2, 'On the sideline',
    'You volunteer to coach a children\'s team. A parent tells you, in front of others, that you are doing it badly.',
    [
      'You thank them, ask what they would change, take what is fair, and keep coaching as you think right.',
      ['You change the lineup that week so the parent is happy and the complaints stop.', 'D3'],
      ['You quit at the end of the season.', 'A1'],
      ['You argue with them there on the sideline.', 'A4'],
    ],
    'Enchiridion 42', false),
  scene(48, 'action', 'wisdom', 3, 'Two duties',
    'Your father is in hospital two hours away, stable but frightened. It is also the most important week of the year at work, and your team depends on you.',
    [
      'You weigh both roles honestly: call him every day, tell your team what is going on, go at the weekend, and go at once if anything changes.',
      ['You go straight away and leave the team to sort it out. Family comes first, always.', 'A3'],
      ['You decide feelings should not decide this, stay at work, and call once at the end of the week.', 'C'],
      ['You do whichever one people will judge you less for.', 'D3'],
    ],
    'Discourses 2.10; Enchiridion 30', true),
  scene(49, 'action', 'wisdom', 3, 'A rule broken kindly',
    'You manage a small team. Someone broke a clear rule, and you know they did it to cover for a colleague going through a hard time.',
    [
      'You talk with them, name the rule and why it matters, and choose a response that fits the whole situation.',
      ['You apply the full penalty. Rules are rules, and fairness means treating everyone exactly the same, whatever their reasons were.', 'A4'],
      ['You quietly let it go and hope it does not come up.', 'A1'],
      ['You decide they were using the colleague as an excuse.', 'S2'],
    ],
    'Seneca, On Clemency 2.7', false),
  scene(50, 'action', 'courage', 3, 'The corner being cut',
    'Your company is cutting a safety corner to hit a deadline. Raising it could cost you your job.',
    [
      'You raise it clearly, in writing, with the people who can stop it, and accept what follows.',
      ['You raise it once and drop it when told it is being handled, without checking.', 'S1'],
      ['You start looking for another job and say nothing, so that when it goes wrong it is not your problem.', 'A1'],
      ['You help hit the deadline and tell yourself it is not your call.', 'S3'],
    ],
    'Discourses 1.2', false),
  scene(51, 'action', 'moderation', 3, 'Another loan',
    'A friend who never repaid the last loan asks to borrow money again. They are clearly struggling.',
    [
      'You help in a way you can afford and that will actually help, perhaps a smaller gift instead of a loan, and say honestly why you will not lend again.',
      ['You lend it again, but make clear you expect it back this time and keep track.', 'A2'],
      ['You refuse and tell them what you think of how they handle money.', 'A4'],
      ['You lend it again because saying no feels too awkward, and resent them for it.', 'D3'],
    ],
    'Seneca, On Benefits 4.26', false),

  // ── Assent ───────────────────────────────────────────────────────────────
  scene(52, 'assent', 'wisdom', 1, 'No hello',
    'Your manager walks past you in the corridor without a word.',
    [
      'You notice a story starting and leave it as a guess. They may just be busy.',
      ['You assume something is off and decide to keep your head down and stay out of their way today.', 'S1'],
      ['You decide they have been cold to you for weeks.', 'S2'],
      ['You spend the day trying to win back their approval.', 'D3'],
    ],
    'Enchiridion 5', false),
  scene(53, 'assent', 'justice', 1, 'Said behind your back',
    'A friend tells you someone has been saying unkind things about you.',
    [
      'You do not argue the charges. What is true you take on board, and the rest you let pass.',
      ['You believe the report at once and feel hurt for days.', 'S1'],
      ['You confront the person and demand an apology.', 'A4'],
      ['You decide they have always been against you, and make sure your friends know what they are really like.', 'S2'],
    ],
    'Enchiridion 33', false),
  scene(54, 'assent', 'moderation', 1, 'Midnight sale',
    'It is late, and a sale ends at midnight on something you have wanted for a while.',
    [
      'You tell the urge to wait until morning.',
      ['You buy it, promising yourself you will return it if you change your mind.', 'S3'],
      ['You keep the page open, adding and removing it until it is past midnight.', 'S4'],
      ['You buy it, plus something extra to get free shipping.', 'S1'],
    ],
    'Discourses 2.18', false),
  scene(55, 'assent', 'courage', 1, 'A grey day',
    'You wake in a flat mood. By lunch everything looks grey: your work, your plans, your friends.',
    [
      'You notice the mood is coloring everything, and do the next useful thing anyway.',
      ['You get through the day on autopilot.', 'S4'],
      ['You decide your life is going nowhere and start rethinking your job, your plans and your friendships.', 'S1'],
      ['You cancel your plans and tell a friend you need space from everyone.', 'A1'],
    ],
    'Meditations 4.7', false),
  scene(56, 'assent', 'wisdom', 2, 'The expert',
    'A well known expert says something about a subject you know well from experience, and it does not match what you have seen.',
    [
      'You look at what each view rests on and agree only with what holds up.',
      ['You assume they must be right, since they know more than you do, and doubt your own experience.', 'S1'],
      ['You dismiss them. You have seen it with your own eyes.', 'S3'],
      ['You decide they are paid to say it.', 'S2'],
    ],
    'Discourses 1.28', false),
  scene(57, 'assent', 'courage', 2, 'Halfway through',
    'Halfway through an argument, you realize the other person is right and you are wrong.',
    [
      'You say so, there and then.',
      ['You change the subject, and later adopt their view as if it were yours.', 'S3'],
      ['You keep arguing, because backing down now would be embarrassing.', 'D3'],
      ['You get sharper the more you feel yourself losing.', 'A4'],
    ],
    'Meditations 8.16', false),
  scene(58, 'assent', 'wisdom', 2, 'We need to talk',
    'A message from someone close to you: "Call me when you can. We need to talk."',
    [
      'You notice your mind writing the worst version and set it aside. You call when you can and find out.',
      ['You call at once, already braced for bad news.', 'S1'],
      ['You spend an hour going over what you might have done wrong.', 'S1'],
      ['You decide they are about to end things and reply coldly.', 'S2'],
    ],
    'Enchiridion 18', false),
  scene(59, 'assent', 'justice', 2, 'When a friend does it',
    'A close friend does something you would be quick to condemn in a stranger.',
    [
      'You judge the act as you would for anyone, and talk to them about it as a friend.',
      ['You find reasons why it is different when they do it. You know them, and you know they meant well.', 'S3'],
      ['You say nothing and keep a little more distance from now on.', 'A1'],
      ['You end the friendship without asking for their side.', 'A4'],
    ],
    'Meditations 7.26', false),
  scene(60, 'assent', 'wisdom', 3, 'A view you are sure of',
    'On a moral question you feel sure about, people you respect have thought hard and come out the other way.',
    [
      'You test your view against their strongest case and hold it only as firmly as the reasons allow.',
      ['You decide that if thoughtful people can disagree this much, every view is as good as another, and stop holding one.', 'S4'],
      ['You keep your view and decide they have not thought it through as well as you.', 'S3'],
      ['You decide they must have a motive for believing it.', 'S2'],
    ],
    'Discourses 2.11', false),
  scene(61, 'assent', 'justice', 3, 'Justified anger',
    'Someone close to you genuinely wronged you. Your friends agree you have every right to be furious.',
    [
      'You name the wrong and ask for what would put it right, without letting anger make the decisions.',
      ['You let the anger run for a while. You are clearly in the right, and everyone agrees, so it can do no harm.', 'S1'],
      ['You decide that being wronged changes nothing, and say nothing at all.', 'C'],
      ['You tell them exactly what you think of them, as hard as you can.', 'A4'],
    ],
    'Seneca, On Anger 1.12', false),
  scene(62, 'assent', 'moderation', 3, 'A glowing review',
    'Your yearly review is excellent. You know part of it was good timing and a project that happened to land well.',
    [
      'You take it gladly, and keep the luck out of the story you tell yourself.',
      ['You wave the praise away. Most of it was luck and timing, so it would be vain to take it seriously.', 'C'],
      ['You take all of it as your own and expect the same next year.', 'S3'],
      ['You mention it to everyone who will listen.', 'D3'],
    ],
    'Enchiridion 6', false),
  scene(63, 'assent', 'courage', 3, 'Feeling it too much',
    'A friend has had a terrible loss. You feel it so strongly you cannot sleep, and you start to dread seeing them.',
    [
      'You go to them, sit with them, even cry with them, and keep enough steadiness to be of use.',
      ['You go, but your own distress fills the room and they end up comforting you.', 'S1'],
      ['You send a kind message and stay away until it is easier.', 'A1'],
      ['You tell yourself their grief is their own business and keep your distance to stay calm.', 'C'],
    ],
    'Enchiridion 16', false),
];

/** Retired scene numbers stay out of every draw but still score old results. */
const RETIRED = new Set<number>();

/** Every scene ever shipped, classic and bank, for scoring saved results. */
export const ALL_SCENES: Question[] = [...QUESTIONS, ...MORE];

/** The scenes a draw may use. */
export const ACTIVE: Question[] = ALL_SCENES.filter((x) => !RETIRED.has(x.n));

export function sceneByNumber(n: number): Question | undefined {
  return ALL_SCENES.find((x) => x.n === n);
}
