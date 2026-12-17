// The landing-card content the PHIL course page shows for a session its course
// data file does not carry. PHIL 701 Session 1 (Hadot as entry) lives only
// here. Moved out of app/dashboard/courses/[courseId]/page.tsx, unchanged, so
// the app's native lesson reader (lib/app-academy.ts) reads the same text the
// web page renders.

export interface SessionContent {
  quote: string;
  quoteSource: string;
  intro: string[];
  readings: string[];
  prompt: string;
  practiceAssignment?: {
    coreIdea: string;
    assignment: string;
    duration: string;
    greekTerms?: string;
  };
}

export interface CourseContent {
  code: string;
  shortTitle: string;
  fullTitle: string;
  assignedText: string;
  sessions: Record<number, SessionContent>;
}

export const COURSE_CONTENT: Record<string, CourseContent> = {
  'phil-701': {
    code: 'PHIL 701',
    shortTitle: "The Art of Living\n— Foundations",
    fullTitle: "The Art of Living — Foundations",
    assignedText: 'Epictetus — Enchiridion',
    sessions: {
      1: {
        quote: '“Ancient philosophy proposed to mankind an art of living. By contrast, modern philosophy appears above all as the construction of a technical discourse.”',
        quoteSource: '— Pierre Hadot, Philosophy as a Way of Life',
        intro: [
          'This is the first seminar of your philosophical formation. Before you encounter any primary Stoic text — before Marcus, Epictetus, or Seneca — you will encounter a question: what is philosophy for? The question is not rhetorical. How you answer it will determine what kind of reader you become.',
          'Pierre Hadot argued that modern scholarship had fundamentally misread what the Greeks and Romans were doing. Philosophy, for the ancients, was a set of exercises aimed at transforming the self — what Hadot called spiritual exercises: attention, meditation, examination of conscience, the view from above, the preparation for death.',
          'PHIL 701 begins with Hadot because his framework is the interpretive lens for everything that follows. Stoic ethics is not a doctrine you learn in order to pass an examination; it is a set of disciplines you practice in order to become a certain kind of person.',
        ],
        readings: [],
        prompt: 'Hadot argues that ancient philosophy was not a body of doctrine to be learned but a set of exercises to be practiced. If he is right, what becomes of philosophy as we have inherited it in the modern university? And what would it mean to enter this program as a practitioner rather than a reader?',
        practiceAssignment: {
          coreIdea: 'Philosophy is not an academic discipline — it is a way of life. The question is not what Stoicism says but how you will live.',
          assignment: 'Before the next session: identify one thing you did today on autopilot — a reaction, a habit, a choice — that you never consciously examined. Write one sentence about it: what was the impression, what did you do, and what would you have done if you had stopped to think? This is your first act of philosophy.',
          duration: '5 min, once',
        },
      },
    },
  },
  'phil-702': {
    code: 'PHIL 702',
    shortTitle: "Living the Practice\n— Marcus Aurelius",
    fullTitle: "Living the Practice — Marcus Aurelius",
    assignedText: 'Marcus Aurelius — Meditations',
    sessions: {
      1: {
        quote: '“If you are distressed by anything external, the pain is not due to the thing itself, but to your estimate of it; and this you have the power to revoke at any moment.”',
        quoteSource: '— Marcus Aurelius, Meditations VIII.47',
        intro: [
          'The Meditations are not a treatise. They were never intended to be read. Marcus wrote to himself, in private, in a language that was not his native tongue, at the edge of the empire. They are a record of a man trying — and failing, and trying again — to live according to what he believed.',
          'This course reads the Meditations as a philosophical practice, not as a body of doctrine. The central question is not what Marcus believed but what he was doing when he wrote. Hadot’s answer: he was performing spiritual exercises. We will test that thesis book by book.',
          'You are not here to summarize. You are here to argue about what the text actually says, what it means, and whether the practice it embodies is coherent.',
        ],
        readings: [
          'Marcus Aurelius, Meditations, Books I–II (Gregory Hays translation)',
          'Hadot, The Inner Citadel, Chapters 1–2',
        ],
        prompt: 'Marcus writes to himself in the second person — “the pain is not due to the thing itself, but to your estimate of it; and this you have the power to revoke at any moment.” Why? What does this grammatical choice tell us about the nature of the exercise he is performing? Is he persuading himself, commanding himself, or something else entirely?',
      },
    },
  },
  'phil-703': {
    code: 'PHIL 703',
    shortTitle: "The School of\nEpictetus",
    fullTitle: "The School of Epictetus",
    assignedText: 'Epictetus — Discourses',
    sessions: {
      1: {
        quote: '“We must make the best use that we can of the things which are in our power, and use the rest according to their nature.”',
        quoteSource: '— Epictetus, Discourses I.1 (tr. George Long)',
        intro: [
          'Epictetus was a slave. This is not incidental biographical detail — it is the origin of his philosophy. His entire system is built around a single distinction: what is up to us and what is not. For a man who could not control his own body, this distinction was not abstract.',
          'The Discourses were not written by Epictetus but recorded by his student Arrian. We are reading notes from a classroom. The voice is direct, sometimes harsh, often comic. Epictetus had no patience for students who wanted to discuss philosophy rather than practice it.',
          'This course reads the Discourses as a curriculum. Each book develops a specific aspect of the three disciplines. Your task is not to agree with Epictetus but to understand exactly what he is claiming — and then to examine whether the claim holds.',
        ],
        readings: [
          'Epictetus, Discourses, Book I (Robin Hard translation)',
          'Epictetus, Enchiridion (full)',
        ],
        prompt: 'Epictetus claims that freedom is available to everyone, including slaves. This is either one of the most profound insights in the history of philosophy or a dangerous rationalization of injustice. Which is it? Defend your answer.',
      },
    },
  },
  'phil-704': {
    code: 'PHIL 704',
    shortTitle: "The Examined\nCorrespondence — Seneca",
    fullTitle: "The Examined Correspondence — Seneca",
    assignedText: 'Seneca — Letters to Lucilius',
    sessions: {
      1: {
        quote: '“Omnia, Lucili, aliena sunt, tempus tantum nostrum est.”\n“Nothing, Lucilius, is ours, except time.”',
        quoteSource: '— Seneca, Epistulae I.1',
        intro: [
          'Seneca was a hypocrite. He wrote about poverty while living in extraordinary wealth. He wrote about the tranquility of retirement while serving at the court of Nero. He knew it. He said so. This course takes his hypocrisy seriously — not as an excuse to dismiss him, but as the central philosophical problem of his work.',
          'The Letters to Lucilius are the product of Seneca’s final years, written in the knowledge that Nero would eventually require his death. They are one of the great documents of a man trying to get his philosophy straight before it is too late.',
          'We read Seneca not to learn what to think about time, friendship, and death, but to watch a first-rate mind struggle with questions it cannot fully resolve. That is the nature of the exercise.',
        ],
        readings: [
          'Seneca, Letters to Lucilius, Letters 1–5 (Margaret Graver / A. A. Long translation)',
          'Seneca, On the Shortness of Life (full)',
        ],
        prompt: 'Seneca opens the Letters by telling Lucilius to “hold every hour in your grasp,” to “gather and save” his time. But he also says that the present moment is all we truly possess. Are these claims consistent? What is Seneca’s actual theory of time?',
      },
    },
  },
  'phil-706': {
    code: 'PHIL 706',
    shortTitle: "The Impossibility\nof Willing Evil",
    fullTitle: 'The Impossibility of Willing Evil',
    assignedText: 'Plato, Epictetus, Seneca (De Ira), Marcus Aurelius',
    sessions: {
      1: {
        quote: '“if the pleasant is the good, nobody does anything under the idea or conviction that some other thing would be better and is also attainable, when he might do the better.”',
        quoteSource: '— Plato, Protagoras 358b–c (tr. Jowett)',
        intro: [
          'This course assembles one argument across seven sessions: all anger is unnecessary because no one does wrong willingly. Anger presupposes that the offender knowingly chose evil; Socratic intellectualism denies that this ever happens; therefore anger always rests on a false judgment — and what rests on a false judgment can be eliminated, not merely managed.',
          'The argument begins about a century before the Stoa, in three Platonic dialogues where Socrates defends the most counterintuitive claim in ancient ethics: virtue is knowledge, vice is ignorance, and nobody has ever done wrong while seeing it clearly as wrong.',
          'Your task is not yet to believe the thesis. It is to understand exactly what it claims, why Socrates thought it followed from the structure of desire itself — and to carry, unresolved, the strongest objection: "I knew it was wrong and did it anyway."',
        ],
        readings: [],
        prompt: "Socrates claims that no one does wrong willingly — that every wrongdoer pursues an apparent good and misses the real one. Ordinary experience seems to refute this daily: we say 'I knew it was wrong and did it anyway.' State the intellectualist thesis precisely, and then state the akrasia objection in its strongest form. Which do you currently believe, and what would change your mind?",
      },
    },
  },
  'phil-707': {
    code: 'PHIL 707',
    shortTitle: "The Prokopton in\nthe Digital Age",
    fullTitle: 'The Prokopton in the Digital Age',
    assignedText: 'Epictetus, Seneca (Letters), Musonius Rufus',
    sessions: {
      1: {
        quote: '“Every habit and faculty is maintained and increased by the corresponding actions... If then you wish not to be of an angry temper, do not feed the habit: throw nothing on it which will increase it.”',
        quoteSource: '— Epictetus, Discourses 2.18',
        intro: [
          'Modern technologies and markets are industrial-scale phantasia machines — systems engineered to present false impressions of the good faster and more persistently than an untrained prohairesis can examine them.',
          'Epictetus faced the orator, the flatterer, and the mob — artisanal producers of false impressions. You face an industry: impressions professionally designed, A/B-tested against millions of nervous systems, and delivered at a cadence calibrated to arrive faster than examination.',
          'The Stoic response is not retreat but trained assent: the same doctrine, harder conditions. This course ends with a rule of life, a completed fast, and a defended framework — the first course in this Academy whose completion requires lived time, not just dialogue.',
        ],
        readings: [],
        prompt: 'Take one interface element you touched today — a notification badge, an infinite scroll, an autoplay countdown. Describe it as an engineered impression: who designed it, what good does it present as yours for the taking, and what does its timing tell you about whose interests the design serves? Then say what a trained assent to it would look like — and whether abstinence alone would count as training.',
      },
    },
  },
  'phil-801': {
    code: 'PHIL 801',
    shortTitle: "Chrysippus'\nSyllogistic",
    fullTitle: "Chrysippus' Syllogistic: Reconstruction, Evidence, Proof",
    assignedText: 'Diogenes Laertius VII, Sextus Empiricus, Alexander of Aphrodisias, Apuleius, Simplicius, Galen; Bobzien, Stoic Syllogistic (1996)',
    sessions: {
      1: {
        quote: '“All syllogisms are either indemonstrable or reducible to the indemonstrables by one or more of the themata.”',
        quoteSource: '— Diogenes Laertius, Lives VII.78 (after Hicks)',
        intro: [
          "PHIL 705 taught what Stoic logic says. This seminar asks how we know. The logic survives in a doxographer's abridgement, in a sceptic's refutation, in Peripatetic commentators with their own purposes, and in manuscripts that editors have emended. Every modern account of it is a reconstruction, and the reconstructions disagree.",
          "The course has one spine, Bobzien's Stoic Syllogistic (1996), and one laboratory, the Themata project, where rival reconstructions are encoded and run against the ancient verdicts. You will read the Greek, judge the scholars, derive by hand, and test what you believe against what the sources will bear.",
          'The assessment is written work graded against the texts: derivations, source notes with loci, objection and reply against a named position, and a research paper defended in a viva. There is no multiple choice in this course and no credit for recitation.',
        ],
        readings: [],
        prompt: 'Take the sentence from Diogenes Laertius quoted above. Who is speaking, from what source, and what would have to be true of the themata for the sentence to be a completeness claim rather than a definition of "syllogism"? Say what the sentence can establish on its own and what it cannot.',
      },
    },
  },
};
