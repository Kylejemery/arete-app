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
    proctor: {
      citation: "Jacob Klein, \"Making Sense of Stoic Indifferents\", Oxford Studies in Ancient Philosophy 49 (2015).",
      argument: "Klein rejects three readings of preferred indifferents: that they differ from virtue only in degree, that they are tools for virtue, and that they have value of their own that could compete with virtue. His proposal is that their value is epistemic, not practical. Because even the sage acts without knowing what fate holds, the fact that health or wealth is according to nature is evidence about which action is appropriate: a defeasible reason to believe a choice fits nature, not a reason to want the thing for itself.",
    },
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
