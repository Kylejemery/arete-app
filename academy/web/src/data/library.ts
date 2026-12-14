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
  skipSessions?: Record<string, number[]>; // course id -> sessions where a whole-course item is left out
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
    courses: ['phil-701'],
    sessions: [1],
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
    courses: ['phil-701'],
    sessions: [2],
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
    courses: ['phil-701'],
    sessions: [6],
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
    skipSessions: { 'phil-701': [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 13] },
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
