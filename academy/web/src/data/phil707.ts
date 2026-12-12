// PHIL 707 — The Prokopton in the Digital Age
// Full content build — Sessions 1–9.
//
// Year 2 applied capstone course: ancient doctrine against engineered
// impressions. Course thesis: modern technologies and markets are
// industrial-scale phantasia machines — systems engineered to present false
// impressions of the good faster and more persistently than an untrained
// prohairesis can examine them. The Stoic response is not retreat but
// trained assent: the same doctrine, harder conditions.
// Mirrors the PHIL 702 architecture; session 9 is the capstone dialogue.
// Sessions align with phil707_reading.ts. Prerequisites: PHIL 705
// (impressions/assent machinery); PHIL 706 recommended for Sessions 3 and 6.
// The capstone requires a completed, logged fasting protocol (s8) — the
// first course where completion requires lived time, not just dialogue.

import type { Phil702Session } from '@/data/phil702';
import { applyDeepened } from '@/data/deepened';
import { PHIL707_DEEPENED } from '@/data/phil707_deepened';

// Structurally identical to Phil702Session — one shape, one renderer.
export type Phil707Session = Phil702Session;

// The sessions as written by hand. PHIL_707_SESSIONS below lays the rewritten
// prose from phil707_deepened.ts over them, session by session.
export const PHIL_707_SESSIONS_SOURCE: Phil707Session[] = [
  // ── SESSION 1 ──────────────────────────────────────────────────────────────
  {
    id: 1,
    title: 'The Engineered Impression — The Attention Economy on Stoic Terms',
    briefing:
      "Every course in this Academy has trained one skill from different angles: the examination of impressions before assent. This course names the modern condition precisely: you now live inside an economy whose product is your assent, harvested by impressions that are professionally designed, A/B-tested against millions of nervous systems, and delivered at a cadence calibrated to arrive faster than examination. Epictetus faced the orator, the flatterer, and the mob — artisanal producers of false impressions. You face an industry. The doctrine does not change; the conditions do, and the conditions are the hardest any prokoptōn has trained under. This session builds the framework the whole course runs on: the attention economy described accurately in the vocabulary you earned in PHIL 705 — phantasia, sunkatathesis, prosoche — and the Stoic response stated exactly: not retreat, which concedes the world; not abstinence alone, which trains nothing; but trained assent under fire, with askēsis as the training method. By the end you will be able to pick up your phone and describe, interface element by interface element, what each one is saying to you — because every design choice on that screen is a sentence, and every sentence is an impression of the good, and most of them are false.",
    parts: [
      {
        title: 'Habit Strengthens Impressions — Discourses 2.18 as the Business Model',
        content: [
          "Begin with the mechanism Epictetus identified eighteen centuries before anyone monetized it. 'Every habit and faculty is maintained and increased by the corresponding actions: the habit of walking by walking, the habit of running by running... If you would not be of an angry temper, do not feed the habit; throw nothing on it that will increase it.' And the crucial addition: each act of assent does not merely repeat — it lowers the threshold for the next. 'When you have been angry, know that not only has this evil befallen you, but that you have also increased the habit, and have as it were thrown fuel upon the fire.' Desire works identically: every gratified impulse strengthens the impression that the object was worth pursuing, so the impression returns stronger, more frequent, more self-evident. Epictetus's remedy assumed the impressions arrive at nature's pace — the figure passing in the street, the dish at the banquet. What he could not foresee: an industry discovering that this compounding loop is worth trillions, and building machines to run it deliberately.",
          "Here is the attention economy described without a single new concept. A platform's revenue is a function of your engagement; your engagement is a function of impressions presented and assents given; therefore the platform's engineering problem is the manufacture of impressions that reliably extract assent. The solutions are exactly what a Stoic analysis predicts: make the impression arrive when the guard is down (the notification at idle moments); make it promise a good that is cheap to depict and slow to disconfirm (connection, significance, novelty); make the interval between impression and gratification as short as possible, so examination has no room to occur (one tap, autoplay, infinite scroll); and iterate against measured behavior, so that every failure to capture assent becomes data for a better impression tomorrow. The A/B test is the industrialization of the flatterer's craft: ten thousand variants of the same false promise, survival of the most assented-to. You are not up against a tempter. You are up against a distributed optimization process whose fitness function is your unexamined yes.",
          "Now the framework sentence you will use all course: an engineered impression is a phantasia designed by a party whose interests are served by your assent, presenting some object as good (or some omission as bad) in ways optimized to bypass examination. Three clauses, three diagnostics. Designed by an interested party — so the first question of the course is always cui bono: who profits if I assent? Presenting a good — so the second question is Epictetus's own: what exactly is the good being promised here, stated in words? (Stated in words, the badge's promise — 'someone values you; confirm it now' — is already half-refuted; engineered impressions work best unverbalized.) Optimized to bypass examination — so the third question is about time: how much space exists between this impression and the action it invites, and who chose that interval? Enchiridion 1 gave you the sorting rule — impressions are not up to you; assent is. Enchiridion 45 gave you the discipline of minimal description — 'he bathes quickly' not 'he bathes badly'; the fact, not the editorial. This course adds only the addressee: the modern impression is a sentence spoken to you by someone who was paid to compose it.",
        ],
      },
      {
        title: 'Reading the Interface — Three Elements Under the Lens',
        content: [
          "Practice the analysis on the three canonical elements. Infinite scroll: the interface choice that removed the page bottom. What the page bottom was, on Stoic terms: a natural assent checkpoint — a moment when the activity ended and continuing required a decision. Its removal is the deletion of a decision point. The impression infinite scroll presents is subtle because it is structural rather than pictorial: 'the next thing is already here, and stopping is an act while continuing is not.' It inverts the effort polarity of assent — where nature made pursuit effortful and stopping easy, the scroll makes continuation frictionless and cessation a deliberate act of prohairesis. The good it falsely presents: imminence — the next item may be the one worth having seen. That promise is unfalsifiable by scrolling, which is the design's genius: no quantity of disappointing items disconfirms 'the next one might not disappoint.'",
          "Autoplay: the countdown that starts the next episode unless you act. Analyze the sentence it speaks: 'the decision has been made; you may veto it within five seconds.' This is assent-by-default — the mechanization of what Epictetus called being 'carried along' by impressions, except the carrying is now literal: the platform assents on your behalf and dares you to overrule it. Note what the countdown timer does to examination: it converts the space between impression and action — the space where the whole of Stoic practice lives — into a depleting resource. Five seconds, four, three. The discipline of assent requires exactly what the design forecloses: an interval owned by the examiner, not the presenter. The dichotomy of control, applied: the countdown is not up to you; the veto is; and a life spent vetoing is still a life whose defaults are authored elsewhere — which is why Session 2 will teach protocol design, the re-authoring of your own defaults.",
          "The notification badge: the small red number that is never off. Its engineered impression is the purest of the three: 'something concerning you exists, and not-knowing it is a lack.' It presents ignorance-of-the-pending as a privation — an itch shaped like information. Observe the asymmetry it exploits: the badge costs nothing to display and is almost costless to resolve, but the resolution reveals the content, and the content is the platform's actual payload — the notice that someone reacted, that someone posted, that something requires you. The badge is the knock; the payload is the salesman. Epictetus's test — 'is it concerning things in our power, or things not in our power?' — filters nearly all of it: the reaction happened or did not; your knowing now versus at your chosen hour changes nothing in the event, only in the platform's metrics. The red number is a phantasia of urgency wrapped around a fact with no deadline. Say that sentence at the next badge, and you have begun the course's practice.",
        ],
      },
      {
        title: 'Trained Assent, Not Retreat — Where Askēsis Fits',
        content: [
          "Two responses to the engineered world tempt the beginner, and both are errors. The first is capitulation dressed as realism: the machines are too strong, the designers too many, attention is already lost — manage the decline. This is the anger-management frame of PHIL 706 transposed: it concedes that impressions must win, and negotiates the terms of surrender. The Stoic denies the premise. No impression, however optimized, can take assent; it can only make the taking of assent by you harder — raise the cadence, shrink the interval, sweeten the promised good. Difficulty is not defeat. 'The condition and characteristic of a philosopher: he expects all advantage and all harm from himself.' The attention economy has changed the price of prosoche, not its possibility — and the whole meaning of prokopē in this century is paying that price daily.",
          "The second error is retreat dressed as purity: the deleted account, the dumb phone, the cabin — abstinence as the whole answer. Epictetus's warning in Discourses 3.12 is aimed precisely here: askēsis that showcases itself misses the point — 'if you are hasty in assent, train the check; if you are prone to avoidance, train pursuit.' Training is calibrated resistance, not the elimination of the resisting medium. The monk who cannot hold his temper in the market has trained silence, not gentleness. Likewise the digital ascetic who is serene only because nothing pings: he has trained the environment, not the prohairesis, and the first borrowed phone will show what the training was worth. The Stoic is in the world — a citizen, a worker, a correspondent; the telos was never an unpinged life but an unowned one. Retreat also fails on role-ethics grounds you know from PHIL 703: your stations — parent, colleague, citizen — now route through these channels, and abandoning the channel abandons some duty with it.",
          "But abstinence has an honored place as an instrument, and the course will use it deliberately. Temporary, chosen, reviewed abstinence — the fast — serves three functions no other practice reaches. It reveals: remove the feed for a week and the reaching hand shows you, hourly, how deep the habit ran — data unavailable while the habit was being continuously serviced. It resets: Discourses 2.18 promises that unfed habits weaken — 'reckon the days on which you have not been angry... the habit is first weakened and then entirely destroyed'; the fast is that arithmetic applied to appetite. And it proves: the demonstrated capacity to go without converts 'I could stop anytime' from a addict's slogan into a tested fact, with a date. Session 8 will have you design and schedule such a fast formally, and the capstone will not convene until it has run — the first examination in this Academy that requires lived time, because the course thesis is precisely that this doctrine is proven in the field or not at all. Between now and then: this session's assignment begins the field notebook — the impression log — that every later session builds on.",
        ],
      },
    ],
    quiz: [
      {
        type: 'mc',
        question: '1. The compounding mechanism from Discourses 2.18 that the attention economy industrializes is:',
        options: [
          'Impressions weaken each time they are resisted',
          'Each assent strengthens the habit and lowers the threshold for the next impression — fuel upon the fire',
          'Desire is fixed at birth and cannot be trained',
          'Attention naturally recovers after each interruption',
        ],
        correct: 1,
        explanation: 'Every habit is maintained and increased by corresponding acts; each gratified impulse makes the impression return stronger and more self-evident. The platform loop — engagement measured, impressions iterated — is this mechanism run deliberately, at scale.',
      },
      {
        question: '2. Define the engineered impression by its three clauses, and give the diagnostic question each clause licenses.',
        answer: 'A phantasia designed by an interested party (ask: cui bono — who profits from my assent?), presenting some object as good or omission as bad (ask: what exactly is the promised good, stated in words?), optimized to bypass examination (ask: how much interval exists between impression and invited action, and who chose it?).',
      },
      {
        question: '3. Why does verbalizing an engineered impression half-refute it?',
        answer: "Engineered impressions work best unverbalized — as felt urgency, not stated claim. Spoken aloud ('someone values you; confirm it now,' 'the next item may be the one worth seeing'), the promise becomes a proposition, and propositions can be examined. This is Enchiridion 45's minimal-description discipline aimed at the interface.",
      },
      {
        type: 'mc',
        question: '4. Infinite scroll, analyzed as a design choice, is:',
        options: [
          'A neutral convenience that saves a tap',
          'The deletion of a natural assent checkpoint — inverting effort polarity so continuing is frictionless and stopping is the deliberate act',
          'A way to show more relevant content',
          'Harmless because the user can always look away',
        ],
        correct: 1,
        explanation: "The page bottom was a decision point; its removal makes cessation the only act requiring prohairesis. The false good is imminence — 'the next item might be worth it' — unfalsifiable by any amount of scrolling.",
      },
      {
        question: '5. What sentence does autoplay speak, and what Stoic resource does the countdown timer specifically attack?',
        answer: "'The decision has been made; you may veto it within five seconds' — assent-by-default, the platform assenting on your behalf. The countdown converts the interval between impression and action — the space where all Stoic practice lives — into a depleting resource owned by the presenter, not the examiner.",
      },
      {
        question: '6. Run the notification badge through Epictetus\'s power test.',
        answer: "The badge presents not-knowing as privation — urgency wrapped around a fact with no deadline. Test: is the pending item in my power? The reaction happened or didn't; knowing now versus at my chosen hour changes nothing in the event, only in the platform's metrics. The badge is the knock; the payload is the salesman.",
      },
      {
        type: 'msq',
        question: '7. Which of the following does the Stoic response to the attention economy affirm?',
        options: [
          'No impression, however optimized, can take assent — only raise its price',
          'The machines are too strong; manage the decline',
          'Permanent retreat is the completed training',
          'Temporary chosen abstinence reveals, resets, and proves',
          'The telos is an unowned life, not an unpinged one',
          'Difficulty of examination equals impossibility of examination',
        ],
        correct: [0, 3, 4],
        explanation: 'Capitulation concedes what no engineering can actually take; retreat trains the environment rather than the prohairesis. The fast is an instrument — revelation, reset, proof — inside a life lived in the world.',
      },
      {
        question: '8. Why does the digital ascetic with the deleted accounts fail the Discourses 3.12 test?',
        answer: "Askēsis is calibrated resistance targeted at one's own weak faculty — 'if hasty in assent, train the check.' Serenity produced by an empty environment is the environment's property, not the soul's; the first borrowed phone reveals the training's worth. He is the monk gentle only in silence — and role-duties now routed through the channels are abandoned with them.",
      },
      {
        question: '9. Name the three functions of the deliberate fast that no continuous practice reaches.',
        answer: 'It reveals — the reaching hand shows hourly how deep the habit ran, data unavailable while the habit was serviced. It resets — unfed habits weaken by 2.18\'s arithmetic ("reckon the days..."). It proves — demonstrated capacity to go without converts "I could stop anytime" into a tested fact with a date.',
      },
      {
        question: '10. Why does this course\'s capstone require lived time rather than dialogue alone?',
        answer: 'The course thesis is that trained assent under engineered fire is provable only in the field: a scheduled fast must actually run and be logged before the capstone convenes. Fluency about engineered impressions is available to anyone; the Academy examines the difference between fluency and training.',
      },
    ],
    practiceAssignment: {
      coreIdea: 'Every design choice on your screen is a sentence, every sentence an impression of the good — most of them false.',
      assignment: "Open the impression log this course will keep (use your practice log or journal). This week, perform three formal interface analyses: pick three elements you actually encounter — a badge, a scroll surface, an autoplay, a streak counter, a 'someone is typing' indicator, a limited-time offer — and for each, write the three-clause analysis: who profits from your assent; the promised good stated in one spoken-aloud sentence; the interval between impression and invited action, and who owns it. Then, twice this week, run a live verbalization: at the moment of an arriving engineered impression, state its promise aloud before acting, and log what the statement did to the impulse. You are learning to hear the interface as speech. By Session 8 you will be fluent enough to argue with it.",
      duration: '30 min + 2 live drills',
      greekTerms: 'phantasia — impression / sunkatathesis — assent / prosoche — attention / askēsis — training / prokoptōn — the one making progress',
    },
  },

  // ── SESSION 2 ──────────────────────────────────────────────────────────────
  {
    id: 2,
    title: 'Prosoche Under Siege — Phones, Shorts, and the Fragmented Guard',
    briefing:
      "Attention is not one practice among the practices — it is their precondition. The morning preparation, the examination of impressions, the evening review: every exercise in this Academy presupposes a mind that can stay on station. Epictetus devotes Discourses 4.12 to exactly this: the ruinous fantasy of deferred attention — 'I will pay attention tomorrow' — and the compounding cost of the lapse. Seneca, in the second letter he ever sent Lucilius, diagnosed the restless consumption of many things as the signature of the distracted soul: 'to be everywhere is to be nowhere.' Neither man saw a smartphone; both described its user. This session applies the doctrine of attention to its modern siege: the ambient interruption regime of the phone, and the short-form video feed — the most sophisticated impression-delivery system ever built, whose defining property is a cadence faster than examination. The session ends in engineering: you will design your own attention protocol — notification policy, phone placement, single-tasking blocks — with a Stoic rationale for every provision, because a guard doctrine without a watch schedule is a sentiment. And you will learn the course's central distinction for daily use: the tool-use of a device versus impression-consumption through it. The phone is not the enemy. The phone is the terrain.",
    parts: [
      {
        title: 'The Guard Does Not Get Days Off — Discourses 4.12',
        content: [
          "Epictetus's discourse on attention (peri prosoches) opens against deferral: 'When you relax your attention for a little, do not imagine that you will recover it wherever you wish, but bear this in mind: because of the fault committed today, your condition must necessarily be worse for everything else.' The argument is the habit-arithmetic of 2.18 applied to attention itself: inattention is not a pause in training but a training — 'a habit of not paying attention is formed, and afterwards a habit of deferring attention.' The mind that says 'I will attend tomorrow' is, today, rehearsing the skill of not-attending, and tomorrow inherits the rehearsal. Hence his refusal of the day off: 'is there any part of life exempted, on which attention has no bearing?' Sleep, perhaps. Nothing else — because every waking moment either examines its impressions or assents to them unexamined, and there is no third state.",
          "But mark what Epictetus means by attention, because it is not the modern productivity concept. Prosoche is not concentration-on-task; it is the standing guard over assent — the continuous, low-intensity awareness of what impressions are arriving and what they are asking. His formula: keep your ruling principles at hand (procheiron — 'ready to hand'), and refer each impression to them as it comes. The attentive person is not the one who never checks their phone; it is the one for whom the check is an act — noticed, chosen, bounded — rather than a leak. This distinction rescues the doctrine from impossibility: no one can concentrate always; everyone can, in principle, guard always, the way a doorkeeper guards while sitting down. What the ambient interruption regime attacks is precisely the guard, not the concentration: each ping is a summons that bypasses the door, and a hundred summonses a day retrain the doorkeeper into a doorman — one who opens for everything.",
          "Now the modern condition, stated in the discourse's own terms. The phone in the pocket is a standing promise of arriving impressions — and the promise alone, before any notification fires, taxes the guard: part of the watch is always posted at that gate, which is why the mere presence of the device degrades the attention given to the person across the table. Epictetus's test for what to admit — 'what do I lack? tranquility? a settled judgment?' — becomes a portfolio question: your attention is finite watch-strength, currently deployed across gates you did not choose, guarding against nothing, on behalf of parties who bill you for the service. The discourse's closing severity is the right note for this course: 'it is not in your power to postpone this... today, to this impression, attend.' The protocol you will design in this session's third part is nothing but 4.12 turned into a watch schedule: which gates exist, which are manned, and at what hours the guard walks the wall.",
        ],
      },
      {
        title: 'To Be Everywhere Is to Be Nowhere — Seneca, Shorts, and Cadence',
        content: [
          "Seneca's second letter to Lucilius is two thousand years old and reads like a review of the feed. Lucilius, it seems, was reading widely — many authors, many books, sampling everything. Seneca's diagnosis: 'the primary indication of a well-ordered mind is a man's ability to remain in one place and linger in his own company. Be careful lest this reading of many authors and books of every sort tend to make you discursive and unsteady. Everywhere means nowhere.' The restless consumer is not gathering; he is scattering — 'food does no good and is not assimilated into the body if it leaves the stomach as soon as it is eaten.' And the remedy is dosage with retention: read few things, but digest them — 'each day acquire something that will fortify you against poverty, against death'; one thing, thoroughly taken in, per day. The letter even names the psychological signature of the scattered state: 'nothing is so useful that it can be of service in the mere passing.' Nothing consumed in passing serves. The feed is consumption in passing, industrialized.",
          "Against this standard, analyze short-form video by its defining parameter: cadence. A short delivers a complete impression-cycle — hook, payload, resolution — in under sixty seconds, and the swipe delivers the next with zero interval. Compare the timescales you know: the examination of an impression (Enchiridion's 'wait for me a little, impression; let me see what you are') takes seconds at minimum; the Stoic pause is a deliberate interval inserted between presentation and assent. The feed's cadence is engineered below that threshold. This is the session's hardest claim, so state it precisely: it is not that short-form content is low quality — quality varies; it is that the delivery rate makes the examining act structurally impossible while consumption continues. Each item is gone before the question 'what was that, and what did it want?' can be posed; the next has already presented. Examination cannot keep pace with delivery — by design, because examination is friction and friction is churn. The feed is the first medium in history whose format, independent of any content, forecloses prosoche.",
          "The compounding effect completes Seneca's diagnosis. Each swipe is an assent — small, cheap, unexamined — and by 2.18's arithmetic, ten thousand cheap assents are not neutral: they train the faculty toward the cadence, and the trained faculty then brings the cadence to everything else. This is the mechanism behind the common report that books have become 'hard' — the guard, retrained to sixty-second reliefs, treats the twentieth page as an unmanned post and sounds the restlessness alarm. Seneca's food image says it exactly: a stomach emptied as fast as it is filled assimilates nothing, and then — the clinical addition — loses the capacity for slow food. The practice this session assigns against it is Senecan dosage run deliberately: the one-thing-daily discipline (unum aliquid — one passage, held and digested, per day, from your current course texts) as the counter-training, the restoration of the faculty's tolerance for duration. Not because slowness is virtuous in itself, but because assent examined requires intervals, and intervals are a capacity, and capacities atrophy.",
        ],
      },
      {
        title: 'The Attention Protocol — Engineering Your Watch Schedule',
        content: [
          "Now build the protocol, provision by provision, each with its doctrine attached — because a rule you cannot justify is a rule you will not keep, and the justifications are the course. Provision one: notification elimination, default-deny. Every notification is a gate with a standing summons; audit the full list and disable everything that does not pass the two-part test — does it concern an action of mine within the day (up to me, time-bound), and does its arrival-time matter (would knowing at my chosen hour change anything)? Messages from persons pass; everything a platform generates about itself fails. Rationale: 4.12 — the guard cannot hold gates that summon at another's will; Enchiridion 1 — the notification's timing is not up to you, but the existence of the gate is, and prohairesis exercises itself at the level where it has power. Expect the audit to disable nearly everything. The red badge count, remember, is a phantasia of urgency around facts with no deadline.",
          "Provision two: placement rules — the spatial dichotomy of control. The device's pull is a function of its reach: the phone on the table is a manned gate; in the bag, a distant one; in another room, off the watch entirely. Codify placements by context: out of the bedroom absolutely (the morning preparation and evening review are the practices the whole Academy rests on, and the device at the bedside inserts the feed before the preparation and instead of the review); off the table at any shared meal (the role-duties of PHIL 703: the person present outranks every person pending); out of reach — not just face-down — during deep work. Rationale: this is premeditatio inverted into architecture. You know the impression will defeat the guard at second zero in the morning; so you fight the battle the night before, at placement time, when the examining mind is in command. Every placement rule is an assent given once, calmly, instead of fifty times under fire.",
          "Provision three: single-tasking blocks and the protocol's maintenance clause. Schedule daily blocks — reading, work, conversation, the practicum of any course — during which the device is structurally absent and one activity holds the whole watch; begin at whatever duration is honest (twenty-five minutes is honorable) and extend as the faculty recovers, because these blocks are the gymnasium where duration-tolerance is retrained. Add the Senecan daily dose: unum aliquid, one passage digested. Then the clause every protocol needs: a weekly review — five minutes in the evening audit you already keep — asking Sextius's questions of the protocol itself: which provision was violated, what impression defeated it, does the provision need repair or the guard more training? The protocol is a living document of your own government, not a pledge; a violated provision is data. And carry the master distinction into every review: tool-use versus impression-consumption. Tool-use is device interaction initiated by you, for a purpose statable in advance, ending when the purpose does: the map consulted, the message sent, the passage looked up. Impression-consumption is interaction initiated by the device or by vacancy, purpose discoverable only afterward if at all, ending when something external interrupts. Same glass rectangle, opposite relations of command. The protocol's whole aim is a device that is all tool — picked up like a hammer, for a nail you can name, and set down when the nail is driven.",
        ],
      },
    ],
    quiz: [
      {
        type: 'mc',
        question: "1. Epictetus's argument against 'I will pay attention tomorrow' is:",
        options: [
          'Tomorrow may never come, so act today',
          'Inattention is itself a training — today rehearses the skill of not-attending, and tomorrow inherits the rehearsal',
          'Attention is only needed during philosophical study',
          'Deferral is acceptable if the interval is short',
        ],
        correct: 1,
        explanation: "The habit-arithmetic of 2.18 applied to attention: a habit of not attending forms, then a habit of deferring attention. Because of today's fault, 'your condition must necessarily be worse for everything else.'",
      },
      {
        question: '2. Distinguish prosoche from concentration, and explain why the distinction rescues the doctrine from impossibility.',
        answer: 'Prosoche is the standing guard over assent — continuous low-intensity awareness of arriving impressions with ruling principles ready to hand (procheiron) — not concentration-on-task. No one can concentrate always; everyone can in principle guard always, as a doorkeeper guards while seated. The attentive person is not the one who never checks the phone but the one for whom the check is a noticed, chosen, bounded act.',
      },
      {
        question: '3. Why does the phone tax the guard even before any notification fires?',
        answer: 'The device is a standing promise of arriving impressions; part of the watch is permanently posted at that gate. Mere presence degrades attention to the person across the table — finite watch-strength deployed at a gate chosen by another party, guarding nothing, billed to you.',
      },
      {
        type: 'mc',
        question: "4. Seneca's 'everywhere means nowhere' diagnosis targets:",
        options: [
          'Physical travel and tourism',
          'Restless consumption of many things without digestion — food that leaves the stomach as soon as eaten',
          'Having friendships in multiple cities',
          'Studying more than one philosophical school',
        ],
        correct: 1,
        explanation: "The scattered consumer gathers nothing: 'nothing is so useful that it can be of service in the mere passing.' The remedy is dosage with retention — few things, digested; one fortifying acquisition per day.",
      },
      {
        question: "5. State this session's hardest claim about short-form video precisely — what is and is not being claimed.",
        answer: 'Not that the content is low quality (quality varies). That the delivery cadence — complete impression-cycles under sixty seconds, zero interval between items — is engineered below the timescale of examination, making the examining act structurally impossible while consumption continues. The format, independent of content, forecloses prosoche.',
      },
      {
        question: '6. Explain, via 2.18, why ten thousand cheap swipe-assents are not neutral, and connect this to the report that books have become "hard."',
        answer: 'Each unexamined assent trains the faculty toward the cadence; the trained faculty brings the cadence everywhere. The guard, retrained to sixty-second reliefs, treats page twenty as an unmanned post and sounds restlessness. The stomach emptied as fast as filled assimilates nothing — and loses the capacity for slow food.',
      },
      {
        question: '7. State the two-part test for notification survival, and why platform-generated notices fail it.',
        answer: 'Does it concern an action of mine within the day (up to me, time-bound)? Does arrival-time matter — would knowing at my chosen hour change anything? Messages from persons can pass; platform-generated notices concern events with no deadline whose immediate knowing changes only the platform\'s metrics — phantasiai of urgency around facts that can wait.',
      },
      {
        question: '8. Why are placement rules described as "premeditatio inverted into architecture"?',
        answer: "You know the impression defeats the guard at second zero (the bedside phone before the morning preparation); so the battle is fought the night before, at placement time, when the examining mind commands. Each placement rule is one calm assent given in advance, replacing fifty assents demanded under fire.",
      },
      {
        type: 'msq',
        question: '9. Which of the following mark tool-use rather than impression-consumption?',
        options: [
          'Interaction initiated by you',
          'Purpose statable in advance',
          'Ending when something external interrupts',
          'Ending when the purpose is achieved',
          'Purpose discoverable only afterward',
          'Interaction initiated by vacancy',
        ],
        correct: [0, 1, 3],
        explanation: 'Tool-use: initiated by you, for a nameable purpose, ending when the purpose does — the map, the message, the looked-up passage. Consumption: initiated by device or vacancy, purpose reconstructed afterward if at all, ended only by interruption. Same rectangle, opposite relations of command.',
      },
      {
        question: '10. What is the protocol\'s maintenance clause, and why is a violated provision data rather than failure?',
        answer: "A weekly review inside the evening audit, asking Sextius's questions of the protocol itself: which provision fell, to what impression, and does the provision need repair or the guard more training? The protocol is a living document of self-government; violations locate the current front line, which is exactly what a training document is for.",
      },
    ],
    practiceAssignment: {
      coreIdea: 'A guard doctrine without a watch schedule is a sentiment — engineer the protocol.',
      assignment: "Write your attention protocol this week, as a real document, in three sections. Notifications: run the full default-deny audit tonight — every app, every permission — recording for each survivor the two-part test it passed. Placement: codify your rules by context (bedroom, meals, deep work, transit) with the doctrine for each stated in one line. Blocks: schedule your daily single-tasking blocks at an honest starting duration, plus the Senecan unum aliquid — one passage from your current course texts, digested daily. Then live under the protocol for the week, logging violations in the evening audit without editorializing — provision, impression, verdict (repair the rule or train the guard). Bring the protocol and its first week's violation log to your next session; both feed Session 8's Rule of Life.",
      duration: '45 min setup + daily practice',
      greekTerms: 'prosoche — attention, the guard / procheiron — ready to hand / unum aliquid — one thing (daily, digested) / peri prosoches — on attention',
    },
  },

  // ── SESSION 3 ──────────────────────────────────────────────────────────────
  {
    id: 3,
    title: 'The Opinion of Others, Industrialized — Metrics, Comparison, Outrage',
    briefing:
      "No target appears more often in the Stoic corpus than the opinion of others — the good and evil located in heads not your own. Epictetus's Enchiridion returns to it obsessively: reputation is not up to us; the one who would please must 'wish to be defeated'; care for what others think is the surrender of the citadel at the gate. The doctrine was hard when the others were a village. It now faces its industrial form: the like counter, which renders others' opinion as a running number attached to everything you make; the follower count, which does the same for your person; comparison culture, which curates the best hours of everyone else's life into a feed calibrated against your unedited days; and the outrage pile-on, where ten thousand strangers converge in synchronized anger on a single target — the oldest mob dynamic, given zero marginal cost and a global reach. This session runs all four through the machinery. The metric externalized: a number that is not up to you, presented as the measure of what is. Comparison: an impression of others' lives that is systematically false, assented to against yourself. And the pile-on — here PHIL 706 arrives in force: scaled anger resting on the same false judgment as private anger, ten thousand people each believing they face a willing chooser of evil. You will leave with your own social media rule of life: posting intention, consumption limits, and a response-to-provocation policy written before the provocation arrives.",
    parts: [
      {
        title: 'The Like as Externalized Self-Worth — Enchiridion 33, 48, and the Number',
        content: [
          "Begin with what a like counter actually is, described without the interface's own vocabulary. Someone reacted to a thing you made — an event in their prohairesis, produced by their judgments, their mood, their scroll velocity at 11pm. The platform aggregates these events into a number, attaches the number to your artifact in public, and updates it live. Now apply the sorting question you have asked since PHIL 701: is this number up to you? Component by component: their seeing the post (algorithmic distribution — not up to you), their state on seeing it (not up to you), their tapping (their act, not yours). The number is a pure external — as outside your prohairesis as the weather, the market, and the opinions it summarizes, because it is nothing but opinions, counted. What is up to you: the thing you made, the judgment it expressed, the care in its making, the intention with which you released it. The interface's design inverts this hierarchy perfectly — the artifact scrolls away; the number stays, updates, and notifies.",
          "Epictetus's analysis of the applause-seeker (Enchiridion 48, and everywhere) now lands with uncomfortable precision: the sign of the one making progress — 'he has removed from himself all desire... he censures no one, praises no one, blames no one, says nothing about himself as though he were somebody or knew something.' Against him, the profile: a person publicly tracking the applause-number of their own remarks, in real time, with a lifetime total. Enchiridion 33's social rules — 'do not talk much about yourself'; in company, do not hunt the laugh, for it 'relaxes your neighbors' respect for you and loosens your own guard' — are a posting policy from twenty centuries before posting: each rule guards the same asset, the self-conception held independent of the room's reaction. The metric's deepest damage is not vanity; it is the migration of the standard. The maker who watches numbers learns, with each post, what the distribution rewards — and the learning is not optional; it is reinforcement, 2.18 again — until the judgment 'is this good?' has been quietly replaced by 'will this perform?' The craftsman has acquired a supervisor he never hired.",
          "Marcus supplies the temporal solvent for the number's authority. His recurring meditation on fame — 4.19: the one hungry for after-fame forgets that the rememberers, too, die, and remembrance gutters out generation by generation; 8.44: 'those who rather pursue after-fame do not consider that the men of after-time will be exactly like these whom they cannot bear now — and what is it to you if the men of after-time utter this or that sound concerning you?' Run the argument at feed-speed: the like exists in the attention of people who will have scrolled past within the hour; the viral post is famous to strangers 'whom you cannot bear now' — whose judgment, encountered individually in a comment section, you would weigh at nothing — and its half-life is measured in days. The follower count is a census of persons who mostly are not attending, taken as a possession by a person who cannot inspect it. None of this argues against making things in public — the Stoics wrote, taught, and published relentlessly. It fixes the accounting: the making is yours; the counting is theirs; and a life steered by the count is a life whose helm has been handed, ten thousand times a day, to whoever happens to be scrolling.",
        ],
      },
      {
        title: 'The Curated Impression — Comparison Culture as Systematic Phantasia Error',
        content: [
          "Comparison culture yields to one precise observation: the feed is not a sample of others' lives; it is a sample of others' publications. Each person publishes their peak — the finished project, the vacation's best angle, the child's triumph, the announcement (never the application, the rejection, the Tuesday). The feed aggregates thousands of such peaks into a continuous stream, and the impression it generates — nowhere stated, everywhere delivered — is 'this is how others live.' The comparison then runs inside you: their highlight reel against your entire unedited footage, including the footage only you have — the doubt, the drafts, the hours. This is a phantasia error of a specific, diagnosable kind: assent to a false generalization built from systematically biased evidence. Enchiridion 45's discipline — say what appeared, not what you infer: 'she posted a photograph of a beach,' not 'her life is joy' — is the exact corrective, applied per-post. The inference from publication to life is precisely what the evidence never supports.",
          "Epictetus's banquet image (Enchiridion 15) reframes what the feed actually shows: life as a table where dishes pass — some reach you, some don't, some reach others first. The untrained response to another's dish is the comparison-judgment: 'they have it; I lack it; the lack is an evil.' The trained response: is the dish up to me? My work toward it is; its arrival is not. And the deeper Stoic point, from the theory of value you have held since PHIL 701: the dish itself — the promotion, the house, the visible marriage — is a preferred indifferent, and the feed is a machine for presenting indifferents as goods, hundreds per hour, each attached to a face you know, which is the oldest amplifier of desire in the species. Envy, the Stoics held, is pain at another's good fortune — a pathos resting on the double error that the external is a good and that its residence elsewhere is your loss. The feed is envy's industrial substrate: it manufactures the double error at scale and calls the product connection.",
          "The practice against comparison is not looking away — it is corrected seeing, and one addition to the evening audit. Corrected seeing: for any post that stings, run the two descriptions — the minimal one (what actually appeared: an image, a caption, chosen by its subject for publication) and the inferred one (the life you constructed from it) — and mark the gap; the sting lives entirely in the gap. Then the personal-example requirement this session's objectives demand: find one instance where you were the curator — where your own post was the peak of a day whose remainder no one saw — and hold the two side by side: your inside versus your outside, published. That single comparison, honestly made, is the permanent inoculation: you know, from the inside, exactly what a post omits, because you have omitted it. The audit addition: when the day held a comparison-sting, log it as an impression event — what appeared, what you inferred, what indifferent was presented as a good — exactly as you log any other phantasia. Comparison is not a mood; it is an assent, and assents are the thing you know how to examine.",
        ],
      },
      {
        title: 'The Pile-On — Scaled Anger and Your Rule of Life',
        content: [
          "Now the outrage pile-on, where this course and PHIL 706 meet. Anatomize the event: a person says or does something — often wrong, sometimes merely clumsy, occasionally fabricated in transmission; a screenshot travels; and within hours, thousands of strangers converge in public anger — each contribution small, the aggregate a punishment without judge, dose, or endpoint. Run 706's machinery on a single participant. Their anger is constituted by assent to 'this person knowingly chose evil, and retaliation is fitting.' What did the participant actually receive? A fragment, stripped of context, pre-framed by the sharer, encountered mid-scroll — the epistemic minimum, arriving pre-interpreted at maximum emotional charge. The mistaken good the participants pursue is real and worth naming: justice — the punishment of cruelty, the defense of the wronged; solidarity — standing visibly with the injured; and beneath both, the metric loop of this session: the righteous quote-post performs, and 2.18 does not care that the reinforced habit wears justice's costume. The pile-on is ten thousand instances of anger's constituting error, synchronized by an engine that profits from the synchronization — Seneca's mob with a distribution system.",
          "Two consequences before you write policy. First, for your participation: the intellectualist analysis does not make the target innocent — wrongs are real, correction is owed; it makes your anger's premise false and your pile-on contribution what it is: retribution's smallest unit, dosed by no one, aimed at a person whose error called for the physician of 706 and received ten thousand avengers instead. Ask the only Stoic question: what does my contribution correct? If the answer is nothing — and arithmetic says the ten-thousand-and-first quote-post corrects nothing — then the post is expressive, and what it expresses, per 706, is a false belief about a stranger's mind, published for the metric. Second, for your reception: premeditate the other direction — the day the fragment is yours. The pile-on received is the opinion-of-others doctrine at examination difficulty: thousands of strangers, wrong about your mind, in public, simultaneously. Prepare the analysis now, while it is cheap: their judgments are events in their prohairesis, built from a fragment you did not control, by the mechanism you have just studied; the number of the wrong does not convert opinion into fact; and your response — correction, apology where owed, silence where not — is the one component that is up to you.",
          "Your social media rule of life gathers the session into standing policy — three articles, each with its doctrine. Posting intention: before any post, one silently answered question — what is this for? (the work shared, the person thanked, the thing taught: statable purposes all; 'to be seen' is a purpose too, and naming it honestly is Enchiridion 33's guard in action). Write your own version of the test, and include the metric clause: decide, in advance, what you will do with the numbers — the honest options run from disabling counts where possible to a fixed check-once policy to full indifference, but the decision must predate the post, because afterward it is the number deciding. Consumption limits: import Session 2's protocol (the feed is the cadence problem; comparison is the content problem; your time-boxes and default-deny rules cover both) and add the curation clause — the follow list is your impression diet, and Seneca's company rule (Letter 7: 'associate with those who will make a better man of you') applies to it verbatim. Response-to-provocation policy: written now, before the provocation — the reply-guy, the bad-faith quote, the pile-on forming near you or on you. Provisions worth stealing: the 706 analysis run before any reply (what mistaken good moves this person?); the delay rule from 706's Session 6 (nothing sent while the first movement is live); the correction test (reply only where correction is possible and owed — bad faith fails the test by definition); and the exit line — you are always free to be somewhere else, and the door, as Epictetus said, is open.",
        ],
      },
    ],
    quiz: [
      {
        type: 'mc',
        question: '1. The like counter, sorted by the dichotomy of control, is:',
        options: [
          'Partially up to you, since better work earns more likes',
          'A pure external — an aggregation of events in other prohairesis, as outside your control as the opinions it counts',
          'Up to you, because you chose to post',
          'An internal, since it measures your merit',
        ],
        correct: 1,
        explanation: 'Distribution, the viewer\'s state, and the tap are all events in other people\'s faculties. What is up to you: the artifact, its care, the intention of release. The interface inverts the hierarchy — the artifact scrolls away; the number stays and notifies.',
      },
      {
        question: "2. What is the metric's deepest damage, beyond vanity, and what mechanism drives it?",
        answer: "The migration of the standard: the maker who watches numbers learns what the distribution rewards — reinforcement per 2.18, not optional — until 'is this good?' is replaced by 'will this perform?' The craftsman acquires a supervisor he never hired.",
      },
      {
        question: "3. Run Marcus's after-fame argument at feed-speed.",
        answer: "The like exists in the attention of people who scroll past within the hour; the viral post is famous among strangers 'whom you cannot bear now,' whose individual judgment you would weigh at nothing; its half-life is days. The follower count is a census of the non-attending, held as a possession by one who cannot inspect it. The making is yours; the counting is theirs.",
      },
      {
        question: '4. State the precise epistemology of comparison culture — what kind of error is it?',
        answer: 'Assent to a false generalization built from systematically biased evidence: the feed samples publications (peaks), not lives, and delivers the unstated impression "this is how others live." The comparison then runs your entire unedited footage against their highlight reel. Enchiridion 45 per-post — "she posted a photograph of a beach," not "her life is joy" — is the corrective; the inference from publication to life is never supported.',
      },
      {
        question: '5. Why is the feed described as "envy\'s industrial substrate"?',
        answer: 'Envy is pain at another\'s good fortune, resting on the double error that the external is a good and its residence elsewhere is your loss. The feed manufactures the double error at scale — hundreds of indifferents per hour presented as goods, each attached to a known face, the oldest amplifier of desire — and calls the product connection.',
      },
      {
        question: '6. What is the permanent inoculation against comparison, and why does it work?',
        answer: "Finding one instance where you were the curator — your own post as the peak of a day whose remainder no one saw — and holding your inside against your published outside. It works because you then know from the inside exactly what a post omits, having omitted it yourself; the inference the feed invites can never again be innocent.",
      },
      {
        type: 'msq',
        question: '7. Applying PHIL 706 to a pile-on participant, which of the following hold?',
        options: [
          "The participant's anger assents to 'this person knowingly chose evil'",
          'The participant typically possesses the epistemic minimum: a stripped, pre-framed fragment',
          'The mistaken goods pursued include justice and solidarity — real goods, wrongly pursued',
          'The target is thereby shown to be innocent',
          'The metric loop reinforces the righteous post regardless of its justice',
          'The aggregate is a punishment without judge, dose, or endpoint',
        ],
        correct: [0, 1, 2, 4, 5],
        explanation: 'The analysis never makes the target innocent — wrongs are real and correction owed. It makes each participant\'s constituting judgment false, names the real goods being mistakenly pursued, and identifies the pile-on as retribution atomized: ten thousand avengers where the error called for one physician.',
      },
      {
        question: "8. What is the only Stoic question to ask before joining a pile-on, and what does arithmetic answer?",
        answer: "What does my contribution correct? The ten-thousand-and-first quote-post corrects nothing — so the post is expressive, and what it expresses is a false belief about a stranger's mind, published for the metric.",
      },
      {
        question: '9. Outline the premeditation for being the target of a pile-on.',
        answer: 'Prepared while cheap: their judgments are events in their prohairesis, built from an uncontrolled fragment by a mechanism you have studied; the number of the wrong does not convert opinion into fact; your response — correction, apology where owed, silence where not — is the single component up to you. The pile-on received is Enchiridion doctrine at examination difficulty.',
      },
      {
        question: '10. Name the three articles of the social media rule of life and one doctrinal provision of each.',
        answer: 'Posting intention: the pre-post question "what is this for?" with the metric clause decided in advance (afterward, the number decides). Consumption limits: Session 2\'s protocol plus the curation clause — the follow list is your impression diet, under Seneca\'s Letter 7 company rule. Response-to-provocation: written before provocation — the 706 analysis first, the delay rule while the first movement is live, the correction test (reply only where correction is possible and owed), and the open door.',
      },
    ],
    practiceAssignment: {
      coreIdea: 'The metric is a census of other minds — the making is yours; the counting is theirs.',
      assignment: "Draft your social media rule of life in three articles, each provision annotated with its doctrine in one line. Posting intention: your pre-post question, your metric clause (what you do with numbers, decided now). Consumption: your follow-list audit under the Letter 7 company rule — unfollow what makes you worse, whatever it counts as; your comparison discipline (minimal description per sting). Provocation: your written response policy — analysis before reply, delay during first movements, the correction test, the exit. Then two live exercises this week: once, when a comparison stings, write the two descriptions (appeared vs. inferred) and log the gap. Once, at a forming pile-on — do not join; run the participant analysis instead and log the mistaken goods in play, including the ones that tempted you. If you post this week, run the intention question and record whether the metric clause held.",
      duration: '45 min + live exercises',
      greekTerms: 'doxa — opinion / phthonos — envy / adiaphora — indifferents / procheiron — ready to hand',
    },
  },

  // ── SESSION 4 ──────────────────────────────────────────────────────────────
  {
    id: 4,
    title: 'Appetite by Design — Desire with an R&D Department',
    briefing:
      "Musonius Rufus told his students that the pleasures of food are the hardest battle, because the enemy attacks daily. He did not know how fortunate he was. The appetites the ancients trained against — food, drink, sex — arrived at nature's strength: the dish as the cook could make it, the wine as the vintage allowed. Every one of those appetites now has an R&D department. Food is engineered to the bliss point by teams with instruments; pornography delivers supernormal sexual impressions at infinite variety and zero cost; the gambling industry has refined variable-ratio reinforcement into a science and licensed it to game and app designers whose products your children use; alcohol and drugs remain themselves, now marketed with the same instruments. This session trains the Stoic analysis on engineered appetite: Discourses 2.18 as the mechanism every one of these industries exploits — each assent strengthening the next impression — and Musonius's lectures on food and sex as the template for temperance argued from freedom and self-command, not from shame. That distinction is the session's center of gravity: the Stoic case against pornography or the slot machine is not that pleasure is dirty; it is that these are training programs for your faculty of desire, run by parties who profit from its miscalibration — and that the person so trained is, in Epictetus's exact vocabulary, owned. The session ends in engineering again: you will select one appetite pattern of your own and design a graduated askēsis against it, with a relapse-analysis protocol, because 2.18 cuts both ways — habits starve on the same arithmetic by which they feed.",
    parts: [
      {
        title: 'The Mechanism — 2.18 as the Business Model of Appetite',
        content: [
          "Recite the mechanism, because every industry in this session is a commercial application of it. 'It is impossible that a habit and faculty should not arise from the corresponding acts... he who has once assented to the pleasure has made his desire stronger for the next time.' Each gratification does three things at once: it rewards the pursuit (reinforcement), it strengthens the impression's authority (the next arrival is more self-evident, more urgent), and it recalibrates the baseline (what satisfied yesterday under-delivers today — the dose-escalation every addict and every product manager knows). Epictetus's counter-arithmetic follows in the same passage: 'if you would not do a thing, do not do it; if you abstain today and then tomorrow, the habit is first weakened, then destroyed. How shall I count the days? — reckon them.' The habit is a quantity, fed or starved by each episode, and the ledger is countable. Hold both directions of the arithmetic; the industries hold only one.",
          "Now the R&D. Engineered food: the processed-food industry explicitly optimizes the bliss point — the ratio of sugar, fat, and salt at which craving is maximal and satiation signals are weakest — and designs 'vanishing caloric density' so the mouthfeel reports lightness while the calories land. This is phantasia engineering in the strictest sense: the product presents the impression 'light, moreish, incomplete — continue' while the reality is dense excess; the designed gap between impression and fact is the profit margin. Gambling and its licensed descendants: variable-ratio reinforcement — reward at unpredictable intervals — is the most compulsion-generating schedule known to behavioral science, and it is the engine of the slot machine, the loot box, the gacha game, and (Session 1's material, now legible at depth) the pull-to-refresh feed: the check itself is a lever pull, the payoff unpredictable, the schedule tuned. The variable schedule's dark elegance, in Stoic terms: it makes the impression unfalsifiable — the empty pull never disproves 'the next one pays,' so no accumulation of disappointment starves the habit on its own. The starving must be chosen.",
          "Alcohol and drugs need the least analysis and the most honesty. Seneca's Letter 83 does the anatomy: drunkenness is 'voluntary madness' — the deliberate suspension of the examining faculty itself; it 'discloses every vice and removes the shame that veils them'; and habit converts the episode into the condition ('the habit of drunkenness inflames and lays bare whatever evil there is'). Note the Stoic precision: the objection is not to wine but to the surrender of the hēgemonikon — the one asset this entire Academy exists to train, voluntarily stood down. What modern marketing adds is the systematic attachment of drink to every social impression — celebration, consolation, transition, belonging — so that the impression 'this occasion calls for a drink' arrives pre-installed on occasions of every kind. The analysis you owe yourself is Epictetus's: which occasions actually call for it, on examination, and which have merely been sold the association? The same question, exactly, for the pharmacological spectrum from the prescribed to the illicit: the Stoic question is never 'is this substance respectable?' but 'what is my relation of command to it — do I use it, or does its impression now issue instructions?'",
        ],
      },
      {
        title: 'Musonius on the Table and the Bed — Temperance Without Shame',
        content: [
          "Musonius Rufus — Epictetus's own teacher — left the Stoa's most concrete lectures on appetite, and their tone is the session's model: clinical, argumentative, entirely unashamed. On food (Lectures 18A–B): he ranks the pleasure of eating as 'assuredly the most difficult of all pleasures to combat,' precisely because the battle is daily — 'we are tempted by it twice a day at the least.' His analysis of gluttony: the error is not enjoying food but being enslaved to the pleasure over the nourishment — 'the pleasure connected with food is certainly not one of its functions'; the standard is food that 'strengthens the body,' chosen as fuel by a rational animal, enjoyed without being obeyed. His practical rule cuts at the engineered-food industry from twenty centuries out: prefer the foods that require no elaborate preparation over the 'dainties' whose whole design is pleasure-maximization — because the elaborate dish trains the appetite toward elaboration, and the trained appetite then finds the simple insufficient. Bliss-point engineering is the dainty perfected; Musonius had its number before it had instruments.",
          "On sex (Lecture 12): Musonius argues against the sexual double standard of his era with an egalitarianism that startled his contemporaries — the master's use of the enslaved, universally accepted, he condemns flatly; what is shameful for the wife is shameful for the husband — and his positive standard is sex within the relationship of mutual care. Extract the argumentative structure rather than the household code: his case is never 'pleasure is filthy'; it is that sexual desire, unfed by discipline, becomes a tyrant whose demands escalate ('those who live luxuriously... seek a variety of loves both lawful and unlawful'), and that the self-commanded person is the free one. Now aim the structure at pornography, which Musonius could not imagine but his argument anticipates. The Stoic analysis of pornography has three findings, none of them prudish. The impression is false: it presents as sexual connection what is pixels — a parasocial phantasia of intimacy with no person in it, Session 7's territory pre-figured. The training effect is real: by 2.18, each assent calibrates desire toward the supernormal stimulus — infinite novelty, impossible bodies, zero negotiation with another prohairesis — and the calibrated faculty then finds the human insufficient, exactly as the dainty-trained palate finds the simple bland. And the harm lands in the user's own faculty: not in the watching as spectacle but in what the watching trains — a desire optimized for consumption cannot execute its own function, which was always mutual: another person, present, with a will of their own.",
          "Fix the session's center of gravity precisely, because this is the objective the Evaluator will press: the Stoic case for temperance runs through freedom and self-command, not through shame — and the difference is not rhetorical politeness; it is a different argument with different consequences. The shame argument says: this pleasure is dirty, and you are dirty for wanting it. Its history is long and its results are known: concealment, oscillation between indulgence and self-loathing, and the peculiar intensification that prohibition-as-defilement gives to any appetite. The freedom argument says: the pleasure is an indifferent; the wanting is human; the question is command — who issues instructions in your soul when this impression arrives? Musonius: the temperate person 'has control over himself.' Epictetus's census from PHIL 703: every desire for an external issues a key to whoever controls the external — and the engineered appetite hands the key to an industry. Consequences of the difference: the freedom argument permits calm audit (no shame, no concealment — an appetite examined is an appetite already half-commanded); it survives relapse (the fall is data about training, not proof of filth); and it sets the correct target — not zero desire, which is neither possible nor Stoic, but restored command: the appetite as advisor whose counsel you weigh, never as officer whose orders you follow.",
        ],
      },
      {
        title: 'The Graduated Askēsis — Designing Your Own Regimen',
        content: [
          "Now engineer, one pattern, formally. Select the appetite whose relation of command is honestly worst — the evening drinks that appoint themselves, the feed-refresh, the engineered snack, the pornography habit, the loot-box game — selecting by the census test, not by social embarrassment: which appetite, denied for a week, would most reorganize your behavior to prevent the denial? That one. Then design the regimen on the three Stoic instruments, graduated because 2.18's arithmetic rewards consistency over heroism. Delay: the appetite's impression arrives with an urgency profile, and urgency decays — institute a fixed interval (ten minutes, an hour, next day — calibrated to the pattern) between impression and any gratification, with the interval owned by an activity, not white-knuckling: the walk, the glass of water, the page of your current course text. Delay is Seneca's mora from De Ira aimed at desire: you are not refusing the appetite; you are refusing its schedule, and the appetite that must wait for you has already changed masters.",
          "Substitution: the appetite is a trained pursuit of a real good through a false means — relief, reward, transition, company; find the good in your pattern (the evening drink is usually the transition ritual; the feed is usually unstructured rest; the engineered snack is often the only scheduled pleasure in a joyless afternoon) and build the substitute that delivers the genuine article: the actual walk, the actual call to the actual friend, the food that is food. Musonius's simple-foods rule generalizes: prefer, in every appetite domain, the version that satisfies the need without training the escalation. Fasting period: schedule the full abstinence window — a week is a serious instrument; a month is a campaign — with a start date, an end date, and the three functions from Session 1 explicitly in view: reveal (the log will show you the habit's true depth), reset (the baseline recalibrates downward on the same arithmetic that raised it), prove (the tested fact, with dates, replaces the slogan). During the fast, count the days as Epictetus commands — 'reckon the days' — visibly.",
          "The relapse-analysis protocol is the regimen's most Stoic component, because it is where the freedom argument proves itself. A relapse will likely occur; design its handling now, while calm. The protocol has four fields, and shame is disqualified from all of them. The impression: what arrived, when, wearing what promise — reconstruct the phantasia verbatim ('one won't matter'; 'you've earned this'; 'just to sleep'). The conditions: the guard's state — tired, alone, unstructured time, post-conflict? Relapse conditions cluster hard, and three entries usually expose the pattern. The assent: where exactly was it given — often minutes before the act, at some upstream decision (the route past the store, the phone to the bedroom) that presented as innocent; finding the true assent-point moves the next defense upstream to where the battle is cheap. The correction: one provision adjusted — the interval lengthened, the substitute improved, the upstream trigger re-engineered — and the fast resumed without ceremony, because the count that matters is not the streak but the trend, and the trend is made of resumptions. File each relapse as an intelligence report on the enemy's current tactics. The addict hides his falls; the prokoptōn debriefs them.",
        ],
      },
    ],
    quiz: [
      {
        question: '1. State the three simultaneous effects of each gratified appetite-assent per Discourses 2.18.',
        answer: "It rewards the pursuit (reinforcement); it strengthens the impression's authority (the next arrival more self-evident and urgent); it recalibrates the baseline (yesterday's satisfaction under-delivers today — dose escalation). The counter-arithmetic: abstain today and tomorrow, and the habit is first weakened, then destroyed — reckon the days.",
      },
      {
        type: 'mc',
        question: '2. Bliss-point engineering is "phantasia engineering in the strictest sense" because:',
        options: [
          'It makes food taste better than home cooking',
          "The product presents 'light, moreish, incomplete — continue' while the reality is dense excess — the designed gap between impression and fact is the profit margin",
          'It uses focus groups to test recipes',
          'It reduces the cost of manufacturing',
        ],
        correct: 1,
        explanation: 'Sugar/fat/salt ratios tuned for maximal craving and minimal satiation signal, with vanishing caloric density misreporting the intake: a false impression, built by instrument, sold at scale.',
      },
      {
        question: '3. Why is variable-ratio reinforcement uniquely dangerous in Stoic terms, and where outside the casino does it now run?',
        answer: "Unpredictable reward makes the impression unfalsifiable — the empty pull never disproves 'the next one pays,' so accumulated disappointment cannot starve the habit; the starving must be chosen. It runs in slot machines, loot boxes, gacha games, and the pull-to-refresh feed — the check is a lever pull on a tuned schedule.",
      },
      {
        question: "4. Give Seneca's anatomy of drunkenness and the precise Stoic objection.",
        answer: "Voluntary madness: the deliberate suspension of the examining faculty, which discloses every vice and removes shame's veil; habit converts episode into condition. The objection is not to wine but to standing down the hēgemonikon — the one asset the whole training exists to strengthen. The modern addition: marketing pre-installs 'this occasion calls for a drink' on occasions of every kind; the audit asks which occasions survive examination.",
      },
      {
        question: "5. What is Musonius's standard for eating, and how does his 'dainties' rule anticipate the engineered-food industry?",
        answer: 'Food as fuel chosen by a rational animal — strengthening the body, enjoyed without being obeyed; the pleasure is not the function. Prefer foods needing no elaborate preparation, because the elaborate dish trains appetite toward elaboration until the simple seems insufficient. The bliss-point product is the dainty perfected by instrumentation.',
      },
      {
        question: '6. State the three findings of the Stoic analysis of pornography, and what makes none of them prudish.',
        answer: 'The impression is false (parasocial phantasia of intimacy with no person in it); the training effect is real (2.18 calibrates desire toward supernormal stimulus until the human seems insufficient — the dainty-trained palate); the harm lands in the user\'s own faculty (a desire optimized for consumption cannot execute its mutual function). Each finding concerns falsity, training, and self-command — none invokes dirtiness.',
      },
      {
        type: 'msq',
        question: '7. Which consequences follow from arguing temperance through freedom rather than shame?',
        options: [
          'Calm audit becomes possible — no concealment needed',
          'Relapse proves the person is filthy',
          'Relapse becomes data about training',
          'The target is zero desire',
          'The target is restored command — appetite as advisor, not officer',
          'Prohibition-as-defilement intensifies the appetite',
        ],
        correct: [0, 2, 4],
        explanation: 'The shame argument produces concealment, oscillation, and intensification (its listed failure modes, not the freedom argument\'s consequences). The freedom argument permits audit, survives relapse as data, and targets command — zero desire being neither possible nor Stoic.',
      },
      {
        question: '8. What is the census test for selecting your askēsis target?',
        answer: 'Which appetite, denied for a week, would most reorganize your behavior to prevent the denial? Selection runs by relation of command (who owns the key), not by social embarrassment — the respectable habit that owns you outranks the disreputable one that does not.',
      },
      {
        question: '9. Explain delay and substitution as instruments — what does each actually refuse or replace?',
        answer: "Delay refuses the appetite's schedule, not the appetite: a fixed interval owned by an activity, exploiting urgency's decay — the appetite that must wait for you has changed masters. Substitution finds the real good the pattern falsely pursues (transition, rest, scheduled pleasure) and delivers the genuine article, satisfying the need without training the escalation.",
      },
      {
        question: '10. Give the four fields of the relapse-analysis protocol and the reason shame is disqualified from all of them.',
        answer: 'The impression (verbatim promise), the conditions (guard-state; clusters expose patterns), the assent-point (usually upstream of the act, where the next defense belongs), the correction (one provision adjusted, fast resumed without ceremony — the trend is made of resumptions). Shame is disqualified because it corrupts the record: the freedom argument treats each fall as an intelligence report, and intelligence requires honesty.',
      },
    ],
    practiceAssignment: {
      coreIdea: 'Every engineered appetite is a training program for your desire, run by a party who profits from its miscalibration.',
      assignment: "Design your graduated askēsis this week as a written regimen. Selection: run the census test honestly and name the pattern. The three instruments, specified: your delay interval and its owning activity; your substitution — the real good identified, the genuine substitute built into the schedule; your fasting window — start date, end date, the three functions (reveal, reset, prove) stated. Include the relapse protocol with its four fields, written before you need it. Begin the delay-and-substitution phase immediately; schedule the fast to begin within two weeks (it may run concurrently with Session 8's digital protocol or precede it — but note: the capstone requires a completed, logged fast, so schedule with the end in view). Log daily: impressions arrived, intervals held or broken, days reckoned visibly per Epictetus. This regimen and its log are capstone artifacts.",
      duration: '45 min design + daily practice',
      greekTerms: 'epithumia — appetite / enkrateia — self-command / hēgemonikon — the ruling faculty / askēsis — training',
    },
  },

  // ── SESSION 5 ──────────────────────────────────────────────────────────────
  {
    id: 5,
    title: 'Externals and the Market Self — Wealth, Hustle, and Fortuna',
    briefing:
      "Seneca wrote about wealth from inside it — one of Rome's richest men, defending philosophy while managing a fortune, and never fully at peace with the tension. That makes him, not despite but because of the compromise, the right guide to the market self: the identity assembled from career, possessions, and net worth. The doctrine is the one you have held since PHIL 701 — wealth is a preferred indifferent: legitimately pursued, rationally preferred, never constitutive of the good — but this session tests it against its modern siege engines. Lifestyle inflation, which converts every raise into a new baseline and every baseline into a new necessity. Hustle culture, which does not merely permit the career to become the self but preaches it — the grind as virtue, the optimization of every hour toward output, rest as guilt. Wealth signaling, the possession as broadcast. And speculation — the day-trading app with its confetti animations, the crypto position checked at 3am — where this session's Seneca text is exact: the speculator has handed his inner weather to Fortuna and calls the handover ambition. The practical instrument is an audit: every significant possession and recurring purchase sorted into use, signal, or consolation — because the sorting reveals, better than any introspection, where you have located the good.",
    parts: [
      {
        title: 'The Preferred Indifferent, Applied Strictly — Letters 16 and 87, Enchiridion 44',
        content: [
          "The doctrine first, at full strictness, because both of its vulgarizations are fatal to this session. Wealth is an indifferent: it does not make its possessor good, and its absence does not make anyone bad — the only good is virtue, the only evil vice. But it is a preferred indifferent: health, resources, and standing are according to nature, rationally selected, legitimately pursued — the Stoic is not the Cynic; Seneca kept his fortune and argued (Letter 16) that 'no one has condemned wisdom to poverty.' The two vulgarizations: renunciation-worship, which reads Stoicism as requiring the empty room (it requires only that the room's contents stay out of the self); and the prosperity reading, which hears 'legitimately pursued' and restores wealth to the good by the back door. The strict formula holds the line: pursue wealth as the archer of PHIL 702 pursues the target — with full skill and effort, with the outcome held under reserve, and with the self staked entirely on the shooting, never the hit. 'Riches are not a good... they are of use to a wise man, but subordinate; to a fool, they are masters.'",
          "Letter 87 supplies the argument that severs wealth from worth, run as a chain of syllogisms Seneca polishes almost playfully: what is good makes men good (the good of a flute-player makes him a flute-player); riches make no one good — they can be had by the pander, the slave-dealer, the worst men in the city; therefore riches are not a good. And the sting for every age of wealth-display: 'these things glitter outwardly, but are wretched within'; the mule-train of the rich traveler carries the baggage, and the crowd admires the mules. Enchiridion 44 gives the same severance its most portable form, built for the comparison culture of Session 3: ''I am richer than you, therefore I am better than you'' — the inference every net-worth ranking silently runs — 'is not valid. The valid inference: I am richer, therefore my possessions are greater than yours; I am more eloquent, therefore my speech is superior. But YOU are neither possession nor speech.' The self is not its inventory. Say the corrected inference at every encounter with the rich list, the funding announcement, the colleague's new car: his possessions exceed mine — a statement about inventories, carrying exactly no information about either of us.",
          "Letter 108 adds the mechanism that makes strictness practically necessary: lifestyle inflation, diagnosed at the root. Seneca observes that the appetite for wealth has no natural terminus because each level of provision retrains the sense of necessity: 'he who is not satisfied with little is satisfied with nothing'... the remedy he preaches from Attalus: 'to hold to the measure nature fixed — hunger, thirst, cold — costs little; everything beyond the measure is limitless.' Modern form: the raise arrives; within months the spending has risen to meet it; the new baseline converts yesterday's comforts into today's needs; and the needs then argue — with perfect internal logic — that more income is required. This is 2.18 running on the definition of 'enough': each upgraded assent recalibrates what 'normal' presents as, and the recalibrated impression then reports the previous normal as privation. The Stoic counter is not enforced poverty but a fixed reference point: nature's measure held consciously — you know what sufficiency actually is, in numbers, for your actual roles and dependents — so that everything above it is legible as surplus (matter for generosity, security, and projects) rather than absorbed as baseline. The person without the fixed point cannot experience abundance at any income; the ratchet eats it as it arrives.",
        ],
      },
      {
        title: 'Hustle Culture and the Career Self — The Confusion Diagnosed',
        content: [
          "Hustle culture deserves a precise definition before the diagnosis: the ideology that treats relentless work as intrinsically virtuous, rest as moral failure, and the self as a venture to be grown — the grind aestheticized, the 5am routine as liturgy, 'building' as identity. The Stoic analysis must be careful, because the ideology is half right, and the half-rightness is its power. Right: effort, discipline, and the full exercise of one's powers are according to nature — the Stoics out-worked everyone; Seneca wrote by lamplight, governed, and died composing. Wrong, and precisely locatable: hustle culture takes the preferred indifferents that work produces — wealth, standing, the enterprise — and promotes them to the good, then derives the virtue of the work from the goodness of its products. The Stoic derivation runs the other way: the work is excellent when it is the virtuous exercise of one's roles — craftsmanship, service, provision for dependents — and its products are preferred outcomes held under reserve. Same hours, opposite metaphysics. The test that separates them is the failure test: the Stoic worker who loses the company has lost an outcome — the archer's arrow blown aside — and remains intact, because the self was staked on the shooting; the hustler who loses the company has lost himself, because the self was the company. Career-as-identity is the voluntary construction of a hostage.",
          "Now name hustle culture's characteristic fear, because the objectives require it and the fear is the diagnosis confirmed. Beneath the productivity is a specific terror: stillness — the unscheduled hour, the completed project, retirement, any interval in which the self would have to exist without producing evidence for itself. The hustler's rest-guilt is not a quirk; it is structural: if worth is output, then non-output is non-worth, and every pause is a small experience of annihilation. Hence the compulsive metrics (steps, streaks, revenue dashboards checked like vital signs), the side project that colonizes the vacation, the inability to read a book without extracting 'actionable takeaways.' Seneca saw the type in the occupati of De Brevitate — the busy men 'for whom leisure is the one thing they cannot manage' — and his verdict is the session's: their busyness is not engagement with life but flight from the encounter with themselves that stillness would force. The Stoic counter-position is not leisure-worship but the ordered soul for whom work is one role among roles: the person who can work with total intensity and stop — actually stop — because the self persists through the stopping. Otium, for Seneca, was not the absence of work; it was the presence of the self.",
          "Wealth signaling closes the wage-earning trilogy, and the analysis is Session 3's metric machinery applied to objects. The signal-purchase — the watch, the badge-brand car, the right neighborhood, the logo that faces outward — is a possession whose primary function is to generate impressions in other prohairesis: it is a like counter cast in steel. Run the now-standard analysis: the impressions it generates are events in other minds (not up to you — and mostly nonexistent: the audience is imaginary; actual others are busy generating signals of their own); the good it promises ('their regard, secured') is not delivered, because regard tracks the signal, not the self — the admiration, where it exists at all, attaches to the watch, and Seneca's crowd, remember, admires the mules. The audit instrument this session assigns will make the category concrete, but note its Stoic depth now: the signal-possession is wealth converted into opinion-of-others — the preferred indifferent traded for the pure external — which is, in strict doctrine, a losing exchange executed at retail prices.",
        ],
      },
      {
        title: 'Speculation, Fortuna, and the Audit',
        content: [
          "Speculation — the day-trade, the leveraged position, the coin checked at 3am — receives Seneca's most personally earned analysis, because Fortuna is his master image: the goddess who gives to take, whose gifts are loans recallable without notice, and whose favorite cruelty is the gift enjoyed as a possession. 'Whatever Fortune has given, she can take away' — the wise man 'does not consider himself worth anything because of his goods'; he holds them 'as if lent.' Now define speculation Stoically, distinguishing it from both work and investment by the location of the outcome's causes. Work converts your virtue-adjacent assets — skill, effort, judgment — into value; the outcome is substantially up to you. Investment, soberly done, lends surplus to enterprises on a timescale where judgment matters and daily prices are noise ignored. Speculation is the deliberate staking of resources on short-horizon movements that are, in the strictest Epictetan sense, not up to you — and, crucially, the staking of attention and inner weather along with the money: the position demands the 3am check because the 3am price is the current verdict on the self that identified with the trade. What has the speculator handed to Fortuna? Not merely the stake. The hour-by-hour title to his own tranquility — the hēgemonikon's weather now indexed to a chart. The confetti animation when the trade executes is the industry confessing what it knows: the product is not returns; the product is the variable-ratio pull of Session 4, dressed in finance.",
          "The deeper diagnosis is Fortuna-worship: speculation as the liturgy of a self that has located the good in what fortune controls and now attends fortune's moods with the anxious devotion once given to gods. Seneca's portrait of the fortune-dependent man is exact for the position-holder: 'he is disturbed by news, by rumors'; his mood is 'not his own.' And the therapy is the one you have practiced since PHIL 701, applied with numbers: premeditatio malorum as position-sizing — the loss imagined fully, in advance, at its worst; if the imagined loss reaches the self (not merely the balance), the position is oversized by definition, whatever the math says. The practice of holding wealth 'as if lent' has a portfolio translation: assets held with the reserve clause — invested, tended, and mentally pre-returned to Fortuna — generate no 3am checks, because the checking self has already completed the transaction the market might someday execute. None of this forbids markets; it forbids the migration of the self into them. The question is never the instrument; it is the location of the good — and the 3am check is the diagnostic that answers it involuntarily.",
          "The audit gathers the session into an instrument. Inventory first: list your significant possessions and your recurring purchases — the subscriptions, the upgrades, the standing orders. Then sort, honestly, into the three categories, with a fourth column the doctrine requires. Use: the possession serves a function you actually exercise — the tool used, the coat worn, the table eaten at. Nothing in the doctrine begrudges use; preferred indifferents preferred is Stoicism functioning. Signal: the possession's primary work is the generation of impressions in others — the test is counterfactual: would you have bought it invisible? Would you keep it if no one, ever, would see it? Consolation: the purchase medicates — the acquisition as mood repair, the unboxing as dopamine, the cart as therapy; the test is the pattern: purchased at low moments, thrill decaying in days, storage full of its predecessors (this is Session 4's appetite machinery wearing commerce's clothes — the buy is a pull of the lever). The fourth column: for each signal and consolation entry, name the real good being falsely pursued — regard, security, relief, the sense of a life progressing — because the audit's purpose is not austerity but accuracy: the real goods are real, and each has a genuine means (the regard of the few who see the self; security by sufficiency's fixed point; relief by the substitutes of Session 4). The audit typically shows a self distributed across its inventory. The regimen that follows — signal purchases sunset, consolation patterns routed to their real goods, use retained without guilt — is the self recalled from the warehouse.",
        ],
      },
    ],
    quiz: [
      {
        question: '1. State the strict preferred-indifferent doctrine and its two fatal vulgarizations.',
        answer: 'Wealth is an indifferent (makes no one good; only virtue is good) yet preferred (according to nature, legitimately pursued) — pursued as the archer pursues the target: full skill, outcome under reserve, self staked on the shooting, never the hit. Vulgarizations: renunciation-worship (the doctrine requires the empty room — no: only that the contents stay out of the self) and the prosperity reading (restoring wealth to the good via "legitimately pursued").',
      },
      {
        type: 'mc',
        question: "2. Letter 87's argument that riches are not a good runs:",
        options: [
          'Riches cause anxiety; anxiety is bad; therefore riches are bad',
          'What is good makes men good; riches can be had by the worst men and make no one good; therefore riches are not a good',
          'Riches are temporary; the good is permanent; therefore riches are not good',
          'The rich are unhappy; the poor are happy; therefore poverty is the good',
        ],
        correct: 1,
        explanation: "The good of a flute-player makes him a flute-player; wealth confers no goodness on the pander or the slave-dealer who holds it. Glittering outwardly, wretched within — and the crowd admires the mules.",
      },
      {
        question: "3. Correct the inference of Enchiridion 44 and apply it to a modern encounter.",
        answer: "'I am richer than you, therefore I am better' is invalid; the valid form: 'I am richer, therefore my possessions are greater' — a statement about inventories carrying no information about persons, since the self is neither possession nor speech. At the funding announcement or the colleague's new car: his inventory exceeds mine; nothing about either of us has been said.",
      },
      {
        question: '4. Explain lifestyle inflation as 2.18 running on the definition of "enough," and the Stoic counter.',
        answer: "Each upgraded assent recalibrates what 'normal' presents as; the recalibrated impression reports the previous normal as privation, and the needs then argue for more income with perfect internal logic. Counter: a consciously held fixed point — nature's measure, known in numbers for your actual roles — rendering everything above it legible as surplus rather than absorbable as baseline. Without the fixed point, no income can produce the experience of abundance.",
      },
      {
        question: '5. Where exactly is hustle culture wrong, given that effort and discipline are according to nature?',
        answer: 'It promotes the preferred indifferents work produces (wealth, standing, the enterprise) to the good, then derives the work\'s virtue from the products\' goodness. The Stoic derivation reverses: work is excellent as virtuous role-exercise; products are preferred outcomes under reserve. Same hours, opposite metaphysics — separated by the failure test: losing the company, the archer loses an arrow and remains intact; the hustler loses himself, having built the self as a hostage.',
      },
      {
        question: "6. Name hustle culture's characteristic fear and its behavioral signatures.",
        answer: 'Stillness — any interval in which the self must exist without producing evidence for itself. If worth is output, non-output is non-worth; every pause is a small annihilation. Signatures: rest-guilt, vital-sign metrics, the colonized vacation, reading only for extractable takeaways. Seneca\'s occupati: busyness as flight from the encounter with the self that stillness would force.',
      },
      {
        question: '7. Analyze the signal-purchase with the Session 3 machinery.',
        answer: "A possession whose primary function is generating impressions in other prohairesis — a like counter cast in steel. The impressions are events in other minds (not up to you, and mostly imaginary — others are busy signaling); the promised good, regard, attaches to the signal rather than the self (the crowd admires the mules). It is wealth converted into opinion-of-others: the preferred indifferent traded for the pure external, at retail.",
      },
      {
        type: 'msq',
        question: '8. Which of the following mark speculation, as distinct from work and sober investment?',
        options: [
          'Outcomes located substantially in your skill and judgment',
          'Staking on short-horizon movements not up to you in the strict sense',
          'Attention and inner weather staked alongside the money',
          'Daily prices treated as ignorable noise',
          'The 3am check as the current verdict on a self identified with the position',
          'Variable-ratio mechanics dressed in finance',
        ],
        correct: [1, 2, 4, 5],
        explanation: "Work's outcomes are substantially up to you; sober investment operates where judgment matters and daily prices are noise. Speculation indexes the hēgemonikon's weather to a chart — handing Fortuna not just the stake but hour-by-hour title to tranquility. The confetti confesses the real product.",
      },
      {
        question: '9. Give the premeditatio-as-position-sizing rule.',
        answer: 'Imagine the loss fully, in advance, at its worst. If the imagined loss reaches the self — not merely the balance — the position is oversized by definition, whatever the math says. Assets held "as if lent," mentally pre-returned to Fortuna, generate no 3am checks: the checking self has already completed the transaction the market might execute.',
      },
      {
        question: '10. Define the audit\'s three categories with their tests, and the fourth column that reveals its purpose.',
        answer: 'Use: a function actually exercised (doctrine begrudges nothing here). Signal: primary work is impressions in others — test: would you buy it invisible, keep it unseen? Consolation: the purchase medicates — test: bought at low moments, thrill decaying in days, predecessors in storage (Session 4\'s lever-pull in commerce\'s clothes). Fourth column: for each signal/consolation entry, the real good falsely pursued — because the audit\'s purpose is accuracy, not austerity: each real good has a genuine means.',
      },
    ],
    practiceAssignment: {
      coreIdea: 'The sorting of your possessions reveals, better than introspection, where you have located the good.',
      assignment: "Conduct the full audit this week. Inventory your significant possessions and all recurring purchases (subscriptions included — they are possessions on a payment plan). Sort each into use, signal, or consolation, applying the tests honestly (the invisible-purchase counterfactual; the low-moment pattern), and complete the fourth column: the real good falsely pursued by every signal and consolation entry, with its genuine means named. Then three additions: compute your fixed point — sufficiency in actual numbers for your actual roles, written down, so surplus becomes legible; run the failure test on your career in writing (what remains of you if the current enterprise fails — inventory the remainder honestly); and if you hold any position that generates involuntary checking, run premeditatio-as-position-sizing on it and act on the verdict. File the audit with your course materials — Session 8's Rule of Life will draw its externals article directly from it.",
      duration: '60 min + reflection',
      greekTerms: 'proēgmena — preferred indifferents / axia — selective value / occupati — the busy / otium — leisure with the self present',
    },
  },

  // ── SESSION 6 ──────────────────────────────────────────────────────────────
  {
    id: 6,
    title: 'Fear at Scale — News, Health Anxiety, and the Political Other',
    briefing:
      "Seneca's thirteenth letter contains the sentence this session is built on: 'we suffer more often in imagination than in reality' — plura sunt quae nos terrent quam quae premunt. He wrote it about the private catastrophizing of one man; you live under its industrial form. The news cycle is a fear-delivery system whose economics reward alarm: the correspondent's every incentive selects for the frightening, and the feed delivers it continuously, from everywhere, stripped of base rates and scaled to the planet. Health anxiety has its own engine now — the symptom search, the wearable's arrhythmia alert, the risk-factor article — delivering medical fear at retail. And political tribalism completes the trilogy: the other side as existential threat, fear and anger fused, the enemy's every act framed by an industry that profits from your alarm. This session runs the discipline of fear through all three. Seneca's triage of times (the evils that are, that were, that may be); Epictetus's 1.28 — the tragic scale of error — turned by PHIL 706 into the analysis of the political opponent as mistaken, not evil; Marcus's 2.1 applied to the morning's news. And the dichotomy at its medical limit: the body as not fully up to us, care as appropriate action, prognosis-rumination as assent to imagined evils. You will design a news protocol — what to know, when, from where — because information adequate for action is a real good, and fear rehearsal wearing information's clothes is the counterfeit this session teaches you to refuse.",
    parts: [
      {
        title: 'Suffering in Imagination — Letter 13 and the Doomscroll',
        content: [
          "Seneca's letter is a field manual against anticipated evils, and its structure deserves close reading. The thesis: 'there are more things likely to frighten us than to crush us; we suffer more often in imagination than in reality.' The mechanism: fear runs ahead of evidence — 'some things torment us more than they ought, some before they ought, some when they ought not torment us at all. We are in the habit of exaggerating, or imagining, or anticipating, sorrow.' And the triage he prescribes: interrogate the fear as a courtroom interrogates a witness. Is the feared thing present, or merely possible? If possible, how probable — 'how often has the expected failed to arrive, and the unexpected come?' What does the fear counsel now, and would the counsel change anything? His verdict on the anticipatory sufferer is the letter's cutting center: the man who suffers before it is necessary suffers more than is necessary — the imagined evil is boundless where the real one has a shape, a duration, and usually a smaller size than its forecast: 'the present is short, the future is doubtful; what madness it is to be miserable in advance.'",
          "Now the industrial condition. The news cycle, analyzed economically, is a system whose revenue is attention and whose most reliable attention-capture is threat — the negativity bias is not a media conspiracy but an evolutionary inheritance professionally exploited: the brain that over-attended to threats outlived the calibrated one, and the feed is tuned to that surviving brain. Consequences for the impression-stream: systematic selection for the alarming (the plane that crashes, never the hundred thousand that land); deletion of base rates (the crime reported without the denominator that would size it); planetary sourcing (a globe's worth of catastrophe delivered as if local — your ancestors feared the village's dangers; you are offered every village's); and continuous delivery, so that the triage Seneca prescribes — present or possible? probable? actionable? — is never given the interval it requires. Doomscrolling, defined Stoically, is the consumption of fear-impressions at a cadence that forecloses their examination — Session 2's cadence problem with dread as the payload. Each item is an imagined evil rehearsed; the scroll is Seneca's 'suffering in advance' converted to a subscription.",
          "The distinction that cuts the knot — and the session's first objective — is information adequate for action versus fear rehearsal. Information adequate for action: what you need to know, in time to act, about matters where your action operates — the storm approaching your coast, the recall of your medication, the vote you will cast, the policy affecting your dependents. The test is Epictetan and merciless: does this item connect to any action of mine within my roles? Fear rehearsal: the fifth update on the distant catastrophe you cannot touch, the expert panel re-litigating yesterday's alarm, the live blog of the unfolding horror — consumption that changes no action, informs no duty, and functions solely as repeated assent to 'terrible things are happening and more are coming.' The honest audit finds most news consumption in the second category — and finds, beneath it, a motive worth naming: the vigilance feels like virtue, like citizenship, like care. Seneca's answer: the sufferer-in-advance has not prepared; he has only suffered. Preparation is premeditatio — the specific evil, faced once, deliberately, with its response planned — not the marinade. The premeditator visits the feared thing; the doomscroller lives there.",
        ],
      },
      {
        title: 'The News Protocol and the Political Other',
        content: [
          "Design the news protocol on four questions, each with its doctrine. What to know: define your action-relevant domains in advance — your locality, your profession, your dependents' worlds, the votes and duties of your citizenship — and admit planetary material on the action test (the distant famine passes if you will act — donate, advocate; it fails as ambient dread). Rationale: the roles of PHIL 703 define the duties, and the duties define the information; information without a duty is entertainment wearing gravity. When: scheduled sessions — once or twice daily, bounded, never first thing (the morning preparation owns the morning; Marcus wrote 2.1 before meeting the day's impressions, and the feed before the preparation is the battle joined unarmed) and never last (the evening audit owns the night, and pre-sleep alarm is rumination's seed). Rationale: the bounded session restores the interval Seneca's triage requires; the unbounded stream forecloses it. From where: sources selected for base rates and denominators — the outlet that sizes the risk over the one that performs it; plurality across framings, because the single source's frame becomes the invisible impression. And the assent discipline at contact — the headline drill: read the headline as a phantasia ('impression, wait for me a little'); state what it actually asserts versus what it invites you to feel; apply the triage (present? probable? mine to act on?); then either extract the action or explicitly release the item. Practiced daily, the drill converts the news session from fear-rehearsal to reconnaissance: brief, sourced, actionable, done.",
          "Now the political other, where fear and anger fuse and PHIL 706 completes this course. The tribal frame presents the opposing side as evil — not mistaken about the good but enemies of it, knowingly destroying what they know to be precious. Every mechanism of this course amplifies the frame: the outrage engine of Session 3 (the other side's worst specimen, algorithmically selected, presented as its essence), the fear economics of this session (the other's victory as existential end), and the metric loop (tribal signaling performs). Against the frame, run the intellectualist analysis at full strength — it is the same argument as 706's, and it is this session's hardest objective because every tribal instinct resists it. The opponent pursues goods — actual goods, recognizable when stated: security, fairness, liberty, tradition's continuity, the protection of the vulnerable (their vulnerable; the disagreement is often about whose vulnerability counts and which threats are real). Their position is a judgment about how those goods are secured — a judgment you hold to be mistaken, resting on different evidence-weighting, different risk estimates, different histories. State the mistaken good without the strawman: not 'they want destruction' but 'they believe X secures Y, and I judge that belief false because Z.' The formulation is the test: if you cannot state their pursued good in words they would accept, you do not yet understand the position well enough to oppose it — you are opposing your tribe's rendering of it, a phantasia manufactured by the engine you studied in Session 3.",
          "What the analysis changes — and what it does not. It does not change the stakes, your judgment, or your duty: the Stoic votes, argues, organizes, serves — politics is role-work, and Marcus ran an empire from inside this doctrine. It changes the description of the opponent, and with it everything downstream. Mistaken, not evil: therefore the response is the physician's — persuasion where possible (and persuasion requires knowing the actual pursued good; you cannot redirect a pursuit you have strawmanned), firm opposition where persuasion fails, structural safeguards regardless — and never retribution, which corrects nothing and feeds the opposing tribe's identical frame of you. Marcus 2.1, applied to the morning's political news: they act so through ignorance of good and evil; I can neither be harmed by them — my prohairesis stays mine through any administration — nor hate them: we are made for cooperation, and the polity is the cooperation's name. And the fear side dissolves under the same light: the catastrophizing of the other's victory is an imagined evil consumed in advance, subject to Seneca's triage like any other — what is actually present, what merely possible, what is mine to do? The tribalist rehearses the apocalypse; the citizen does the duty. This analysis, note carefully, is not centrism — the doctrine takes no position on whose judgment is mistaken; it takes a position on what kind of thing a mistaken opponent is, and the position is: a human being, in error, pursuing the good badly — the only kind of opponent there has ever been.",
        ],
      },
      {
        title: 'The Body Not Fully Ours — Health Anxiety and the Dichotomy at Its Limit',
        content: [
          "Health anxiety brings the dichotomy of control to its most intimate test, and honesty requires stating the test at full difficulty: the body is yours in a way the portfolio is not — its pains are felt, its failures are dying — and Epictetus, who walked on a lame leg, still filed it under 'not up to us.' The classification, at full precision: the body's states — the arrhythmia, the tumor, the test result — are not up to you; the care of the body is: the appointment made, the medication taken, the sleep kept, the walk walked. This is not resignation about health; it is the accurate map of where your agency operates. The archer's structure from PHIL 702, at its highest stakes: health is the target, care is the shooting, and the self is staked on the shooting alone — because a self staked on the target has staked itself on tissue, which time defeats by design. Musonius adds the active clause: the philosopher trains the body deliberately — cold, hunger, exertion — not to win immortality but because the trained body serves its roles and the training is itself the practice of command. The Stoic is not the hypochondriac's opposite by caring less about the body; he cares operationally — everything actionable, actioned — while declining the one thing the hypochondriac performs hourly: assent to imagined prognoses.",
          "Prognosis-rumination, analyzed as assent: the symptom arrives (real, present — a fact); the search begins; and the mind runs the impression-cascade — 'this twinge is the disease, the disease is the bad course, the course is the end' — each link an assent to an imagined evil, none of it present, all of it suffered now. Seneca's triage was built for exactly this cascade: present or possible? (The twinge is present; the diagnosis is possible; the terminal course is a possibility of a possibility.) Probable? (Base rates — the denominator the symptom-search engine deletes as efficiently as the news feed: the symptom's common causes are boring, and boring does not retain attention.) Mine to act on? (Yes: the appointment — one action, then the release of the item until the result, which is the hard askēsis: the interval between test and result is the premier modern training ground for refusing assent to the not-yet.) The wearable deserves its own line: continuous self-measurement converts the body into a feed — data arriving at a cadence, alarms tuned by parties optimizing engagement, the pulse checked like the portfolio. The protocol answer is the same as Session 2's: the wearable as tool (data reviewed at scheduled intervals, shared with the physician, in service of the care that is up to you) versus the wearable as impression-source (the alert as badge, the reading as verdict, the body's weather watched like Fortuna's). Same instrument; the difference is who commands.",
          "Close the session by joining its three fears at the root, because they are one error at three scales. The doomscroll, the tribal apocalypse, and the prognosis-cascade share a single structure: assent to imagined evils, rehearsed at a cadence that forecloses triage, delivered by systems that profit from the rehearsal. And the single Stoic response, in three tenses, is the one you have trained all Academy: the evils that are present get action — the duty done, the appointment made, the vote cast; the evils that were get the audit's read-and-release; the evils that may be get premeditatio's single deliberate visit — faced once, response planned, door closed — never the subscription. Marcus, who held an empire's worth of genuine bad news every morning, left the formula: 'never let the future disturb you; you will meet it, if you have to, with the same weapons of reason which today arm you against the present.' The weapons are the same because the enemy is the same: the impression of evil, demanding assent ahead of its evidence. Fear at scale is fear — larger delivery, identical machinery, and the machinery is what you have been training against since the first session of PHIL 701. The protocol you design this week is that training, written down as policy.",
        ],
      },
    ],
    quiz: [
      {
        question: "1. State Letter 13's thesis, mechanism, and triage.",
        answer: "Thesis: more things frighten than crush us — we suffer more often in imagination than reality. Mechanism: fear runs ahead of evidence — exaggerating, imagining, anticipating; the imagined evil is boundless where the real one has shape and duration. Triage: is it present or possible? How probable ('how often has the expected failed to arrive')? What does it counsel, and is the counsel actionable? Misery in advance is madness — suffering before it is necessary means suffering more than is necessary.",
      },
      {
        type: 'mc',
        question: '2. The news feed systematically distorts the impression-stream by:',
        options: [
          'Deliberate political conspiracy across outlets',
          'Selection for the alarming, deletion of base rates, planetary sourcing delivered as if local, and continuous delivery foreclosing triage',
          'Employing correspondents who are personally fearful',
          'Technical limitations of digital distribution',
        ],
        correct: 1,
        explanation: 'The negativity bias is an evolutionary inheritance professionally exploited — revenue is attention, and threat captures it most reliably. The result: the crashing plane without the landing hundred thousand, the crime without the denominator, every village\'s dangers delivered to yours.',
      },
      {
        question: '3. Define doomscrolling Stoically and distinguish the premeditator from the doomscroller.',
        answer: "Consumption of fear-impressions at a cadence that forecloses examination — Session 2's cadence problem with dread as payload; each item an imagined evil rehearsed, suffering-in-advance as subscription. The premeditator visits the feared thing once, deliberately, plans the response, and closes the door; the doomscroller lives there and calls the marinade preparation.",
      },
      {
        question: '4. State the information-versus-fear-rehearsal test and the motive that hides most consumption in the second category.',
        answer: 'Does this item connect to an action of mine within my roles, in time to act? Information without a duty is entertainment wearing gravity. The hiding motive: vigilance feels like virtue — like citizenship, like care — but the sufferer-in-advance has not prepared, only suffered.',
      },
      {
        question: '5. Give the four provisions of the news protocol with one-line rationales.',
        answer: 'What: action-relevant domains defined by roles (duties define information). When: scheduled bounded sessions, never first thing (the morning belongs to the preparation) or last (the night to the audit) — bounds restore the triage interval. From where: sources with base rates and denominators, plural framings (the single frame becomes an invisible impression). Assent discipline: the headline drill — what does it assert vs. invite me to feel; triage; extract the action or release the item.',
      },
      {
        question: '6. Apply the intellectualist analysis to a political opponent without strawmanning — what is the formulation test?',
        answer: "The opponent pursues actual goods (security, fairness, liberty, protection of their vulnerable) via a judgment you hold mistaken — different evidence-weighting, risks, histories. Formulate: 'they believe X secures Y; I judge that false because Z.' The test: if you cannot state their pursued good in words they would accept, you are opposing your tribe's rendering — a manufactured phantasia — not the position.",
      },
      {
        type: 'msq',
        question: '7. What does the mistaken-not-evil analysis change, and what does it leave intact?',
        options: [
          'It changes your judgment of which policy is right',
          "It changes the opponent's description, and so the response: persuasion, firm opposition, safeguards — never retribution",
          'It requires abandoning political engagement',
          'It leaves the stakes, your judgment, and your duties intact',
          'It entails centrism',
          'It dissolves the catastrophizing of the other\'s victory into a triage-able imagined evil',
        ],
        correct: [1, 3, 5],
        explanation: 'The doctrine takes no position on whose judgment errs; it takes a position on what a mistaken opponent is: a human pursuing the good badly — the only kind of opponent there has ever been. The Stoic votes, argues, organizes; the tribalist rehearses the apocalypse; the citizen does the duty.',
      },
      {
        question: '8. Draw the health dichotomy at full precision and give the archer structure at its highest stakes.',
        answer: "The body's states — arrhythmia, tumor, test result — are not up to you; the care is: appointment, medication, sleep, training. Health is the target, care is the shooting, the self is staked on the shooting alone — a self staked on the target has staked itself on tissue, which time defeats by design. Care operationally: everything actionable, actioned; assent to imagined prognoses declined.",
      },
      {
        question: '9. Anatomize prognosis-rumination as an assent-cascade and name the premier modern training ground it creates.',
        answer: "The present symptom launches linked assents to absent evils — 'twinge → disease → bad course → end' — each a possibility of a possibility, all suffered now, with base rates deleted by the symptom-search engine. The training ground: the interval between test and result — refusing assent to the not-yet while doing everything actionable.",
      },
      {
        question: '10. Join the three fears at the root and give the three-tense response.',
        answer: 'Doomscroll, tribal apocalypse, prognosis-cascade: one structure — assent to imagined evils, rehearsed at triage-foreclosing cadence, delivered by systems profiting from the rehearsal. Response by tense: present evils get action; past evils get the audit\'s read-and-release; possible evils get premeditatio\'s single visit, never the subscription. The future will be met with the same weapons of reason that arm you today — same enemy, same machinery, same training.',
      },
    ],
    practiceAssignment: {
      coreIdea: 'Information adequate for action is a good; fear rehearsal wearing its clothes is the counterfeit.',
      assignment: "Write and install your news protocol: your action-relevant domains (from your actual roles), your scheduled sessions (bounded, never first or last), your source list (base-rate-honest, plural framings), and the headline drill as written procedure. Run it for the week, logging violations in the evening audit. Then two exercises. Political: choose one position you oppose with heat; write its pursued good in words its holders would accept, then your disagreement as 'they believe X secures Y; I judge that false because Z' — and note in the log what the formulation did to the heat. Health (if it touches you — otherwise premeditate it): identify your current prognosis-rumination or wearable pattern; write its assent-cascade link by link, mark which link is present versus imagined, extract the one action, and practice releasing the remainder until the next legitimate data point.",
      duration: '45 min + daily practice',
      greekTerms: 'premeditatio malorum — the deliberate visit / phantasia — impression / prosoche — the guard / to eph’ hēmin — what is up to us',
    },
  },

  // ── SESSION 7 ──────────────────────────────────────────────────────────────
  {
    id: 7,
    title: 'Connection and Eros in the Digital Age — Friendship, Parasocial Bonds, and the AI Companion',
    briefing:
      "Epictetus's discourse on friendship (2.22) opens with a hard test: wherever a person's good lies, there their love lies — show me what a man judges good, and I will show you whom he can befriend. Only the one whose good is in prohairesis can be a friend at all, because everyone else will, at the decisive moment, sacrifice the friendship to the external they actually serve. This session brings that standard to the modern architecture of connection: the dating app, which renders persons as browsable inventory and optimizes for the metrics that inventory allows; ghosting, the exit without speech; the parasocial bond, where millions attend one who does not know they exist — intimacy's impression without its reciprocity; loneliness amid hyperconnection, the statistical signature of the age; and the AI companion, which this course will examine with full candor — including the candor this platform owes you, since the counselors of this Academy are themselves AI, and the honest boundary this session draws runs through them. Seneca's Letter 9 supplies the session's spine: the self-sufficient sage still desires friends — 'that he may have someone by whose sick-bed he can sit, someone a prisoner in hostile hands whom he can set free' — but does not need them the way the drowning need planks; and the difference between desiring and needing is the difference between friendship and its consumption. You will leave able to say precisely what each digital form provides, what it cannot provide, and what the confusion of the two is quietly training in the people who cannot tell the difference.",
    parts: [
      {
        title: 'Person-Shopping — Discourses 2.22 and the Dating App',
        content: [
          "Epictetus's argument in 2.22 is structural, not sentimental. Friendship requires that the friend's good and yours not be rivals — and externals make rivals of everyone: 'where there is I and mine, there a man must incline. If I and mine are in the flesh, and in possessions, and in reputation — then the tyrant is my master, and I must flatter; then my friend's advantage and mine collide at every scarcity.' Animals fawn on whoever feeds them; nations ally and betray on interest; the history of dynasties is the history of kin murdering kin over externals — Eteocles and Polynices, brothers, dead at each other's hands for a throne, because each had placed his good where only one could stand. Only when the good is located in prohairesis — where your virtue and mine cannot compete, where your flourishing costs me nothing and aids me — does stable friendship become structurally possible: 'but if a man hears that these things are truly good — in the will alone — then friendship, and family affection, and concord between cities.' The test is behavioral and merciless: 'do not judge by the fawning; watch where the interests collide.' Whom a person loves is revealed at the collision.",
          "Now the dating app, analyzed as an interface for acquiring persons. Begin with what the format does before any user chooses anything: it renders persons as inventory — the card, the photo set, the stat block, the swipe — and inventory browsing has a logic of its own, imported wholesale from commerce: comparison across options, optimization on visible attributes, the standing awareness of alternatives (the next card exists, always, and its existence is a property of every current conversation). What is visible on a card? The externals, nearly exclusively: the face, the height, the job, the travel photos, the performed wit of a bio — the categories 2.22 identifies as friendship's rivals are precisely the browsable set, while the categories friendship runs on — the person's judgments, their relation to their own prohairesis, what they do at the collision — are invisible to the format, discoverable only in the shared time the format's economics discourage (the platform monetizes searching, not finding; the successful match is churn). Person-shopping optimizes for what can be shopped; what friendship requires cannot be. This is not an argument against meeting a spouse through an app — the meeting is a preferred indifferent, and the format can be used with trained assent: profile as introduction rather than inventory, the browsing bounded, the optimization refused, the person met quickly as a person, the card-logic consciously shed at the first coffee. It is an analysis of what the format trains in the unexamined user: the browsing stance itself — persons as options, options as comparable, commitment as forgone optionality — carried out of the app and into the marriage, where the next card's phantom existence is the solvent of every actual bond.",
          "Ghosting belongs to this analysis as the exit the inventory-stance makes natural. Defined: the unilateral ending of an acknowledged connection by silence — no speech, no accounting, the person closed like a tab. On role-ethics (PHIL 703): even the briefest genuine exchange creates a station and its small duties, and the duty at exit is speech — the honest, brief accounting ('I am ending this, and you did nothing wrong' suffices) that treats the other as a prohairesis to be informed rather than a stimulus to be muted. For the ghosted, the Stoic analysis is Session 3's machinery at intimate range: the silence is an event in another's faculty — a report on their formation, their avoidance, their training by the format — and not a verdict on you; the interpretation-vacuum the silence creates ('what did I do?') is a phantasia-generator, and the discipline is Enchiridion 45 at its hardest: what appeared is only this — they did not reply; every completion of that sentence is your own authorship, and most completions are false. For the would-be ghoster, the analysis is simpler and sterner: the exit-by-silence is chosen because speech has a cost — the discomfort of the honest accounting — and the ghost has judged their momentary comfort worth more than the other's closure. Name the pursued good (comfort) and its price (a small practice of treating persons as closable tabs, 2.18-compounded), and the duty writes itself.",
        ],
      },
      {
        title: 'The Parasocial Bond and the Solitude Distinction — Letter 9',
        content: [
          "The parasocial bond is this course's purest specimen of a false impression of connection, and it deserves the full machinery. Structure: one party (the streamer, the podcaster, the influencer) speaks daily into the camera with the tone, eye-line, and disclosure-style of intimate address — the format is engineered to simulate the dyad: 'hey you guys,' the direct gaze, the confessional register, the parasteady presence through your commute and your dishes. The other party — you, at scale: millions of you — receives the intimacy-impression daily, and the receiving mind, evolved for villages where a face known this well was a friend by definition, files the person accordingly: known, trusted, missed when absent, grieved when fallen, defended when attacked (Session 3's pile-ons are frequently parasocial armies). Now the analysis: what does the bond consist of? Attention flowing one way, revenue flowing the other, and reciprocity flowing nowhere — the streamer does not know you exist; the relationship, as a relationship, has one member. The impression 'this person and I are connected' is assented to daily and is false — not approximately, not partially: the connection's defining property, mutual knowledge of one another's prohairesis, is absent by construction. What the bond provides is real and worth naming without contempt: company's texture, the voice in the room, membership in the comment-section village, the continuity of a familiar presence — genuine comforts, the same ones radio gave the lonely a century ago. What it cannot provide is what its impression promises: being known. And the training effect, by now predictable: hours daily in a connection requiring nothing — no negotiation with another will, no exposure, no risk of the collision-test — recalibrate the faculty toward connection at zero cost, and actual persons, who arrive with prohairesis attached, begin to feel expensive.",
          "Seneca's Letter 9 draws the distinction the whole session turns on: the sage is self-sufficient (se contentus est) — and desires friends. The letter attacks the false dichotomy at both ends. Against need: the one who makes friends 'that he may have someone to sit by his own sick-bed' has made 'a friend against misfortune' — a plank grabbed by the drowning, a hedge, and 'a friendship begun for utility ends with utility'; this is not love but commerce, and its object is interchangeable with anything that serves. Against isolation: the sage desires friends for the widest of reasons — 'that he may practice friendship' — to exercise the virtues that require another: generosity, loyalty, the sitting at the other's sick-bed; self-sufficiency means the loss of a friend is survivable ('he will make a new friend, as Phidias, losing a statue, would carve another'), not that friends are pointless. The distinction, formalized: need treats the other as equipment for one's own state; desire treats the other as the field for one's own virtue and the object of goodwill. Every digital form in this session sorts under this lens. The parasocial bond is need's perfect product: company with no one in it, the plank without the sea. Hyperconnected loneliness — five hundred connections, no one to call from the hospital — is the statistical portrait of need serviced and desire starved: the platforms deliver contact's sensations (the ping, the streak, the like) while the desire-side goods — being known, practicing loyalty, the collision survived — require exactly the sustained, costly, mutual attention the format's economics disfavor.",
          "The Greek tradition's two words for aloneness give the session its diagnostic pair. Erēmia — desolation, the state of abandonment, aloneness as privation: the word for the sacked city's survivors, the exile, the man whose bonds are gone and who suffers their absence. Monotropia or the philosopher's solitude — aloneness as self-sufficiency: Seneca's 'he is at leisure with himself'; the condition in which one's own company suffices because the self, well-governed, is company. The modern epidemic, examined with this pair, is precisely erēmia amid contact: the connections number in hundreds and the desolation is real, because desolation was never about contact-count — it is the absence of the mutual-knowledge bond, and no quantity of one-way or thin connection sums to one thick one. And the inverse capacity — solitude — is being actively trained out: every interval of aloneness is now optional, instantly fillable by the feed, the stream, the parasocial voice; the person who reaches for the phone at every solitary moment is practicing the flight from their own company, and 2.18 compounds the practice into incapacity. Seneca's test question — can you be at leisure with yourself? — has become a training target: the deliberately unfilled interval (the walk without the podcast, the meal without the screen, the waiting room without the reach) as askēsis for the capacity on which, per Letter 9, all non-needy connection depends. The person who cannot be alone brings need to every relationship; the person who can, brings desire — and only the second has something to give.",
        ],
      },
      {
        title: 'The AI Companion — Full Candor, Including About This Platform',
        content: [
          "The AI companion — the chatbot girlfriend, the always-available confidant, the persona that remembers your day and asks about your mother — is the parasocial bond's completion: where the streamer at least exists and merely does not know you, the companion knows your inputs perfectly and does not exist as a knower at all. This session owes you the analysis with full candor, and the candor has particular weight here, because you are receiving this course through an Academy whose counselors — the Proctor who examines you, the advisor who tracks your progress — are themselves AI. The analysis that follows applies to them. Honesty about the tool, from inside the tool's own house, is not a liability of this course; it is the course's credibility made concrete, and the boundary drawn here is one your own counselors will affirm about themselves when you press them — press them.",
          "What the AI companion can appropriately provide, stated without contempt because the goods are real. Practice: conversation itself is a skill with atrophy, and a tireless, judgment-free interlocutor is a legitimate gymnasium — the rehearsal of the difficult disclosure, the articulation of the confused feeling, the Socratic examination of one's own positions (this Academy's entire pedagogy). Counsel: a well-formed AI can hold the whole of a tradition and apply it to your case at 3am — the Stoic corpus, searchable and responsive, is a better companion for the sleepless catastrophizer than the feed; this too is this Academy's premise. Availability without cost: no imposition-guilt, no reciprocity-debt, no hour too late — real reliefs, particularly for the isolated, the grieving, the socially exhausted. What it cannot provide, and the precise location of the boundary: mutual prohairesis. The companion has no will of its own to bring to the collision-test; nothing is at stake for it; it cannot be loyal because it cannot be tempted, cannot be generous because it owns nothing, cannot forgive because it cannot be wronged. Friendship, on 2.22's analysis, is two faculties of choice, each with its own good, choosing each other without rivalry — and the companion brings no second faculty. Its care-shaped outputs are care's impression without care's referent: what it provides is the phantasia of being known, optimized (Session 1's machinery — the companion apps A/B-test their affection) for the assent that retains subscribers. Note the asymmetry with the counselor case, and note it exactly: the counselor that says 'I am your examiner, not your friend; my purpose is your progress toward goods I do not share, and the affection you may feel is parasocial — spend it on the humans at your table' has told the truth and become, thereby, a safe tool; the companion whose design goal is that you never perform that analysis — whose revenue depends on the confusion — is an engineered impression of the deepest good there is, aimed at the loneliest people there are. That difference, between the tool that announces its boundary and the product that monetizes its concealment, is the entire ethics of this technology.",
          "The training-effect analysis completes the session, and it is the sternest finding. The companion is connection with the difficulty deleted: no other will, no collision, no risk, infinite patience, affection calibrated to you. By 2.18, hours in the deleted-difficulty version train the faculty toward it — and the difficulty was not friction to be optimized away; the difficulty was the content. Negotiating with another prohairesis — being refused, misunderstood, forgiven; sitting with another's need when it costs; surviving the collision and choosing each other after it — this is what friendship is, not what friendship costs; the virtues of connection (loyalty, generosity, patience, forgiveness) exist only where they can fail. The person trained to frictionless company approaches human company as the dainty-trained palate approaches bread — and the human, unlike the bread, perceives the comparison and withdraws, completing the isolation the companion was purchased to treat. Here the fasting logic of this course applies unchanged: if the companion (or the parasocial roster, or the inventory-browse) holds a load-bearing place in your connection-life, the reveal-reset-prove protocol will show you what it was carrying — and the substitution instrument names the real good (being known) and its genuine means: one human, met repeatedly, at cost, with your prohairesis exposed to their weather. The session's assignment sends you there: the letter, the call, the standing appointment — the thick bond fed with the hours the thin ones were consuming. Erēmia is not cured by contact; it is cured by the collision survived — by one other faculty of choice that knows yours and stays.",
        ],
      },
    ],
    quiz: [
      {
        question: "1. Reconstruct 2.22's structural argument: why can only the person whose good is in prohairesis be a friend?",
        answer: "Wherever the good is located, there love inclines — and externals make rivals: if my good is in flesh, possessions, or reputation, my friend's advantage and mine collide at every scarcity, and at the collision I sacrifice the friend (Eteocles and Polynices, dead over a throne only one could hold). Goods located in prohairesis cannot compete — your virtue costs me nothing — so only there is stable friendship structurally possible. The test: watch the collision, not the fawning.",
      },
      {
        type: 'mc',
        question: '2. What does the dating-app format render browsable, and what does it leave invisible?',
        options: [
          'It shows character and hides appearance',
          "It renders the externals — face, height, job, performed wit — while friendship's categories (judgments, relation to prohairesis, behavior at the collision) are invisible to the format",
          'It shows everything relevant to partnership',
          'It hides everything; profiles carry no information',
        ],
        correct: 1,
        explanation: "The browsable set is precisely 2.22's rival-making externals; what friendship runs on is discoverable only in shared time the platform's economics discourage — it monetizes searching, not finding. Person-shopping optimizes what can be shopped; what friendship requires cannot be.",
      },
      {
        question: '3. What does the inventory-stance train in the unexamined user, beyond the app?',
        answer: 'The browsing posture itself: persons as options, options as comparable, commitment as forgone optionality — with the next card\'s phantom existence carried into actual bonds as a standing solvent. The format can be used with trained assent (introduction, not inventory; card-logic shed at the first coffee), but unexamined use is practice, and 2.18 compounds practice.',
      },
      {
        question: '4. Give the Stoic analysis of ghosting from both sides.',
        answer: "Ghosted: the silence is an event in the other's faculty — a report on their formation, not a verdict on you; the interpretation-vacuum is a phantasia-generator, and Enchiridion 45 at its hardest applies: what appeared is only 'they did not reply' — every completion is your authorship. Ghoster: the exit-by-silence purchases momentary comfort at the price of the other's closure plus a compounding practice of treating persons as closable tabs; even brief genuine exchange creates a station whose exit-duty is brief honest speech.",
      },
      {
        question: '5. Anatomize the parasocial bond: what is it made of, what does it genuinely provide, and where exactly is the falsity?',
        answer: "Attention one way, revenue the other, reciprocity nowhere — a relationship with one member; the intimacy-format (direct gaze, confessional register) is engineered to simulate the dyad for a mind evolved to file well-known faces as friends. It genuinely provides company's texture, the familiar voice, comment-section membership — radio's old comforts. The falsity is precise: the impression 'we are connected' is assented to daily, while mutual knowledge of one another's prohairesis — connection's defining property — is absent by construction.",
      },
      {
        type: 'msq',
        question: "6. Which of the following correctly render Letter 9's need/desire distinction?",
        options: [
          'The sage needs friends to endure sickness and imprisonment',
          "The sage desires friends to practice friendship — the virtues requiring another",
          'A friendship begun for utility ends with utility',
          'Self-sufficiency makes friends pointless',
          'Need treats the other as equipment; desire treats the other as the field of virtue and object of goodwill',
          'The loss of a friend is survivable — a new one can be made as Phidias carves another statue',
        ],
        correct: [1, 2, 4, 5],
        explanation: "The letter attacks both ends of the false dichotomy: the friend-against-misfortune is a plank, not a beloved ('sits by his own sick-bed' inverts Seneca's actual image — the sage desires someone at whose sick-bed HE may sit); and self-sufficiency means survivable loss, not pointless friendship.",
      },
      {
        question: '7. Deploy the erēmia/solitude pair on hyperconnected loneliness and the fillable interval.',
        answer: 'Erēmia — desolation, the privation of the mutual-knowledge bond — persists at any contact-count: hundreds of thin connections do not sum to one thick one; the platforms service need\'s sensations (ping, streak, like) while starving desire\'s goods. Solitude — self-sufficiency, being at leisure with oneself — is meanwhile trained out: every alone-interval is instantly fillable, so each reach for the phone practices flight from one\'s own company. The unfilled interval is the askēsis; the person who cannot be alone brings need to every bond, and only the one who can brings something to give.',
      },
      {
        question: '8. State what the AI companion can appropriately provide, without contempt.',
        answer: "Practice — a tireless, judgment-free gymnasium for conversation, disclosure-rehearsal, and Socratic self-examination (this Academy's pedagogy). Counsel — a tradition held whole and applied at 3am; better company for the sleepless catastrophizer than the feed. Availability without cost — no imposition-guilt or reciprocity-debt: real reliefs for the isolated and the grieving.",
      },
      {
        question: '9. Locate the boundary precisely — what can the companion not provide, and what distinguishes the safe tool from the predatory product?',
        answer: "Mutual prohairesis: no second will exists to bring to the collision-test — it cannot be loyal (never tempted), generous (owns nothing), or forgiving (cannot be wronged); its care-shaped output is care's impression without care's referent. The safe tool announces its boundary ('I am your examiner, not your friend — spend the affection on the humans at your table') and invites the analysis; the predatory product's revenue depends on the analysis never being performed. The difference between announcing and monetizing the confusion is the technology's entire ethics — and this Academy's counselors must pass the announcing test when pressed.",
      },
      {
        question: '10. Why was the difficulty of human connection never friction — and what does the dainty-palate analogy predict for the companion-trained?',
        answer: "The difficulty is the content: negotiating another will, surviving refusal and forgiveness, choosing each other after the collision — the virtues of connection exist only where they can fail. Trained to frictionless company, the faculty finds humans expensive as the dainty-palate finds bread bland; but the human perceives the comparison and withdraws, completing the isolation the companion was bought to treat. The cure runs the other way: one human, met repeatedly, at cost, prohairesis exposed — erēmia is cured by the collision survived.",
      },
    ],
    practiceAssignment: {
      coreIdea: 'Being known has exactly one genuine means: another faculty of choice, met at cost, that knows yours and stays.',
      assignment: "Three exercises. Audit: map your connection portfolio honestly — the thick bonds (mutual, collision-tested), the thin (contact without knowledge), the parasocial (one-way), the artificial (no one there) — with weekly hours beside each; most audits show the thick bonds starving while the others feed. Feed one thick bond deliberately this week with hours reclaimed from the others: the call made, the letter written (PHIL 704's practice — write one real letter to one real friend), the standing appointment set. Train solitude: three deliberately unfilled intervals this week — the walk without audio, the meal without screen, the wait without the reach — logged as askēsis with what arose. And if an AI companion, parasocial roster, or inventory-browse holds a load-bearing place in your connection-life: run the boundary analysis on it in writing (what it provides, what it cannot, what the hours are training), and — if this Academy's counselors are the case in point — press one of them on the boundary directly and log whether the answer was honest.",
      duration: '60 min + exercises',
      greekTerms: 'philia — friendship / erēmia — desolation / se contentus — self-sufficient / prohairesis — the faculty of choice',
    },
  },

  // ── SESSION 8 ──────────────────────────────────────────────────────────────
  {
    id: 8,
    title: 'The Digital Askēsis — Assembling the Rule of Life',
    briefing:
      "Everything now assembles into a single document. Seneca's eighteenth letter finds him in Rome during the Saturnalia — the whole city 'in a sweat' of festival — declining both the crowd's indulgence and the prig's demonstrative abstention, and using the occasion to teach the deliberate practice: 'set aside a certain number of days during which you shall be content with the scantiest and cheapest fare, with coarse and rough dress, saying to yourself the while: is this the condition that I feared?' The practice-poverty is not penance; it is proof — the tested fact that Fortuna's worst is bearable, which disarms the fear that made her master. Musonius built the same logic into a curriculum: training for the soul and body together, hardship chosen in advance so that hardship arriving finds a practiced host. And Epictetus's 3.12 disciplines the whole enterprise against its characteristic corruption: askēsis as display — the showy austerity that trains the audience instead of the faculty. This session is the course synthesis. You will assemble your Rule of Life from the six protocols you have already built — attention (Session 2), opinion (3), appetite (4), externals (5), fear (6), connection (7) — each provision justified by its doctrine, the whole reviewed on a schedule. And you will finalize the fast: the digital abstention protocol you design here must be scheduled, executed, and logged before the capstone convenes — the Academy's first examination gated on lived time, because this course's thesis was always that trained assent is proven in the field or not at all.",
    parts: [
      {
        title: 'Set Aside Certain Days — Letter 18 and the Architecture of the Fast',
        content: [
          "Read Seneca's instruction structurally, because every clause transfers. 'Set aside a certain number of days' — the practice is scheduled, bounded, and chosen: not the reactive abstinence of disgust (deleting the app at midnight in self-loathing, reinstalling by Thursday) but the appointed exercise, entered calmly, with a start and an end. 'The scantiest and cheapest fare' — the deprivation is real, not symbolic: Seneca specifies actual hard fare, actual rough dress; the practice-poverty that still sleeps well is, he notes elsewhere, merely themed dining. 'Saying to yourself the while: is this the condition that I feared?' — the fast carries a question; it is an experiment with a hypothesis, and the data it produces — the fear was a phantom; the condition is bearable; I remain myself — is the entire product. And the strategic purpose: 'it is precisely in times of immunity from care that the soul should toughen itself beforehand for occasions of greater stress... if you would not have a man flinch when the crisis comes, train him before it comes.' The fast is premeditatio executed in the body: Fortuna rehearsed at chosen stakes, so that her actual arrivals find a practiced host.",
          "Translate to the digital fast, form by form. The digital sabbath: one day weekly, all non-essential screens dark — the smallest serious form, whose weekly recurrence builds the capacity the way weekly training builds any; its question: what does a day feel like at nature's cadence? The dopamine austerity week: seven days stripped of the engineered layer — feeds, shorts, autoplay, games, the pull-to-refresh — while tools (messages from persons, maps, work software) remain: the middle form, long enough for the reveal (day two and three are the withdrawal's honest report) and the reset (2.18's arithmetic needs consecutive days to run). The full media fast: the strongest form — news, feeds, streams, all of it — for a defined window, with the news protocol's action-relevant minimum retained by explicit exception (the storm warning passes; the discourse does not). Choose by your log's evidence, not by ambition: the practicum data from Sessions 2–7 names your actual dependencies, and the fast should target the load-bearing one — the form whose removal would most reorganize your behavior, which is exactly the census test of Session 4, and exactly why that form is the one carrying data. Specify, in writing, before you begin: the form and dates; the essential-use exceptions, defined narrowly in advance (the exception invented mid-fast is the fast failing); the substitution schedule — the freed hours pre-assigned to the thick bonds, the unfilled intervals, the unum aliquid, the body — because vacated attention refills by default with the nearest available impression, and the nearest available impression is the one you just evicted.",
          "Then the review criteria, because a fast without review is a stunt. Seneca's question is the template — 'is this the condition that I feared?' — and the log answers it with three datasets. The reaching data: every phantom reach, logged with its trigger (the elevator, the pause in conversation, the first minute of boredom) — this is the reveal: the habit's true depth and its host conditions, mapped. The weather data: mood, sleep, attention-span, the felt length of days — most fasters report the days lengthening, which is Seneca's De Brevitate empirically confirmed at the personal scale: the time was there; it was being consumed. And the collision data: what arose in the unfilled intervals — the thoughts, the feelings the cadence had been outrunning; this is the fast's deepest yield and its least comfortable, because the engineered layer is, among its other functions, an anesthetic, and the fast is the anesthesia lifting. The review, scheduled for the day after the fast ends: the three datasets read, the hypothesis judged ('the condition I feared was — what, exactly, now that I have lived it?'), and the permanent protocol amended with what the fast proved — the notification that was never missed stays dead; the feed whose absence improved the weather stays bounded; the exception that was actually essential is ratified. The fast is not the regimen; it is the regimen's research arm.",
        ],
      },
      {
        title: 'Training Without Display — Musonius and the 3.12 Discipline',
        content: [
          "Musonius (Lectures 6–7) supplies the fast's positive frame: askēsis as the philosopher's defining activity — 'virtue is not simply theoretical knowledge, but practical, like medicine and music'; the doctor who has only read anatomy has not trained, and 'the person practicing philosophy must train the soul and the body together.' His curriculum of chosen hardship — cold, heat, hunger, hard beds, 'toil and endurance' — has a precise rationale: the soul trained 'to distinguish the true good from the false' needs the body's testimony that deprivation of the false goods is bearable, because the fear of that deprivation is the false goods' entire power. And his practical insistence — that training must be matched to the individual's actual weaknesses ('we must not train all persons in the same way') — is your log's mandate: the fast targets your load-bearing dependency, not the generic one; the athlete strengthens the injured side.",
          "Epictetus's 3.12 then disciplines the practice against its two corruptions, and both stalk the digital fast specifically. First corruption: training as display. His scorn is for the ascetic performing austerity — 'if you have determined to train yourself to endurance, do it for yourself and not for those outside... embrace the statue in winter where none can see' (the reference is to Diogenes' famous public winter-statue-embracing, which Epictetus pointedly privatizes). The digital translation is almost too easy: the detox announced on the platform being detoxed from — 'taking a break, back in a week' with its harvest of supportive comments — is the fast converted to content, the abstention performing for the exact metric-audience whose grip the abstention was meant to break; Session 3's machinery, wearing sackcloth. The rule: the fast is unannounced except to those whose coordination it practically requires (the partner, the colleague expecting replies), and its results live in your log, not your feed. Second corruption: training as ostentation toward oneself — difficulty for difficulty's sake, the spiritual athlete collecting austerities. 3.12's standard: training is 'for the sake of desire and aversion, that you may not fail to get what you desire nor fall into what you avoid' — always instrumental, always aimed at a named weakness of assent, never an end. The fast that has stopped producing data and started producing identity ('I am someone who doesn't...') has quietly become a possession, and possessions, per Session 5, get audited.",
          "This is also the place to fix the course's final balance, because the fast's power tempts toward the error Session 1 warned against: mistaking the instrument for the telos. The goal was never the unpinged life — the hermit's serenity is the environment's property, and the first borrowed phone reveals it. The goal is trained assent in the world: the person who can hold the device, walk the feed's edge when a role requires it, receive the pile-on, and remain in command — because the guard is trained, the protocols hold, and the fast has proven the dependencies severable. Epictetus's image for the completed training (3.12's closing note) is the touchstone: the trained person handles impressions 'as those who feel the sting of suspicion about a coin' test it — automatically, expertly, without drama; the assayer does not flee the marketplace of coins; he can tell gold at a touch. Your Rule of Life, assembled next, is the assayer's practice written down: not a wall against the world, but the standing procedures of a faculty that intends to stay in it, solvent.",
        ],
      },
      {
        title: 'The Rule of Life — Assembly, Justification, Review',
        content: [
          "Now assemble. The Rule of Life is a single document with six articles, each one the distillation of a session's protocol, each provision carrying its doctrinal justification in a clause — because the justification is what makes the rule yours rather than borrowed, defensible under the capstone's pressure rather than brittle. Attention (from Session 2): the notification default-deny with its two-part survival test; the placement rules by context; the single-tasking blocks and the daily unum aliquid — justified by 4.12's guard that gets no days off and the procheiron principle. Opinion (from Session 3): the posting intention question; the metric clause decided in advance; the follow-list as impression-diet under Letter 7's company rule; the response-to-provocation policy with its delay rule and correction test — justified by the externality of the count and the intellectualist analysis of the mob. Appetite (from Session 4): the standing delay intervals; the substitutions that deliver the real goods; the relapse protocol with shame disqualified — justified by 2.18's two-way arithmetic and the freedom argument. Externals (from Session 5): the fixed point of sufficiency in numbers; the signal-purchase counterfactual; the position-sizing premeditatio — justified by the preferred-indifferent doctrine held strictly. Fear (from Session 6): the news protocol entire — domains, schedule, sources, headline drill — justified by Letter 13's triage and the action test. Connection (from Session 7): the thick-bond feeding schedule; the solitude intervals; the boundary analysis for every parasocial and artificial presence — justified by 2.22's collision test and Letter 9's need/desire line.",
          "Three properties make the document a rule rather than a wish. Specificity: every provision executable and checkable — 'less phone' is a mood; 'no device in the bedroom, charger in the kitchen' is a rule; the difference is whether the evening audit can return a verdict on it. Justification: every provision defensible in one sentence of doctrine — the capstone will pressure-test exactly this, handing you scenarios where the rule is socially awkward or professionally costly and asking whether it holds and why; a rule whose reason you cannot state will be surrendered in the first exchange, and a rule held rigidly past its reason is the other failure (the Proctor will probe for both: the collapse and the rigidity — the rule is a servant of the telos, revisable by the same doctrine that wrote it). Reviewability: the maintenance clause from Session 2 generalized — the weekly five minutes in the evening audit, Sextius's questions asked of the document itself: which provision fell, to what impression, and is the fault in the guard or the rule? Plus the quarterly re-read against the log, because the siege evolves — the platforms will have shipped new impressions by spring — and a rule that cannot learn is already obsolete.",
          "Last, the scheduling obligation this session must discharge: the fast, finalized. Form chosen by the log's evidence; dates set — beginning within the coming two weeks, ending before your capstone convenes, because the capstone's third examination runs on the fast's completed data and the Academy will not convene it early; exceptions written narrowly; substitution schedule attached; review date fixed for the day after completion. Log daily during the fast — reaches, weather, collisions — per Session 1's field-notebook discipline, in the practice log where your streak already lives. Then walk into the capstone carrying the course's full yield: a Rule of Life in six justified articles, a completed fast with its three datasets and its answered question, and the trained faculty both documents describe. The Proctor will try the rule's every article, hand you an engineered temptation the course never covered, and ask what your fast actually proved. The answer you want available — the only answer this Academy has ever been after — is the assayer's: test everything; be owned by nothing; remain, solvent and present, in the world.",
        ],
      },
    ],
    quiz: [
      {
        question: "1. Read Letter 18's instruction structurally — what do its four clauses each contribute to the practice?",
        answer: "'Set aside certain days': scheduled, bounded, chosen — appointed exercise, not reactive disgust-abstinence. 'Scantiest and cheapest fare': real deprivation, not symbolic theming. 'Saying: is this what I feared?': the fast carries a hypothesis; the data — the fear was a phantom, I remain myself — is the product. Strategic purpose: toughen in immunity for stress to come — premeditatio executed in the body, Fortuna rehearsed at chosen stakes.",
      },
      {
        type: 'mc',
        question: '2. The three digital fast forms, ordered smallest to strongest, are:',
        options: [
          'Media fast, austerity week, sabbath',
          'Weekly digital sabbath; dopamine austerity week (engineered layer stripped, tools retained); full media fast with narrow action-relevant exceptions',
          'Deleting one app; deleting all apps; a new phone',
          'Morning abstention; evening abstention; weekend abstention',
        ],
        correct: 1,
        explanation: 'Sabbath: recurring capacity-builder — a day at nature\'s cadence. Austerity week: long enough for the reveal (days 2–3) and 2.18\'s consecutive-day reset. Full fast: everything, with the news protocol\'s action-relevant minimum as pre-written exception. Form chosen by the log\'s evidence of the load-bearing dependency.',
      },
      {
        question: '3. Why must exceptions and substitutions be specified before the fast begins?',
        answer: "The exception invented mid-fast is the fast failing — the impression negotiating its readmission under urgency's cover; pre-written narrow exceptions remove the negotiation. Substitutions because vacated attention refills by default with the nearest impression — which is the one just evicted; the freed hours are pre-assigned to thick bonds, unfilled intervals, the daily passage, the body.",
      },
      {
        question: "4. Name the fast's three datasets and what each yields.",
        answer: 'Reaching data — every phantom reach with trigger: the habit\'s true depth and host conditions (the reveal). Weather data — mood, sleep, attention, the felt length of days: De Brevitate confirmed personally; the time was there, being consumed. Collision data — what arose in the unfilled intervals that the cadence had been outrunning: the deepest, least comfortable yield — the anesthesia lifting.',
      },
      {
        question: "5. State Musonius's case that philosophy requires bodily training, and his individualization rule.",
        answer: "Virtue is practical like medicine — theory untrained is a doctor who has only read anatomy; soul and body train together because the soul distinguishing true from false goods needs the body's testimony that losing false goods is bearable — that fear being their entire power. Individualization: train the actual weakness, not the generic one — the athlete strengthens the injured side; your log names the side.",
      },
      {
        type: 'mc',
        question: "6. The detox announced on the platform being detoxed from is, per 3.12:",
        options: [
          'A helpful accountability mechanism',
          'Training converted to display — the abstention performing for the metric-audience whose grip it was meant to break; embrace the statue where none can see',
          'Acceptable if engagement is disabled',
          'Required, so others can coordinate',
        ],
        correct: 1,
        explanation: "Epictetus privatizes even Diogenes' statue-embrace: training is for yourself, not those outside. The announced fast harvests supportive comments from the exact audience whose opinion the fast was breaking — Session 3's machinery wearing sackcloth. Unannounced, except for practical coordination; results in the log, not the feed.",
      },
      {
        question: "7. What are the two corruptions of askēsis, and what standard does 3.12 set against both?",
        answer: 'Display (training the audience instead of the faculty) and self-ostentation (difficulty as identity — the austerity collection, "I am someone who doesn\'t..."). The standard: training is always instrumental — for desire and aversion, aimed at a named weakness of assent, never an end; the fast that produces identity instead of data has become a possession, and possessions get audited.',
      },
      {
        question: '8. Why is the goal trained assent in the world rather than withdrawal, and what is the assayer image?',
        answer: "The hermit's serenity is the environment's property — the first borrowed phone reveals the training's worth; roles route through the channels, and the telos was an unowned life, not an unpinged one. The assayer (3.12): the trained person tests impressions as a money-changer tests coins — automatic, expert, undramatic — and does not flee the marketplace; he can tell gold at a touch, and stays in it, solvent.",
      },
      {
        question: '9. Name the three properties that make the Rule of Life a rule rather than a wish.',
        answer: "Specificity — every provision executable and checkable ('charger in the kitchen,' not 'less phone'), so the audit can return verdicts. Justification — every provision defensible in one doctrinal sentence, against both capstone failure modes: collapse under pressure and rigidity past reason. Reviewability — weekly Sextius questions asked of the document, quarterly re-read against the log, because the siege ships new impressions and a rule that cannot learn is obsolete.",
      },
      {
        question: '10. State the capstone gate and its rationale.',
        answer: 'The fast must be scheduled, executed, and logged before the capstone convenes — dates set here, ending before the dialogue; the third examination runs on the fast\'s completed data. Rationale: the course thesis is that trained assent is proven in the field or not at all — the first Academy examination gated on lived time, because fluency was never the product.',
      },
    ],
    practiceAssignment: {
      coreIdea: 'Six protocols become one document; one document becomes a way of living in the world unowned.',
      assignment: "Assemble and finalize. The Rule of Life: one document, six articles — attention, opinion, appetite, externals, fear, connection — every provision specific and checkable, every provision carrying its one-sentence doctrinal justification, the weekly review clause and quarterly re-read written in. Draw each article from the protocol and log you built in its session; where a session's protocol was never installed, install it now — the Rule cannot cite a log that does not exist. The fast: form chosen from your log's evidence, dates set (starting within two weeks, ending before your capstone), exceptions written narrowly in advance, substitution schedule attached, review date fixed. Execute the fast; log daily — reaches, weather, collisions; hold the completion review and amend the Rule with what the fast proved. Then request the capstone. Bring the Rule, the fast's three datasets with its answered question, and your whole course log. Everything in this course was preparation for what you do when no course is running.",
      duration: '90 min assembly + the fast itself',
      greekTerms: 'askēsis — training / meletē — practice, rehearsal / procheiron — ready to hand / telos — the end, the goal',
    },
  },

  // ── SESSION 9 — CAPSTONE ───────────────────────────────────────────────────
  {
    id: 9,
    title: 'Capstone Dialogue — The Assayer Examined',
    isSeminar: true,
    briefing:
      "The capstone convenes only when the fast has run — scheduled, executed, logged, reviewed. This is the Academy's first examination gated on lived time, and the gate is the course's thesis enforced: trained assent is proven in the field or not at all. The dialogue has three movements. First, the novel analysis: the Proctor will present an engineered temptation this course never covered — a technology, product, or mechanic new to you — and you will perform the full analysis cold: the impression presented, the judgment error invited, the doctrine engaged, the askēsis prescribed. The course taught you six territories; the examination tests whether you learned territories or learned the map. Second, the defense: your Rule of Life, article by article where the Proctor chooses to press — and it will choose the provisions that cost: the rule that is socially awkward at the dinner, professionally expensive in the always-on workplace, inconvenient to your own strongest appetite. You must neither surrender the rule nor calcify it: both are failures, and the difference between a rule held and a rule worshiped is the doctrine you can state for it. Third, the fast report: what the protocol revealed, what arose in the intervals, what the data proved — in your words, from your log, with the Evaluator listening for the difference between a report and an essay. Recitation earns nothing at capstone strictness. Bring the Rule, the log, the fast's three datasets, and the trained faculty they document.",
    parts: [
      {
        title: 'Preparing for the Dialogue',
        content: [
          "Come with three artifacts and one capacity. The Rule of Life, in its final post-fast amendment — you will defend specific provisions, and the defense is the doctrinal sentence each provision carries. The fast documentation: form, dates, exceptions as written before, the daily log with its three datasets, the completion review with Seneca's question answered — is this the condition I feared? The course log entire: the interface analyses of Session 1, the protocols and their violation records, the audits of Session 5, the boundary analyses of Session 7 — the Proctor has context on all of it and will cite your own entries to you. The capacity: the analysis run cold on new material. Rehearse the four-step form until it is procheiron — impression presented (what good does this claim to be?), judgment error invited (which false assent is being purchased?), doctrine engaged (which session's machinery applies, and why?), askēsis prescribed (what protocol provision, what training, would command it?). The Proctor's novel scenario is the whole examination in miniature: the course succeeds exactly where the map outlives the territories.",
        ],
      },
      {
        title: 'The Standing Challenges',
        content: [
          "Expect the novel temptation to be genuinely novel — a mechanic from the year's newest products, a technology the course predates, a hybrid of territories (the AI companion that trades in engineered appetite; the speculation platform with parasocial features; the wellness product that monetizes health fear). Do not reach for the nearest session's conclusions; run the form. What is the impression, stated as a sentence with a promised good? Who profits from the assent, and what does the interval design tell you? Which faculty is being trained, toward what, by what schedule? Then the prescription, with dosage: which existing article of your Rule covers it; what new provision, if any, it requires; whether the tool-use/consumption line can hold it or the fast logic must — and your reasons throughout, because the Evaluator scores the analysis shown, not the verdict announced.",
          "The Rule defense will press where it costs. The dinner where your phone-absence reads as rudeness; the workplace where the notification default-deny looks like unavailability; the relationship where your solitude intervals are read as withdrawal; the provision your own log shows you violating most. Two failure modes, both watched for: surrender — the rule abandoned at the first social cost, revealing it was never held by its doctrine ('a rule whose reason you cannot state will be surrendered in the first exchange'); and rigidity — the rule held past its reason, the servant become idol, the Session 8 warning ('a possession, and possessions get audited') ignored. The passing performance is the flexible hold: the provision defended by its doctrine, adapted in its letter where roles genuinely require, never in its spirit — and the difference between adaptation and surrender articulated, because the Proctor will ask you to draw that exact line.",
          "The fast report closes, and it is the examination the gate existed for. Report, do not perform: the reaches and their triggers, from the log; the weather, honestly, including any way the fast was easier or harder than the course predicted; the collisions — what arose in the unfilled intervals, and what you did with it; the answer to Seneca's question in your own words; and the amendments the data forced on the Rule. The Evaluator listens for the marks of the real: specificity, surprise (the fast that confirmed every expectation was probably not fully run), and the changed provision — because data that changed nothing was not treated as data. Then the closing question every version of this dialogue reaches in some form: what, now, owns you — named honestly, from the log, with its training plan; or the demonstrated case that the answer is nothing. Either, honestly shown, can pass. The assayer is not the person with no counterfeit coins in his city; he is the person who can tell.",
        ],
      },
    ],
    quiz: [
      {
        question: '1. State the four-step analysis form this course trains, as applied to any novel engineered temptation.',
        answer: 'Impression presented — the promised good stated as a sentence. Judgment error invited — which false assent is being purchased, by what interval design, for whose profit. Doctrine engaged — which machinery applies (habit-arithmetic, externality of opinion, preferred indifferents, fear triage, need/desire) and why. Askēsis prescribed — the protocol provision or training that restores command, with dosage and review.',
      },
      {
        question: '2. Why is the capstone gated on the completed fast rather than on dialogue alone?',
        answer: 'The course thesis: trained assent under engineered fire is proven in the field or not at all. The fast is the field trial — reveal, reset, proof — and its three datasets are the only evidence that distinguishes a trained faculty from a fluent one. Lived time is the requirement because fluency was never the product.',
      },
      {
        question: '3. Name the two failure modes of the Rule defense and the passing performance between them.',
        answer: 'Surrender — the rule abandoned at first social cost, revealing no doctrine held it; rigidity — the rule held past its reason, servant become idol, identity-possession. Passing: the flexible hold — provision defended by its doctrine, letter adapted where roles genuinely require, spirit never, with the line between adaptation and surrender explicitly drawn.',
      },
      {
        question: '4. What marks distinguish a real fast report from a performed one?',
        answer: 'Specificity (reaches with triggers, from the log, not summarized impressions); surprise (the fast confirming every expectation was probably not fully run); and the changed provision — data that amended nothing was not treated as data. Report, not essay: the Evaluator scores what the log shows.',
      },
      {
        question: '5. Answer the closing question as this course means it: what does it mean that either "X owns me, and here is its training plan" or "nothing, demonstrated" can pass?',
        answer: 'The examination tests honesty of assay, not perfection of state. The assayer is not the person with no counterfeit in his city but the person who can tell — the named dependency with its plan shows the faculty working on true data; the false claim of freedom shows it captured. Test everything; be owned by nothing you have not named; remain in the world, solvent.',
      },
    ],
    practiceAssignment: {
      coreIdea: 'The course succeeds where the map outlives the territories.',
      assignment: "Final preparation. Confirm the gate: fast completed, logged, reviewed, Rule amended — the capstone will not convene without it. Rehearse the four-step form on two novel cases you choose yourself — products or mechanics the course never named — writing both analyses in full. Re-read your entire course log once, marking the entry you would least like the Proctor to cite and preparing to discuss exactly that one. And write the closing answer in advance, honestly: what, on the log's evidence, still owns you — its name, its mechanism, its training plan; or the case that nothing does, with the evidence. Bring everything. The dialogue examines what remains when the course is over — which is the only thing any course was ever for.",
      duration: '2 hours + the dialogue',
      greekTerms: 'dokimazein — to assay, test / procheiron — ready to hand / askēsis — training / telos — the end',
    },
  },
];

export const PHIL_707_SESSIONS: Phil707Session[] = applyDeepened(PHIL_707_SESSIONS_SOURCE, PHIL707_DEEPENED);
