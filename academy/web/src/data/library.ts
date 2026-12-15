// Academy Library — curated, read-only reading list of external resources.
// Maintained as a static file (admin-edited). open-access items have free
// direct links; library-access items link to a publisher/PhilPapers record.

export interface LibraryItem {
  id: string;                     // unique slug
  title: string;
  author: string;
  year: number;
  type: 'paper' | 'book' | 'reference' | 'encyclopedia';
  accessType: 'open-access' | 'library-access';
  url: string;
  urlLabel: string;
  description: string;
  courses: string[];
  sessions: number[];             // empty = whole course
  difficulty: 'introductory' | 'intermediate' | 'advanced';
  tags: string[];
  libraryNote?: string;           // alternative access route for library-access items
  skipSessions?: Record<string, number[]>; // course id -> sessions where the item is left out for that course
  /**
   * What the Socratic Proctor knows about a paper it may point members to,
   * in the sessions the item is listed under (lib/proctor-prompt.ts). Written
   * by hand from the paper itself, in our own words. Modern papers are under
   * copyright, so this is a citation and a summary of the argument only:
   * never the text, never a quotation. The paper stays out of rag_corpus.
   */
  proctor?: {
    citation: string;
    argument: string;
  };
}

export interface CourseLibrary {
  courseId: string;
  courseTitle: string;
  items: LibraryItem[];
}

export const LIBRARY_ITEMS: LibraryItem[] = [

  // ── PHIL 705 — Whole Course ──────────────────────────────────
  {
    id: 'sep-ancient-logic',
    title: 'Ancient Logic',
    author: 'Bobzien, S.',
    year: 2006,
    type: 'encyclopedia',
    accessType: 'open-access',
    url: 'https://plato.stanford.edu/entries/logic-ancient/',
    urlLabel: 'Stanford Encyclopedia',
    description: 'The authoritative overview of ancient logic including Stoic propositional calculus, the five indemonstrables, and the debate over conditionals. Required orientation reading for PHIL 705.',
    courses: ['phil-705'],
    sessions: [],
    difficulty: 'intermediate',
    tags: ['stoic logic', 'indemonstrables', 'conditionals', 'lekton', 'overview'],
  },
  {
    id: 'trepp-dialectic-formalism-2025',
    title: 'Between Dialectic and Formalism: A Comparative Study of Stoic and Contemporary Logics',
    author: 'Trepp, T.C.',
    year: 2025,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philarchive.org/rec/TREBDA-3',
    urlLabel: 'PhilArchive',
    description: 'Accessible survey comparing Stoic syllogistic, the Sorites and Liar paradoxes, and Stoic logic against Frege and Russell. Good preparation reading before Session 19.',
    courses: ['phil-705'],
    sessions: [19],
    difficulty: 'introductory',
    tags: ['stoic logic', 'frege', 'sorites', 'liar', 'comparison', 'survey'],
  },
  {
    id: 'diogenes-laertius-book7',
    title: 'Lives of Eminent Philosophers, Book VII (On the Stoics)',
    author: 'Diogenes Laertius',
    year: 0,
    type: 'reference',
    accessType: 'open-access',
    url: 'https://en.wikisource.org/wiki/Lives_of_the_Eminent_Philosophers/Book_VII',
    urlLabel: 'Wikisource (free)',
    description: 'The most important continuous ancient source for Stoic logic — 40 paragraphs covering lekta, axiomata, the five indemonstrables, and the conditional. Referenced throughout PHIL 705 as D.L. VII.',
    courses: ['phil-705'],
    sessions: [],
    difficulty: 'intermediate',
    tags: ['primary source', 'chrysippus', 'lekton', 'indemonstrables', 'stoic logic'],
  },
  {
    id: 'philpapers-stoic-logic-browse',
    title: 'Stoics: Logic — Full Bibliography',
    author: 'PhilPapers',
    year: 2026,
    type: 'reference',
    accessType: 'open-access',
    url: 'https://philpapers.org/browse/stoics-logic',
    urlLabel: 'PhilPapers',
    description: 'Continuously updated bibliography of all scholarship on Stoic logic. Use to find additional papers on any topic covered in PHIL 705.',
    courses: ['phil-705'],
    sessions: [],
    difficulty: 'intermediate',
    tags: ['bibliography', 'stoic logic', 'reference'],
  },

  // ── PHIL 705 — Session 12 ────────────────────────────────────
  {
    id: 'bobzien-sequent-2019',
    title: 'Stoic Sequent Logic and Proof Theory',
    author: 'Bobzien, S.',
    year: 2019,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philpapers.org/rec/BOBSSL',
    urlLabel: 'PhilPapers',
    description: 'Shows that Stoic analysis is structurally closest to backward proof search in substructural sequent logics — closer to logic programming than to Gentzen\'s natural deduction. Transforms the Session 12 picture of what the themata actually do.',
    courses: ['phil-705'],
    sessions: [12],
    difficulty: 'advanced',
    tags: ['proof theory', 'sequent logic', 'themata', 'indemonstrables', 'analysis', 'substructural'],
  },
  {
    id: 'bobzien-dyckhoff-cut-2018',
    title: 'Analyticity, Balance and Non-admissibility of Cut in Stoic Logic',
    author: 'Bobzien, S. & Dyckhoff, R.',
    year: 2018,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philpapers.org/rec/BOBABA-3',
    urlLabel: 'PhilPapers (open access)',
    description: 'Proves decidability of Stoic propositional logic and shows Cut is not admissible in the standard Stoic system. Technical companion to the sequent logic paper above.',
    courses: ['phil-705'],
    sessions: [12],
    difficulty: 'advanced',
    tags: ['proof theory', 'cut rule', 'decidability', 'stoic logic', 'sequent'],
  },

  // ── PHIL 705 — Session 16 ────────────────────────────────────
  {
    id: 'bobzien-chrysippus-causes-1999',
    title: "Chrysippus' Theory of Causes",
    author: 'Bobzien, S.',
    year: 1999,
    type: 'paper',
    accessType: 'library-access',
    url: 'https://philarchive.org/rec/BOBCTO',
    urlLabel: 'PhilArchive record',
    description: "Systematic reconstruction of Chrysippus's causal theory grounded in the Stoic tenets that causes are bodies, that they are relative, and that all causation traces to the active pneuma. Challenges the standard taxonomy and argues antecedent and principal causes are alternatives, not cooperating factors — directly relevant to the cylinder argument in Session 16.",
    courses: ['phil-705'],
    sessions: [16],
    difficulty: 'advanced',
    tags: ['causation', 'chrysippus', 'fate', 'pneuma', 'determinism', 'cylinder argument', 'principal cause'],
    libraryNote: "Published in Ierodiakonou (ed.), Topics in Stoic Philosophy, OUP 1999. Available via university libraries. Core arguments also covered in Bobzien, Determinism and Freedom in Stoic Philosophy (OUP 1998), Ch. 1 — which is more widely available.",
  },
  {
    id: 'bobzien-determinism-freedom-1998',
    title: 'Determinism and Freedom in Stoic Philosophy',
    author: 'Bobzien, S.',
    year: 1998,
    type: 'book',
    accessType: 'library-access',
    url: 'https://academic.oup.com/book/479',
    urlLabel: 'OUP',
    description: "The definitive monograph on Stoic determinism, fate, and compatibilism. Chapters 1–2 cover Chrysippus's theory of causes and the cylinder argument in depth. The most important secondary source for Block G.",
    courses: ['phil-705'],
    sessions: [16],
    difficulty: 'advanced',
    tags: ['determinism', 'fate', 'compatibilism', 'causation', 'cylinder argument', 'chrysippus', 'free will'],
    libraryNote: 'Available through most university libraries and used from secondhand booksellers.',
  },

  // ── PHIL 705 — Session 19 ────────────────────────────────────
  {
    id: 'bobzien-frege-plagiarism-2020',
    title: 'Frege Plagiarized the Stoics',
    author: 'Bobzien, S.',
    year: 2021,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philarchive.org/archive/BOBFPT',
    urlLabel: 'PhilArchive (author manuscript)',
    description: "Argues that Frege drew on Stoic logic and semantics, by way of Prantl's 1855 History of Logic, in his philosophy of logic and language from 1890 on, without saying so. Lists more than 120 parallels, including places where Frege follows Prantl's misreadings. A contested hypothesis, and the paper Session 19 weighs.",
    courses: ['phil-705'],
    sessions: [19],
    difficulty: 'advanced',
    tags: ['frege', 'chrysippus', 'lekton', 'sinn', 'plagiarism', 'history of logic', 'prantl'],
  },

  // ── PHIL 701 — Qualifying conversation ────────────────────────
  {
    id: 'sellars-stoicism-review',
    title: 'Stoicism',
    author: 'Sellars, J.',
    year: 2006,
    type: 'book',
    accessType: 'library-access',
    url: 'https://doi.org/10.1017/upo9781844653720',
    urlLabel: 'Cambridge Core',
    description: 'The course spine, for review before the qualifying conversation. No single chapter matches this session, so it is listed here for review rather than as required reading.',
    courses: ['phil-701'],
    sessions: [14],
    difficulty: 'introductory',
    tags: ['stoicism', 'overview', 'review'],
  },

  // ── PHIL 701 Session 3 — Impressions, assent, and the ruling faculty ──
  {
    id: 'nawar-stoic-apprehension-2014',
    title: 'The Stoic Account of Apprehension',
    author: 'Nawar, T.',
    year: 2014,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philarchive.org/archive/NAWTSA',
    urlLabel: 'PhilArchive (free PDF)',
    description: "Philosophers' Imprint 14 (29). What makes an impression one you can safely assent to: the cataleptic impression, and why the Stoics thought apprehension depends on the condition of the mind receiving it, not only on the object.",
    proctor: {
      citation: "Tamer Nawar, \"The Stoic Account of Apprehension\", Philosophers' Imprint 14.29 (2014): 1-21.",
      argument: "Nawar defends a causal reading of the Stoic definition of the cataleptic impression against Sedley's objections: such an impression must come from its object in the right way. He adds that the account also has an internalist side, since the impression must be clear to the person who has it, which the agent can tell. Failing to assent to a clear impression is explained by conflict with one's other beliefs or by inattention. The weak point, he argues, is the unsupported assumption that all and only cataleptic impressions are clear, which the Stoic reply to dream arguments does not secure.",
    },
    courses: ['phil-701'],
    sessions: [3],
    difficulty: 'advanced',
    tags: ['impressions', 'assent', 'katalepsis', 'epistemology'],
  },
  {
    id: 'shogry-what-impressions-say-2019',
    title: 'What Do Our Impressions Say? The Stoic Theory of Perceptual Content and Belief Formation',
    author: 'Shogry, S.',
    year: 2019,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philarchive.org/archive/SHOWDO',
    urlLabel: 'PhilArchive (free PDF)',
    description: 'Apeiron 52 (1), 29 to 63. How an impression comes to say something, why its content is shaped by the concepts we already hold, and how that content is what we assent to when we form a belief.',
    proctor: {
      citation: "Simon Shogry, \"What Do Our Impressions Say? The Stoic Theory of Perceptual Content and Belief Formation\", Apeiron 52.1 (2019): 29-63.",
      argument: "Shogry argues that for the Stoics an adult's perceptual impressions are shaped by the concepts she already holds, and that their content is fully captured by an assertible, a proposition that is true or false. The reason is that belief is assent to an impression's content, so impression and belief must have the same kind of content. He rejects the readings on which concepts are applied only after the impression forms, and on which an impression carries a separate sensory content beside the proposition. This is why an expert and a novice looking at the same thing have different impressions.",
    },
    courses: ['phil-701'],
    sessions: [3],
    difficulty: 'advanced',
    tags: ['impressions', 'assent', 'belief', 'concepts', 'hegemonikon'],
  },

  // ── PHIL 701 Session 4 — The discipline of desire ──
  {
    id: 'klein-desire-impulse-epictetus-2021',
    title: 'Desire and Impulse in Epictetus and the Older Stoics',
    author: 'Klein, J.',
    year: 2021,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://www.colgate.edu/media/2571/download',
    urlLabel: 'Colgate University (free PDF)',
    description: "Archiv für Geschichte der Philosophie 103 (2), 221 to 251. What Epictetus means by desire (orexis) and aversion, how they differ from impulse, and why his use of these terms fits the older Stoic account rather than breaking from it.",
    proctor: {
      citation: "Jacob Klein, \"Desire and Impulse in Epictetus and the Older Stoics\", Archiv für Geschichte der Philosophie 103.2 (2021): 221-251.",
      argument: "Klein argues against the view that Epictetus uses orexis (desire) and hormê (impulse) differently from the older Stoics. On his reading, desire and aversion are standing beliefs about what is good or bad, directed at objects, while impulse in its narrow sense is the judgment that a given action is appropriate. Every intentional action combines the two, in the shape of a practical syllogism. Selection among indifferents does not supply a separate motive of its own.",
    },
    courses: ['phil-701'],
    sessions: [4],
    difficulty: 'advanced',
    tags: ['epictetus', 'desire', 'aversion', 'orexis', 'impulse'],
  },
  {
    id: 'brennan-reservation-stoic-ethics-2000',
    title: 'Reservation in Stoic Ethics',
    author: 'Brennan, T.',
    year: 2000,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philarchive.org/archive/BRERIS',
    urlLabel: 'PhilArchive (free PDF)',
    description: "Archiv für Geschichte der Philosophie 82, 149 to 177. The reserve clause ('fate permitting'): what it is, why it is not a condition that makes an impulse impossible to frustrate, and how it lets the wise person change course when events change.",
    proctor: {
      citation: "Tad Brennan, \"Reservation in Stoic Ethics\", Archiv für Geschichte der Philosophie 82 (2000): 149-177.",
      argument: "Brennan argues that the standard view of reservation, built on Inwood, cannot say where the clause 'if nothing prevents' belongs: placed outside the impulse it no longer moves anyone to act, and placed inside it runs into trouble with Stoic conditionals and fate. His alternative is that reservation is a conditional belief about the future that accompanies a simple impulse, protecting the wise person from false belief rather than from frustration. Reservation also does not explain what separates the emotions from the good feelings; the sage simply keeps revising his impulses as events unfold.",
    },
    courses: ['phil-701'],
    sessions: [4],
    difficulty: 'advanced',
    tags: ['reservation', 'reserve clause', 'hupexairesis', 'impulse', 'desire'],
  },

  // ── PHIL 701 Session 1 — What is philosophy for? ──
  {
    id: 'sellars-philosophy-way-of-life-2017',
    title: 'What is Philosophy as a Way of Life?',
    author: 'Sellars, J.',
    year: 2017,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://core.ac.uk/download/131177406.pdf',
    urlLabel: 'CORE (free PDF)',
    description: "Parrhesia 28, 40 to 56. What Hadot's idea of philosophy as a way of life actually claims, why it is not a third school beside analytic and continental philosophy, and why the search for truth and the care of the self belong together.",
    proctor: {
      citation: "John Sellars, \"What is Philosophy as a Way of Life?\", Parrhesia 28 (2017): 40-56.",
      argument: "Sellars takes philosophy as a way of life to mean three things: philosophy aims at changing how one lives, a philosopher's conduct should match what they claim, and deeds count for more than words. He argues it is not a third tradition beside analytic and continental philosophy but a strand that runs through both, and he warns against shrinking philosophy into therapy. Lucretius is his model: only an understanding of nature removes fear, so seeking the truth and caring for the self turn out to be one task.",
    },
    // Shared with PHIL 702, sessions 1 and 11.
    courses: ['phil-701', 'phil-702'],
    sessions: [1, 11],
    skipSessions: { 'phil-701': [11] },
    difficulty: 'intermediate',
    tags: ['hadot', 'way of life', 'metaphilosophy', 'therapy'],
  },

  // ── PHIL 701 Session 2 — The good, the bad, and the indifferent ──
  {
    id: 'klein-stoic-indifferents-2015',
    title: 'Making Sense of Stoic Indifferents',
    author: 'Klein, J.',
    year: 2015,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://www.colgate.edu/media/2581/download',
    urlLabel: 'Colgate University (free PDF)',
    description: 'Oxford Studies in Ancient Philosophy 49. How health or wealth can have value without being good: Klein reads the value of preferred indifferents as a guide to which action is appropriate, which keeps virtue the only good.',
    proctor: {
      citation: "Jacob Klein, \"Making Sense of Stoic Indifferents\", Oxford Studies in Ancient Philosophy 49 (2015).",
      argument: "Klein rejects three readings of preferred indifferents: that they differ from virtue only in degree, that they are tools for virtue, and that they have value of their own that could compete with virtue. His proposal is that their value is epistemic, not practical. Because even the sage acts without knowing what fate holds, the fact that health or wealth is according to nature is evidence about which action is appropriate: a defeasible reason to believe a choice fits nature, not a reason to want the thing for itself.",
    },
    // Shared with PHIL 702, session 3.
    courses: ['phil-701', 'phil-702'],
    sessions: [2, 3],
    skipSessions: { 'phil-701': [3], 'phil-702': [2] },
    difficulty: 'advanced',
    tags: ['indifferents', 'preferred indifferents', 'value', 'kathekon', 'virtue'],
  },
  {
    id: 'white-stoic-values-1990',
    title: 'Stoic Values',
    author: 'White, N. P.',
    year: 1990,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://collections.lib.utah.edu/dl_files/03/52/03520cd55c3542db54f1b2c9677212d844646e59.pdf',
    urlLabel: 'University of Utah (free PDF)',
    description: 'The Monist 73 (1), 42 to 58. A shorter way into the same puzzle: how virtue can be the only good and still consist in choosing among indifferent things.',
    proctor: {
      citation: "Nicholas P. White, \"Stoic Values\", The Monist 73.1 (1990): 42-58.",
      argument: "White asks whether it is coherent to hold that virtue is the only good and also that virtue consists in choosing well among indifferent things. He finds the answers of Irwin and Striker wanting and argues that the sage and the ordinary person can do the same act under different descriptions: the ordinary person follows a rule such as honoring one's parents, while the sage sees the act as part of a whole pattern of right action that he understands. Rule following of the ordinary kind is a natural stage on the way to that understanding, so it is still recommended.",
    },
    courses: ['phil-701'],
    sessions: [2],
    difficulty: 'intermediate',
    tags: ['indifferents', 'value', 'virtue', 'selection'],
  },

  // ── PHIL 701 Session 5 — The discipline of action ──
  {
    id: 'klein-stoic-oikeiosis-2016',
    title: 'The Stoic Argument from Oikeiōsis',
    author: 'Klein, J.',
    year: 2016,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://colgate.edu/media/2576/download',
    urlLabel: 'Colgate University (free PDF)',
    description: 'Oxford Studies in Ancient Philosophy 50. Why oikeiōsis, the natural attachment that starts with the self and widens outward, is a real argument for Stoic ethics and not only a story about how people grow up.',
    proctor: {
      citation: "Jacob Klein, \"The Stoic Argument from Oikeiōsis\", Oxford Studies in Ancient Philosophy 50 (2016).",
      argument: "Klein reads oikeiōsis as an argument for Stoic ethics, not only a story of how creatures develop. It follows a pattern common in Hellenistic debate, which appeals to what a newborn first seeks in order to show what the good is. Every animal perceives its own constitution from birth and is drawn to preserve it, and since cognition drives impulse, what it preserves is its ruling faculty in its natural condition; this supports the Stoic claim that virtue, a condition of the mind, is sufficient for the human good. He also argues that the usual split between personal and social oikeiōsis is misleading.",
    },
    courses: ['phil-701'],
    sessions: [5],
    difficulty: 'advanced',
    tags: ['oikeiosis', 'impulse', 'nature', 'appropriate action'],
  },

  // ── PHIL 701 Session 6 — The discipline of assent ──
  {
    id: 'sellars-roman-stoic-mindfulness-2018',
    title: 'Roman Stoic Mindfulness: An Ancient Technology of the Self',
    author: 'Sellars, J.',
    year: 2018,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://core.ac.uk/download/131177456.pdf',
    urlLabel: 'CORE (free PDF)',
    description: 'In Dennis and Werkhoven (eds.), Ethics and Self-Cultivation (Routledge), 15 to 29. Prosochē in Epictetus and Marcus: attention as keeping your principles ready to hand, and how it differs from modern mindfulness.',
    proctor: {
      citation: "John Sellars, \"Roman Stoic Mindfulness: An Ancient Technology of the Self\", in M. Dennis and S. Werkhoven (eds.), Ethics and Self-Cultivation (Routledge, 2018): 15-29.",
      argument: "Sellars reads prosochē, attention, in Epictetus (Discourses 4.12) and Marcus Aurelius, and contrasts it with modern mindfulness. The Stoic practice attends to one's philosophical principles, keeping them ready to hand in every situation, rather than to the breath or to passing experience. Its goal is virtuous action and a changed character, not only relief from distress. He takes this to confirm Foucault's account of the ancient care of the self as constant vigilance guided by principles.",
    },
    // Shared with PHIL 702, sessions 5 and 10.
    courses: ['phil-701', 'phil-702'],
    sessions: [5, 6, 10],
    skipSessions: { 'phil-701': [5, 10], 'phil-702': [6] },
    difficulty: 'introductory',
    tags: ['prosoche', 'attention', 'mindfulness', 'epictetus', 'marcus aurelius'],
  },

  // ── PHIL 701 Session 7 — Passions and the eupatheiai ──
  {
    id: 'reed-objects-eupatheiai-2017',
    title: 'The Objects of Stoic Eupatheiai',
    author: 'Reed, D.',
    year: 2017,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://digitalcommons.uri.edu/cgi/viewcontent.cgi?article=1008&context=phl_facpubs',
    urlLabel: 'University of Rhode Island (free PDF)',
    description: "History of Philosophy Quarterly 34 (3), 195 to 212. What the sage's good feelings are about, and why the Stoics list no good feeling that matches distress.",
    proctor: {
      citation: "Doug Reed, \"The Objects of Stoic Eupatheiai\", History of Philosophy Quarterly 34.3 (2017): 195-212.",
      argument: "Reed asks what the sage's good feelings (joy, wish, caution) are about: virtue and vice, indifferents, or both. He argues they are about virtue and vice only, because only that reading explains why the Stoics name no good feeling that answers to distress: vice is never present in the sage herself. He answers two objections, how the sage can act regarding indifferents (by selections, following Brennan) and what her caution is about. He ends with a new puzzle: the sage seems untouched by vice in people she cares for, which sits uneasily with oikeiōsis.",
    },
    courses: ['phil-701'],
    sessions: [7],
    difficulty: 'advanced',
    tags: ['eupatheiai', 'passions', 'emotion', 'sage'],
  },
  {
    id: 'becker-stoic-emotion-2004',
    title: 'Stoic Emotion',
    author: 'Becker, L. C.',
    year: 2004,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://core.ac.uk/download/232642273.pdf',
    urlLabel: 'CORE (free PDF)',
    description: 'In Strange and Zupko (eds.), Stoicism: Traditions and Transformations (Cambridge), 250 to 275. Against the picture of the cold sage: what Stoic ethics asks of our emotions, set beside modern psychology.',
    proctor: {
      citation: "Lawrence C. Becker, \"Stoic Emotion\", in S. K. Strange and J. Zupko (eds.), Stoicism: Traditions and Transformations (Cambridge, 2004): 250-275.",
      argument: "Becker argues that Stoic ethics only requires our emotions to be appropriate: the beliefs inside them must be true and they must fit the growth of virtue. Drawing on modern psychology, he holds that some affect cannot be trained away and that moods without a clear object need their own check. Emotion serves health, deliberation and relationships, so the sage is no detached observer but feels varied and sometimes strong emotion, never grounded in false belief. Stoic love is deep attachment, and its only austerity is a readiness to give up anything but virtue.",
    },
    courses: ['phil-701'],
    sessions: [7],
    difficulty: 'intermediate',
    tags: ['passions', 'emotion', 'apatheia', 'psychology'],
  },

  // ── PHIL 701 Session 8 — Fate, providence, and amor fati ──
  {
    id: 'okeefe-stoics-fate-freedom-2016',
    title: 'The Stoics on Fate and Freedom',
    author: "O'Keefe, T.",
    year: 2016,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philarchive.org/archive/OKETSO',
    urlLabel: 'PhilArchive (free PDF)',
    description: 'In Griffith, Levy and Timpe (eds.), The Routledge Companion to Free Will, 236 to 246. A clear short guide to fate, providence, the cylinder argument, and why the Stoics thought our actions are still up to us.',
    proctor: {
      citation: "Tim O'Keefe, \"The Stoics on Fate and Freedom\", in M. Griffith, N. Levy and K. Timpe (eds.), The Routledge Companion to Free Will (Routledge, 2016): 236-246.",
      argument: "O'Keefe presents the Stoics as early compatibilists. Fate is an unbroken chain of causes ordered by a providential god who is the world itself. Chrysippus answers the lazy argument with co-fated events and grounds responsibility in assent: an action is ours because it comes from our own assent, as the cylinder rolls by its own shape, not because we could have done otherwise. The Stoics reject anger and retribution on ethical grounds and hold that only the wise person is free, pursuing his aims with reservation and accepting the outcome.",
    },
    courses: ['phil-701'],
    sessions: [8],
    difficulty: 'introductory',
    tags: ['fate', 'providence', 'determinism', 'compatibilism', 'cylinder'],
  },

  // ── PHIL 701 Session 9 — The sage and the prokoptōn ──
  {
    id: 'shogry-seneca-moral-improvement-2024',
    title: 'Seneca on Moral Improvement through Dialectical Study: A Chrysippean Reading of Letter 87',
    author: 'Shogry, S.',
    year: 2024,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philarchive.org/archive/SHOSOM',
    urlLabel: 'PhilArchive (free PDF)',
    description: 'Ancient Philosophy 44 (2), 507 to 532. How Seneca thinks someone still making progress, like himself and Lucilius, firms up a shaky grasp of Stoic views on the way to wisdom.',
    proctor: {
      citation: "Simon Shogry, \"Seneca on Moral Improvement through Dialectical Study: A Chrysippean Reading of Letter 87\", Ancient Philosophy 44.2 (2024): 507-532.",
      argument: "Shogry argues against reading Seneca as dismissing formal argument as useless for moral progress. In Letter 87, Seneca's shame on a road trip shows that his grasp of wealth's indifference is still insecure. Raising Peripatetic objections to Stoic arguments and then showing where they fail, as Chrysippus recommended, firms up that grasp and helps someone making progress withhold assent from false claims about value. Seneca's criticisms of dialectic elsewhere target particular audiences and uses, not argument as such.",
    },
    courses: ['phil-701'],
    sessions: [9],
    difficulty: 'advanced',
    tags: ['prokopton', 'moral progress', 'seneca', 'sage'],
  },

  // ── PHIL 701 Session 10 — Living according to nature ──
  {
    id: 'betegh-cosmological-ethics-2003',
    title: 'Cosmological Ethics in the Timaeus and Early Stoicism',
    author: 'Betegh, G.',
    year: 2003,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://ancphil.lsa.umich.edu/-/downloads/osap/24-Betegh.pdf',
    urlLabel: 'University of Michigan (free PDF)',
    description: "Oxford Studies in Ancient Philosophy 24, 273 to 302. Why Chrysippus tied the goal of life to the order of the cosmos, read alongside Plato's Timaeus.",
    proctor: {
      citation: "Gábor Betegh, \"Cosmological Ethics in the Timaeus and Early Stoicism\", Oxford Studies in Ancient Philosophy 24 (2003): 273-302.",
      argument: "Betegh argues that the close of Plato's Timaeus (90b to d), where one lives well by studying the motions of the heavens and bringing one's own reason into tune with them, lies behind Chrysippus's formula for the goal of life as Diogenes Laertius reports it. Both views treat human reason as akin to cosmic reason and the good life as understanding and imitating cosmic order. The key difference is what that understanding consists in: for Plato it leads to mathematics and dialectic, for the Stoics to a theology of a providential, rational cosmos.",
    },
    courses: ['phil-701'],
    sessions: [10],
    difficulty: 'advanced',
    tags: ['telos', 'nature', 'cosmos', 'chrysippus', 'timaeus'],
  },

  // ── PHIL 701 Session 13 — Synthesis and objections ──
  {
    id: 'long-academic-eloquence-de-finibus-2015',
    title: "Academic Eloquence and the End of Cicero's De Finibus",
    author: 'Long, A. G.',
    year: 2015,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://core.ac.uk/download/31299758.pdf',
    urlLabel: 'CORE (free PDF)',
    description: "Ancient Philosophy 35 (1), 183 to 198. Why Cicero leaves the contest between the Stoics and their critics undecided at the end of De Finibus, and what the way he stages it says about where he stands.",
    proctor: {
      citation: "A. G. Long, \"Academic Eloquence and the End of Cicero's De Finibus\", Ancient Philosophy 35.1 (2015): 183-198.",
      argument: "Long asks why Cicero leaves De Finibus undecided between the Stoic and Antiochean accounts of the highest good while still shaping the work so that it ends at the Academy. His answer is that Cicero is teaching readers to judge traditions as well as theories, by more than one criterion. On consistency the Stoics beat Antiochus, but on persuasiveness and eloquence the Academic tradition as a whole wins, so Cicero can favor the Academy's way of arguing without choosing a doctrine. The explanation does not rest on Cicero's scepticism.",
    },
    courses: ['phil-701'],
    sessions: [13],
    difficulty: 'advanced',
    tags: ['cicero', 'de finibus', 'antiochus', 'objections', 'academy'],
  },

  // ── PHIL 701–704 — General Stoicism ─────────────────────────
  {
    id: 'sep-stoicism',
    title: 'Stoicism',
    author: 'Baltzly, D.',
    year: 2023,
    type: 'encyclopedia',
    accessType: 'open-access',
    url: 'https://plato.stanford.edu/entries/stoicism/',
    urlLabel: 'Stanford Encyclopedia',
    description: 'Comprehensive overview of Stoic philosophy covering physics, logic, and ethics. Essential orientation reading for the Philosophy track.',
    courses: ['phil-701', 'phil-702', 'phil-703', 'phil-704', 'phil-705'],
    sessions: [],
    // PHIL 702 sessions 2 to 10 have their own Marcus reading below.
    skipSessions: { 'phil-701': [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13], 'phil-702': [2, 3, 4, 5, 6, 7, 8, 9, 10] },
    difficulty: 'introductory',
    tags: ['stoicism', 'overview', 'ethics', 'logic', 'physics'],
  },
  {
    id: 'sep-epictetus',
    title: 'Epictetus',
    author: 'Graver, M.',
    year: 2023,
    type: 'encyclopedia',
    accessType: 'open-access',
    url: 'https://plato.stanford.edu/entries/epictetus/',
    urlLabel: 'Stanford Encyclopedia',
    description: "Overview of Epictetus's life and philosophy including the dichotomy of control, the three disciplines, and the relationship between the Enchiridion and Discourses.",
    courses: ['phil-701', 'phil-703'],
    sessions: [],
    skipSessions: { 'phil-701': [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13] },
    difficulty: 'introductory',
    tags: ['epictetus', 'dichotomy', 'enchiridion', 'discourses'],
  },

  // ── PHIL 801: free papers by session ─────────────────────────
  // Added from the December 2026 accuracy check. Every link was opened and
  // shows the full paper free. The `proctor` summaries are in our own words,
  // written from the papers; an item without one was not read in full.
  // Licences: Bobzien and Dyckhoff 2019 is CC BY 4.0; Bobzien and Shogry 2020
  // is CC BY-NC-ND 4.0; the rest are author deposits under publisher
  // copyright, so link only.
  {
    id: 'bobzien-stoic-logic-companion-2003',
    title: 'Stoic Logic',
    author: 'Bobzien, S.',
    year: 2003,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philarchive.org/archive/BOBSL',
    urlLabel: 'PhilArchive (free PDF)',
    description: "Chapter 4 of The Cambridge Companion to the Stoics, ed. B. Inwood (Cambridge University Press), 85 to 123. A shorter version of the author's Cambridge History chapter: assertibles, the connectives, modality, arguments, the syllogistic and the arguments valid in the specific sense, in one sitting. The best first map of the whole course.",
    proctor: {
      citation: 'Susanne Bobzien, "Stoic Logic", in B. Inwood (ed.), The Cambridge Companion to the Stoics (Cambridge University Press, 2003): 85-123.',
      argument: "A compact survey of Stoic logic by the author of the reconstruction this course studies. It moves from sayables and assertibles through simple and non-simple assertibles and modality to arguments, then to the syllogistic with its indemonstrables and themata, and ends with the arguments valid in the specific sense. It gives the same account as her longer Cambridge History chapter with less of the evidence and the debate, so it suits a student who needs the whole system in view before working on one part of it.",
    },
    courses: ['phil-801'],
    sessions: [1],
    difficulty: 'intermediate',
    tags: ['stoic logic', 'overview', 'assertibles', 'indemonstrables', 'themata'],
  },
  {
    id: 'bobzien-stoic-syllogistic-1996',
    title: 'Stoic Syllogistic',
    author: 'Bobzien, S.',
    year: 1996,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philarchive.org/rec/BOBSS',
    urlLabel: 'PhilArchive (free PDF)',
    description: 'Oxford Studies in Ancient Philosophy 14, 133 to 192. The reconstruction this course tests: five kinds of indemonstrable argument and four themata, rebuilt from Diogenes Laertius, Sextus, Galen, Alexander and Simplicius. Sections 1 and 2 give the indemonstrables and the evidence for the themata, 3 and 4 the reconstructed rules and the method of analysis, 5 and 6 the comparison with modern logics and the question of completeness.',
    proctor: {
      citation: 'Susanne Bobzien, "Stoic Syllogistic", Oxford Studies in Ancient Philosophy 14 (1996): 133-192.',
      argument: "Bobzien reads the Stoic syllogistic as a system with two kinds of rule: the five accounts of the indemonstrables, which say which arguments are basic syllogisms, and four themata, by which any other syllogism is analysed back into indemonstrables. She reconstructs the themata from the few surviving formulations, taking Simplicius' version of the third as her guide and giving each rule a basic and an expanded form, and she shows that analysis runs backward, from the argument under test to the indemonstrables. Measured against modern systems, the result has no rule for adding idle premisses and needs at least two premisses in every argument, so she compares it with relevance and connexive logics, not with classical propositional logic. On completeness she holds that the Stoics aimed at something other than the modern property: at most, that the system captures every argument that is formally valid, built from the four Stoic connectives, free of redundant and duplicated premisses, not wholly hypothetical, and made up of self-evidently valid steps.",
    },
    courses: ['phil-801'],
    sessions: [1, 5, 6, 7, 8, 9, 13],
    difficulty: 'advanced',
    tags: ['syllogistic', 'indemonstrables', 'themata', 'analysis', 'completeness', 'relevance'],
  },
  {
    id: 'bobzien-logic-stoics-chhp-part-one-1999',
    title: 'Logic: The Stoics (part one)',
    author: 'Bobzien, S.',
    year: 1999,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philarchive.org/rec/BOBLTS',
    urlLabel: 'PhilArchive (free PDF)',
    description: "From chapter 5 of The Cambridge History of Hellenistic Philosophy (Cambridge University Press), 92 to 157; this first part runs to page 125. The standard survey of the theory of assertibles: what an assertible is, simple and non-simple assertibles, the truth conditions of the conditional, the conjunction and the disjunction, and Chrysippus' modal definitions. The Stoic criterion of validity is on page 123.",
    proctor: {
      citation: 'Susanne Bobzien, "Logic: The Stoics", part one, in K. Algra, J. Barnes, J. Mansfeld and M. Schofield (eds.), The Cambridge History of Hellenistic Philosophy (Cambridge University Press, 1999): 92-125.',
      argument: "Bobzien sets out the Stoic theory of assertibles, the items that are true or false and from which arguments are built. Assertibles are true or false at a time and can change their truth value; the simple ones divide into definite, indefinite and middle, and a negation is formed by putting the negative in front of the whole assertible. For the non-simple assertibles she gives the Stoic truth conditions: a conjunction is true when all its conjuncts are, Chrysippus' conditional is true when the contradictory of the consequent conflicts with the antecedent, and the disjunction is exclusive and exhaustive. Chrysippus' modal definitions build on Philo's and add a condition about external circumstances that do or do not hinder an assertible from being true. The part ends with the opening of the theory of arguments, where an argument is valid when the conditional from the conjunction of its premisses to its conclusion is true by Chrysippus' criterion.",
    },
    courses: ['phil-801'],
    sessions: [2, 3, 4],
    difficulty: 'advanced',
    tags: ['assertibles', 'conditionals', 'connectives', 'modality', 'validity'],
  },
  {
    id: 'bobzien-chrysippus-modal-logic-1993',
    title: "Chrysippus' Modal Logic and Its Relation to Philo and Diodorus",
    author: 'Bobzien, S.',
    year: 1993,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philarchive.org/rec/BOBCML',
    urlLabel: 'PhilArchive (free PDF)',
    description: "In K. Döring and T. Ebert (eds.), Dialektiker und Stoiker (Franz Steiner, 1993), 63 to 84. The paper behind this session's account of the Stoic modalities and the source of the scheme of inclusions the session reproduces. By its abstract, it reconstructs the modal systems of Philo, Diodorus and Chrysippus and argues that Chrysippus' own draws on both of his predecessors.",
    courses: ['phil-801'],
    sessions: [4],
    difficulty: 'advanced',
    tags: ['modality', 'master argument', 'philo', 'diodorus', 'chrysippus'],
  },
  {
    id: 'bobzien-logic-stoics-chhp-part-two-1999',
    title: 'Logic: The Stoics (part two)',
    author: 'Bobzien, S.',
    year: 1999,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philarchive.org/rec/BOBLTS-2',
    urlLabel: 'PhilArchive (free PDF)',
    description: 'From chapter 5 of The Cambridge History of Hellenistic Philosophy (Cambridge University Press), continued: pages 126 to 157. Arguments and their modes, the five indemonstrables, the themata and the dialectical theorem, analysis, and on 151 to 157 the arguments valid in the specific sense, the subsyllogistic and the unmethodically concluding. The account of validity and invalidity begins on the last pages of part one.',
    proctor: {
      citation: 'Susanne Bobzien, "Logic: The Stoics", part two, in K. Algra, J. Barnes, J. Mansfeld and M. Schofield (eds.), The Cambridge History of Hellenistic Philosophy (Cambridge University Press, 1999): 126-157.',
      argument: "Bobzien presents the Stoic syllogistic: the five types of indemonstrable argument and their modes, in which ordinal numbers stand for whole assertibles, and the themata and the dialectical theorem by which other syllogisms are analysed into indemonstrables. Analysis starts from the argument to be tested, and the system has no rule for adding or dropping duplicated or redundant premisses. The last section treats arguments the Stoics held valid without counting them syllogisms. Subsyllogistic arguments differ from a syllogism only in wording. For the unmethodically concluding arguments she suggests that a matching syllogism can be built by adding a conditional from the premisses to the conclusion, but that the ground of their validity is an unstated universal assumption, which she sees no reason to think the Stoics wanted added as a premiss. She also discusses Antipater's arguments with a single premiss and how Aristotle's Barbara would look in Stoic form.",
    },
    courses: ['phil-801'],
    sessions: [5, 6, 11],
    difficulty: 'advanced',
    tags: ['arguments', 'indemonstrables', 'themata', 'subsyllogistic', 'unmethodical'],
  },
  {
    id: 'bobzien-dyckhoff-analyticity-2019',
    title: 'Analyticity, Balance and Non-admissibility of Cut in Stoic Logic',
    author: 'Bobzien, S. & Dyckhoff, R.',
    year: 2019,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://link.springer.com/article/10.1007/s11225-018-9797-5',
    urlLabel: 'Springer (open access)',
    description: 'Studia Logica 107, 375 to 397. Proves that every derivation in the reconstructed Stoic system is analytic, so that whether an argument is a Stoic syllogism can be decided by a finite search, and that the general Cut rule is not admissible. Technical; read it with the reconstruction of 1996 open beside it.',
    proctor: {
      citation: 'Susanne Bobzien and Roy Dyckhoff, "Analyticity, Balance and Non-admissibility of Cut in Stoic Logic", Studia Logica 107 (2019): 375-397.',
      argument: "Bobzien and Dyckhoff treat the reconstructed Stoic system as a sequent calculus without thinning: the indemonstrables as axioms, the first thema, and cut rules whose first premiss has exactly two antecedents. They prove that every derivation is analytic, meaning that each formula removed by a cut already occurs inside the conclusion, so only finitely many formulae need be tried and the system is decidable. Two tests follow that every derivable argument must pass: a relevance test, on which no atom occurs only once, and balance tests on the positive and negative occurrences of its parts. They also give a derivable argument that has no derivation in which the first premiss of every cut is itself derived without cut, and they show that the general cut rule is not admissible in the Stoic system. They do not claim that the Stoics knew these results.",
    },
    courses: ['phil-801'],
    sessions: [8, 10],
    difficulty: 'advanced',
    tags: ['proof theory', 'themata', 'cut', 'decidability', 'analysis'],
  },
  {
    id: 'bobzien-stoic-sequent-logic-2019',
    title: 'Stoic Sequent Logic and Proof Theory',
    author: 'Bobzien, S.',
    year: 2019,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philarchive.org/archive/BOBSSL',
    urlLabel: 'PhilArchive (free PDF)',
    description: "History and Philosophy of Logic 40 (3), 234 to 265, in the author's manuscript. Restates the reconstruction of 1996 as a sequent system: the indemonstrables as axioms, the themata as rules run backward. The place to check this session's claims about proof search and about the kinship of the system with relevance logic.",
    proctor: {
      citation: 'Susanne Bobzien, "Stoic Sequent Logic and Proof Theory", History and Philosophy of Logic 40.3 (2019): 234-265.',
      argument: "Bobzien recasts her reconstruction as a sequent system: the indemonstrables are axiom schemata, the first thema is a form of contraposition, and the second, third and fourth themata are cut rules. Stoic analysis is then backward proof search, from the argument under test up to the axioms. The system has no thinning rule, and in every derivable argument the premisses and the conclusion share content, which puts it among the relevance logics and apart from classical logic. She suggests that a method for deciding whether an argument is a syllogism mattered more to the Stoics than completeness in the modern sense.",
    },
    courses: ['phil-801'],
    sessions: [9, 10],
    difficulty: 'advanced',
    tags: ['proof theory', 'sequent logic', 'themata', 'relevance', 'analysis'],
  },
  {
    id: 'bobzien-wholly-hypothetical-2000',
    title: 'Wholly Hypothetical Syllogisms',
    author: 'Bobzien, S.',
    year: 2000,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philarchive.org/archive/BOBWHS',
    urlLabel: 'PhilArchive (free PDF)',
    description: "Phronesis 45 (2), 87 to 137. The ancient history of the argument 'if A, B; if B, C; therefore if A, C', which this course meets as the argument the themata cannot reduce and as the form Barbara takes in Stoic dress. Follows it from Theophrastus through Alexander to the later commentators.",
    proctor: {
      citation: 'Susanne Bobzien, "Wholly Hypothetical Syllogisms", Phronesis 45.2 (2000): 87-137.',
      argument: "Bobzien traces the ancient theory of arguments built wholly from conditionals, of the form 'if A, B; if B, C; therefore if A, C'. Theophrastus gave them their first systematic treatment, and Alexander's account shows that they began inside term logic, with the letters standing for terms. Only later were they read as arguments about propositions, and the later tradition worked a few basic modes up into a much longer list. She finds no evidence that the Stoics marked these arguments off as a kind of their own.",
    },
    courses: ['phil-801'],
    sessions: [9, 11],
    difficulty: 'advanced',
    tags: ['wholly hypothetical', 'theophrastus', 'alexander', 'conditionals', 'peripatetic logic'],
  },
  {
    id: 'bobzien-shogry-multiple-generality-2020',
    title: 'Stoic Logic and Multiple Generality',
    author: 'Bobzien, S. & Shogry, S.',
    year: 2020,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philarchive.org/archive/BOBSLA',
    urlLabel: 'PhilArchive (free PDF)',
    description: "Philosophers' Imprint 20 (31), 1 to 42. Argues that the Stoic evidence holds the parts of a theory of multiple generality that needs no variables. The session works from a summary of this paper; this is the paper itself.",
    proctor: {
      citation: "Susanne Bobzien and Simon Shogry, \"Stoic Logic and Multiple Generality\", Philosophers' Imprint 20.31 (2020): 1-42.",
      argument: "Bobzien and Shogry argue that the surviving evidence contains the elements of a Stoic treatment of multiple generality that needs no variables, though not a finished theory. Predicates are treated as incomplete sayables with one place or two; indefinite assertibles such as 'someone is walking' do the work of existential statements, and universals are written as indefinite conditionals in which a second pronoun refers back to the first, as in 'if someone is walking, that one is moving'. Pairing indefinite expressions then yields sentences with two quantifiers. They mark the limits of their case: the evidence is fragmentary and mostly second hand, and no predicate with three places is attested.",
    },
    courses: ['phil-801'],
    sessions: [11],
    difficulty: 'advanced',
    tags: ['generality', 'indefinite assertibles', 'predicates', 'anaphora', 'quantification'],
  },
  {
    id: 'bobzien-epistemic-vagueness-2002',
    title: 'Chrysippus and the Epistemic Theory of Vagueness',
    author: 'Bobzien, S.',
    year: 2002,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philarchive.org/archive/BOBCAT',
    urlLabel: 'PhilArchive (free PDF)',
    description: "Proceedings of the Aristotelian Society 102, 217 to 238. The paper this session is built on, and the place to check every page and note number the session gives. Argues against Williamson's reading of Chrysippus as the first epistemicist about vagueness.",
    proctor: {
      citation: 'Susanne Bobzien, "Chrysippus and the Epistemic Theory of Vagueness", Proceedings of the Aristotelian Society 102 (2002): 217-238.',
      argument: "Bobzien argues that Chrysippus did not hold an epistemic theory of vagueness of the kind Williamson finds in him. Stoic bivalence belongs to assertibles and not to every sentence, so it does not follow that each step of a Sorites has a truth value we cannot know; the evidence offered for a sharp but hidden cut-off does not show one; and falling silent was a recognised move in question and answer argument, not a report of ignorance. If Chrysippus had a view, she holds, it was a non-epistemic one on which some borderline sentences express no assertible and so have no truth value, and anything he said about higher orders of vagueness would not decide between that and an unknowable cut-off. She grants that the evidence is too thin to reconstruct his position in full.",
    },
    courses: ['phil-801'],
    sessions: [12],
    difficulty: 'advanced',
    tags: ['vagueness', 'sorites', 'bivalence', 'epistemicism', 'chrysippus'],
  },
  // ── PHIL 702: free reading by session ────────────────────────
  // Added from the December 2026 accuracy check. Every link was opened and
  // shows the full text free. The `proctor` summaries are in our own words,
  // written from the texts; an item without one was not read to the end
  // (Han-Pile 2011, Klein 2016). No good free paper on Marcus and death was
  // found for session 7, which has the Stanford entry only.
  // Licences: Sellars 2022 (Aitia) is CC BY-NC-ND 4.0, which allows unchanged
  // copies for non-commercial use only; the rest are author deposits or
  // encyclopedia entries under copyright, so link only. None is loaded as text.
  // Three papers already listed for PHIL 701 are shared with this course from
  // their entries above: Sellars 2017 (sessions 1 and 11), Klein 2015 (session 3)
  // and Sellars 2018 (sessions 5 and 10).
  {
    id: 'sep-marcus-aurelius',
    title: 'Marcus Aurelius',
    author: 'Kamtekar, R.',
    year: 2025,
    type: 'encyclopedia',
    accessType: 'open-access',
    url: 'https://plato.stanford.edu/entries/marcus-aurelius/',
    urlLabel: 'Stanford Encyclopedia',
    description: "The Stanford entry on Marcus, first published in 2010 and revised in March 2025. Section 1.1 weighs Hadot's three disciplines against Christopher Gill's reading; section 2.1 asks what a Stoic deliberates about if only virtue is good (sessions 3 and 4); section 3 covers justice and the cosmic city (session 9); 4.1 the choice between providence and atoms (sessions 7 and 8); 4.2 what it means to erase an impression (session 5). The best single companion to the course, and a check on Hadot.",
    proctor: {
      citation: 'Rachana Kamtekar, "Marcus Aurelius", Stanford Encyclopedia of Philosophy (first published 2010, substantive revision March 31, 2025).',
      argument: "Kamtekar reads the Meditations as a private, therapeutic text whose sayings should be read for their moral purpose, and she reports both Hadot's view that Marcus organises his thought by Epictetus's disciplines of desire, impulse and assent and Gill's alternative account in terms of several recurring strands. She then asks how a Stoic can decide what to do when only virtue is good and everything else is indifferent, and answers that Marcus, like Cicero, takes the content of right action from justice and citizenship, with the cosmos understood as a city. Justice for Marcus is acting for the good of that city; piety is welcoming what happens as part of a providentially ordered whole. She disputes Hadot's division of impulse as active and desire as passive, on the ground that desire is a kind of impulse. On the recurring alternative of providence or atoms she argues that Marcus is not seriously open to Epicurean physics and uses the alternative to check his own grumbling. On erasing impressions she finds Hadot's reading closer to existentialism than to Stoicism and suggests that Marcus means replacing an impression with a better grounded one, by breaking a thing down into its parts or by placing it in the whole.",
    },
    courses: ['phil-702'],
    sessions: [],
    difficulty: 'intermediate',
    tags: ['marcus aurelius', 'meditations', 'three disciplines', 'justice', 'providence', 'impressions'],
  },
  {
    id: 'iep-marcus-aurelius',
    title: 'Marcus Aurelius',
    author: 'Sellars, J.',
    year: 2002,
    type: 'encyclopedia',
    accessType: 'open-access',
    url: 'https://iep.utm.edu/marcus',
    urlLabel: 'Internet Encyclopedia of Philosophy',
    description: "A short, plain introduction by a leading scholar of Roman Stoicism, written in 2002. Sections 1 and 2 give the life and the history of the notebook; 3c sets out the three areas of training taken from Epictetus; 3d treats the Meditations as written exercises; 3e covers the point of view of the cosmos. Read 3c beside Sellars's 2022 paper listed under session 2, where he changes his mind about how the three areas map onto physics, ethics and logic.",
    proctor: {
      citation: 'John Sellars, "Marcus Aurelius", Internet Encyclopedia of Philosophy (written 2002).',
      argument: "Sellars presents the Meditations as a personal notebook, probably written on campaign in the early 170s, and as a set of practical exercises, to be judged by the ancient view of philosophy as a way of life. He treats Epictetus as the best guide to its background. Following Hadot, he sets out Epictetus's three areas of training, which concern desire and aversion, impulse to act, and assent, and maps them onto Stoic physics, ethics and logic. He describes the entries as written exercises whose repetition habituates the mind, a second stage of education after doctrine has been learned. He ends with the recurring exercise of viewing things from the standpoint of the whole cosmos, which he ties to Stoic ideas of flux, to the claim that judgements cause unhappiness, and to the cosmos as a single living being. Note for the Proctor: in his 2022 paper Sellars argues against the mapping onto physics, ethics and logic that this entry gives.",
    },
    courses: ['phil-702'],
    sessions: [1, 2, 6],
    difficulty: 'introductory',
    tags: ['marcus aurelius', 'meditations', 'epictetus', 'three topoi', 'exercises', 'view from above'],
  },
  {
    id: 'sellars-marcus-spiritual-exercises-2023',
    title: 'Marcus Aurelius and the Tradition of Spiritual Exercises',
    author: 'Sellars, J.',
    year: 2023,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://core.ac.uk/download/386103707.pdf',
    urlLabel: 'CORE (free PDF, author preprint)',
    description: "From M. Garani, D. Konstan and G. Reydams-Schils (eds.), The Oxford Handbook of Roman Philosophy (Oxford University Press, 2023), 74 to 86. Where the idea of the Meditations as exercises comes from and what the exercises are: the notebook written to oneself, the earlier tradition in Musonius, Seneca and the Pythagorean Golden Verses, then the morning rehearsal of 2.1, the view from above and the physical description of things. The closest free match to this session's claim, and the background for session 6.",
    proctor: {
      citation: 'John Sellars, "Marcus Aurelius and the Tradition of Spiritual Exercises", in M. Garani, D. Konstan and G. Reydams-Schils (eds.), The Oxford Handbook of Roman Philosophy (Oxford University Press, 2023): 74-86.',
      argument: "Sellars places the Meditations in an older tradition of philosophical exercises. He starts from the work as a private notebook addressed to its author and from Hadot's description of it as spiritual exercises, a label borrowed from Ignatius of Loyola. He then traces exercises of this kind before Marcus: Musonius Rufus on training, Seneca's report of Sextius's nightly self-examination, the Pythagorean Golden Verses, and Cynic and early Stoic precedents. In the Meditations he picks out writing itself as an exercise, the morning rehearsal of difficult people in 2.1 as a premeditation of future evils that goes back through Cicero to Chrysippus, the view from above in Book 7, and the practice of describing things in bare physical terms, as in 6.13 and 3.11. He concludes that these exercises supplement philosophical theory and help to digest it; they do not replace it.",
    },
    courses: ['phil-702'],
    sessions: [1, 6],
    difficulty: 'intermediate',
    tags: ['marcus aurelius', 'spiritual exercises', 'hadot', 'premeditation', 'view from above', 'askesis'],
  },
  {
    id: 'sellars-three-topoi-2022',
    title: 'Revisiting the three topoi in Dissertationes 3.2',
    author: 'Sellars, J.',
    year: 2022,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://journals.openedition.org/aitia/10498',
    urlLabel: 'Aitia on OpenEdition (free, CC BY-NC-ND 4.0)',
    description: "Aitia 12 (2022). A counterweight to Hadot's chapter for this session. Hadot and A. A. Long hold that Epictetus's three areas of training match the three parts of Stoic philosophy, with desire paired with physics, action with ethics and assent with logic, and Hadot makes that scheme the key to the Meditations. Sellars argues that the three areas are ordered stages of training, sets a second and different list of three from the last chapter of the Enchiridion beside them, and doubts that the scheme was as central to Epictetus as modern accounts make it.",
    proctor: {
      citation: 'John Sellars, "Revisiting the three topoi in Dissertationes 3.2", Aitia 12 (2022), https://doi.org/10.4000/aitia.10498.',
      argument: "Sellars re-examines the three areas of training that Epictetus lists in Discourses 3.2: desire and aversion, impulse and appropriate action, and assent. He surveys the view, hesitant in Bonhöffer and others and defended firmly by Hadot and then by A. A. Long, that the three correspond to Stoic physics, ethics and logic, and he notes that he once followed Hadot on this himself. Against it he argues that Epictetus presents the three as stages in a fixed order: the first is the most urgent because it deals with the passions that stop us listening to reason, and the third belongs only to those already making progress. The three parts of philosophy, by contrast, were taught in various orders with no agreed starting point. The first area deals with emotions, which no single part of philosophy covers, and the first two can be read as a division inside ethics between inner state and outward conduct. He then compares the three areas of Enchiridion 52, which are applying principles, proving them, and examining what a proof is, and argues that these are a different set and do not match the three parts either. He concludes that the scheme of Discourses 3.2 may be less central to Epictetus than modern accounts suggest, and he records his disagreement with Hadot's use of it as the key to the Meditations.",
    },
    courses: ['phil-702'],
    sessions: [2],
    difficulty: 'advanced',
    tags: ['epictetus', 'three topoi', 'three disciplines', 'hadot', 'parts of philosophy'],
  },
  {
    id: 'brennan-reservation-2000',
    title: 'Reservation in Stoic Ethics',
    author: 'Brennan, T.',
    year: 2000,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://philarchive.org/archive/BRERIS',
    urlLabel: 'PhilArchive (free PDF)',
    description: "Archiv für Geschichte der Philosophie 82, 149 to 177. The standard discussion of the reserve clause, the Stoic habit of intending a thing if nothing prevents it. Brennan attacks the usual account, on which the clause is built into the impulse and makes it impossible to frustrate, and offers a simpler one. Read it against this session's treatment of acting with reservation, and again in session 8, where the same idea underlies welcoming obstacles.",
    proctor: {
      citation: 'Tad Brennan, "Reservation in Stoic Ethics", Archiv für Geschichte der Philosophie 82 (2000): 149-177.',
      argument: "Brennan examines the Stoic practice of acting with reservation, found in Epictetus, Seneca and Marcus. The standard view, which he attributes to Inwood, Long and Sedley, and Nussbaum, is that a reserved impulse contains a conditional clause, such as if nothing prevents it, so that the impulse can never be frustrated. He raises several problems for this: what exactly the clause governs, how it fits the Stoic account of the conditional, how it sits with Stoic fatalism, and what follows from it by contraposition. His own proposal is that the impulse itself is simple and unconditional, and that reservation is a belief held alongside it about the future, namely that things may turn out otherwise. That belief does not prevent failure; it prevents the agent from going on wanting the thing once it has failed. He also denies that reservation is what separates the sage's impulses from emotions, or that it defines selecting indifferents as opposed to treating them as goods.",
    },
    courses: ['phil-702'],
    sessions: [4, 8],
    difficulty: 'advanced',
    tags: ['reserve clause', 'hupexairesis', 'impulse', 'action', 'fate'],
  },
  {
    id: 'sellars-point-of-view-cosmos-1999',
    title: 'The Point of View of the Cosmos: Deleuze, Romanticism, Stoicism',
    author: 'Sellars, J.',
    year: 1999,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://plijournal.com/files/sellars_pli_8.pdf',
    urlLabel: 'Pli (free PDF)',
    description: "Pli: The Warwick Journal of Philosophy 8, 1 to 24. Most of this paper is about Deleuze and the German Romantics, so read the sections on Stoicism and on Hadot and skim the rest. Those sections set out the cosmic standpoint in Marcus from Meditations 2.17 and 12.32 and report Hadot's answer to the claim that the visions of the Meditations came from opium.",
    proctor: {
      citation: 'John Sellars, "The Point of View of the Cosmos: Deleuze, Romanticism, Stoicism", Pli: The Warwick Journal of Philosophy 8 (1999): 1-24.',
      argument: "The paper as a whole reads Deleuze and Friedrich Schlegel through the Stoic idea of seeing things from the standpoint of the cosmos, and most of it concerns those two authors. The part that bears on this course sets out the Stoic version from Marcus, using Meditations 2.17 and 12.32 against the background of Stoic physics, on which the individual is a part of a single living whole. It also reports Hadot's rebuttal of Thomas Africa's suggestion that Marcus's visions of the cosmos were the effect of opium: for Hadot they are deliberate exercises with a long philosophical history. Point members to the sections on Stoicism and on Hadot.",
    },
    courses: ['phil-702'],
    sessions: [6],
    difficulty: 'advanced',
    tags: ['view from above', 'cosmos', 'hadot', 'stoic physics', 'deleuze'],
  },
  {
    id: 'han-pile-nietzsche-amor-fati-2011',
    title: 'Nietzsche and Amor Fati',
    author: 'Han-Pile, B.',
    year: 2011,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://repository.essex.ac.uk/1709/',
    urlLabel: 'University of Essex repository (free PDF, author draft)',
    description: "European Journal of Philosophy 19, 224 to 261; the free copy is the author's draft. The phrase amor fati is Nietzsche's and not a Stoic's, as this session says, and this is the fullest free study of what he meant by it. Mostly on Nietzsche, beginning from The Gay Science 276, with a comparison to the Stoic attitude to fate, which it treats as closer to detached endurance than to love. Useful for testing how far the modern phrase fits Marcus.",
    courses: ['phil-702'],
    sessions: [8],
    difficulty: 'advanced',
    tags: ['amor fati', 'nietzsche', 'fate', 'acceptance'],
  },
  {
    id: 'klein-oikeiosis-2016',
    title: 'The Stoic Argument from Oikeiōsis',
    author: 'Klein, J.',
    year: 2016,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://colgate.edu/media/2576/download',
    urlLabel: "Author's page at Colgate (free PDF)",
    description: "Oxford Studies in Ancient Philosophy 50, 143 to 200. The fullest free study of oikeiōsis, the doctrine behind this session's widening circle. Klein goes through the sources (Diogenes Laertius 7.85 to 86, Cicero, Hierocles and Seneca's Letter 121) and the two standard readings, and proposes that an animal's first impulse is to preserve its own ruling faculty, so that the usual split between a personal and a social kind of oikeiōsis misleads. Long and demanding.",
    courses: ['phil-702'],
    sessions: [9],
    difficulty: 'advanced',
    tags: ['oikeiosis', 'appropriation', 'hierocles', 'cicero', 'community'],
  },
  {
    id: 'vogt-anger-seneca-2006',
    title: "Anger, Present Injustice and Future Revenge in Seneca's De Ira",
    author: 'Vogt, K. M.',
    year: 2006,
    type: 'paper',
    accessType: 'open-access',
    url: 'https://katjavogt.github.io/wp-content/uploads/paper-vogt-anger-injustice-revenge-seneca.pdf',
    urlLabel: "Author's site (free PDF)",
    description: "From K. Volk and G. D. Williams (eds.), Seeing Seneca Whole (Brill, 2006), 57 to 74. What anger is on the Stoic account and why it is always a mistake. Vogt explains Seneca's three movements, from the first involuntary jolt, through the judgement that revenge is right, to the state that has thrown off reason, and shows why anger is hard to fit into the Stoic table of emotions. The theory behind this session's reading of Meditations 11.18 and of Seneca's On Anger.",
    proctor: {
      citation: 'Katja Maria Vogt, "Anger, Present Injustice and Future Revenge in Seneca\'s De Ira", in K. Volk and G. D. Williams (eds.), Seeing Seneca Whole: Perspectives on Philosophy, Poetry and Politics (Brill, 2006): 57-74.',
      argument: "Vogt asks what kind of emotion anger is for the Stoics. The Stoic classification sorts emotions by whether they concern a present or a future good or evil, and anger fits it awkwardly, because it is a desire for a future good, revenge, that arises from the judgement that one has been wronged now. She compares this with the treatment of anger in Plato and Aristotle. She then sets out Seneca's account of three movements: a first involuntary movement at the impression of injury, which is not yet anger; a second, voluntary one, the judgement that one has been wronged and that it is right to take revenge; and a third that is out of control and wants revenge whatever the case. On her reading the action that comes from anger is irrational because the angry person never assents to a particular, considered plan of action; they are carried by the thought that revenge must be had.",
    },
    courses: ['phil-702'],
    sessions: [9],
    difficulty: 'intermediate',
    tags: ['anger', 'seneca', 'de ira', 'emotions', 'assent', 'revenge'],
  },
];

export function getLibraryForCourse(courseId: string): LibraryItem[] {
  return LIBRARY_ITEMS.filter(item => item.courses.includes(courseId));
}

export function getLibraryForSession(courseId: string, sessionNumber: number): LibraryItem[] {
  return LIBRARY_ITEMS.filter(item =>
    item.courses.includes(courseId) &&
    (item.sessions.length === 0 || item.sessions.includes(sessionNumber)) &&
    !(item.skipSessions?.[courseId] ?? []).includes(sessionNumber)
  );
}

export function getLibraryByTag(tag: string): LibraryItem[] {
  return LIBRARY_ITEMS.filter(item => item.tags.includes(tag.toLowerCase()));
}
