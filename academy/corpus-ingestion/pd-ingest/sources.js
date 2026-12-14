// pd-ingest/sources.js — the Long 2002, ch. 2 batch.
//
// One entry per staged source (a translation and its original are two
// sources linked by citation). Decisions recorded here were made by Kyle on
// 2026-09-26 (docs/corpus/PUBLIC_DOMAIN_INGESTION_PROPOSAL.md, section 7).
//
// Fields beyond the staging columns:
//   urls         pages to fetch, in reading order. Empty = not located yet;
//                `discover` says how, and stage.js reports it pending.
//   parser       'lacuscurtius' | 'numbered' | 'ia-ocr'
//   parse        options for the parser (patterns, cite normaliser, parent).
//                A null citeId means the citation pattern has not been read
//                off a real page yet: stage.js runs --inspect and stops.
//   expect       strings the fetched source must contain: the translator
//                check the spec asks for ("verify it is Oldfather").
//   parallelOf   slug of the translation an original is aligned to.
//   supersedes   live rag_corpus rows promote.js deprecates in favour of this:
//                { author, work, translator (null matches null), locatorLike? }.
//   registrations  question-map rows promote.js writes (Part 5, rule 4).
//                Originals aligned to a translation are the same work and are
//                not registered twice.
//
// Every URL below is unverified: the session that wrote this file had no
// route to any of the hosts. A wrong URL fails as HTTP 404 and is logged as
// skipped with the reason, never guessed around.

const BATCH = 'long2002-ch2';
const PD_US = 'public_domain_us';
const SCHOLARSHIP_BATCH = 'stoic-scholarship-2026-09';
const SCHOLARSHIP_CITED_BY = ['Uploaded by Kyle, 2026-09-28'];

const LC = 'https://penelope.uchicago.edu/Thayer';
const moraliaCite = { citeId: /^\d{1,4}[A-F]$/ }; // Stephanus-style page+letter, never a bare note number

// DL Book VI lives, by Hicks's section numbers. Used only to keep a chunk
// inside one life and to label it; the citation is the section number itself.
const DL6_LIVES = [
  [1, 19, 'Antisthenes'], [20, 81, 'Diogenes'], [82, 83, 'Monimus'], [84, 84, 'Onesicritus'],
  [85, 93, 'Crates'], [94, 95, 'Metrocles'], [96, 98, 'Hipparchia'], [99, 101, 'Menippus'],
  [102, 102, 'Menedemus'], [103, 105, 'Cynic doctrines'],
];
function dl6Life(cite) {
  const n = Number(String(cite).split('.')[1]);
  const hit = DL6_LIVES.find(([a, b]) => n >= a && n <= b);
  return hit ? hit[2] : null;
}

// Taylor's headings for Hierocles' seven fragments, as printed (1822).
const HIEROCLES_FRAGMENTS = {
  1: 'How we ought to conduct ourselves towards the Gods',
  2: 'How we ought to conduct ourselves towards our country',
  3: 'After what manner we ought to conduct ourselves towards our parents',
  4: 'On fraternal love',
  5: 'On wedlock',
  6: 'How we ought to conduct ourselves towards our [other] kindred',
  7: 'On economics',
};

// Schopenhauer: The translators' own corrections to vol. 1, from "Corrigenda and Addenda in
// Vol. I." at the end of vol. 3, where the Gutenberg text does not already
// carry them. Each is anchored on its printed context so it can match once.
// The ones left out, and why, are in the admission record.
const SCHOPENHAUER_VOL1_CORRIGENDA = [
  [/pancorum/, 'paucorum', 'p. xiv: pancorum → paucorum'],
  [/alchemists/, 'adepts', 'p. xix: alchemists → adepts'],
  [/will appeal to any\s+thinking\s+mind, no matter when it comprehends it,/, 'will also some time be comprehended by another thinking mind,', 'p. xxi: "will appeal to any thinking mind no matter when it comprehends it" → "will also some time be comprehended by another thinking mind"'],
  [/of first conceptions, the second/, 'of first conception, the second', 'p. xxiii: conceptions → conception'],
  [/unity of their origin,/, 'unity of their stem,', 'p. xxiii: origin → stem'],
  [/which a chromatic object-glass/, 'which an achromatic object-glass', 'p. xxiv: a chromatic → an achromatic'],
  [/The universality of this limitation/, 'The common or reciprocal nature of this limitation', 'p. 6: universality → common or reciprocal nature'],
  [/Σιδωλ/, 'Ειδωλ', 'p. 21: Σιδωλ → Ειδωλ'],
  [/micrometre/, 'micrometer', 'p. 31: micrometre → micrometer'],
  [/θαυμαξειν/, 'θαυμαζειν', 'p. 41: θαυμαξειν → θαυμαζειν'],
  [/impose its yoke(\s+)upon whole nations, extend to the noblest/, 'impose its iron yoke$1upon whole nations, quench the noblest', 'p. 45: insert "iron"; extend to → quench'],
  [/λογιμον/, 'λογικον', 'p. 48: λογιμον → λογικον'],
  [/very rightly refers to general concepts/, 'very rightly refers to abstract general concepts', 'p. 49: insert "abstract"'],
  [/So(\s+)also the reason has one function;/, 'So$1also the reason has one function, the construction of the concept;', 'p. 50: insert "the construction of the concept"'],
  [/Kallisthenes/, 'Callisthenes', 'p. 62: Kallisthenes → Callisthenes'],
  [/diu ferre fictum/, 'diu ferre fictam', 'p. 75: fictum → fictam'],
  [/Euclid chose the latter way/, 'Euclid chose the former way', 'p. 91: latter → former'],
  [/νουμενον/g, 'νοουμενον', 'p. 93: νουμενον → νοουμενον (twice)'],
  [/ευδαι μονειν/, 'ευδαιμονειν', 'p. 114: ευδαι μονειν → ευδαιμονειν'],
  [/εφαρμοξειν/, 'εφαρμοζειν', 'p. 116 note: εφαρμοξειν → εφαρμοζειν'],
  [/Kleanthes/g, 'Cleanthes', 'p. 118: Kleanthes → Cleanthes (twice)'],
  [/(<p>\s*)(We know that <emph>multiplicity<\/emph>)/, '$1§ 25. $2', 'p. 166: insert "§ 25."'],
  [/Diogenes Laertes/, 'Diogenes Laertius', 'p. 169: Laertes → Laertius'],
  [/quidities/, 'quiddities', 'p. 182: quidities → quiddities'],
  [/Apollo of Belvedere/, 'Apollo Belvedere', 'p. 230: Apollo of Belvedere → Apollo Belvedere'],
  [/Meus æterna/, 'Mens æterna', 'p. 231: Meus → Mens'],
  [/Great wits to madness sure are near allied/, 'Great wits are sure to madness near allied', 'p. 247: the Dryden line restored'],
  [/vividness, appear in so/, 'vividness, appears in so', 'p. 251: appear → appears'],
  [/Ahrimines/, 'Ahriman', 'p. 258: Ahrimines → Ahriman'],
  [/definite casual connection/, 'definite causal connection', 'p. 276: casual → causal'],
  [/\(Timaus,/, '(Timæus,', 'p. 276: Timaus → Timæus'],
  [/such fine devices as ourselves/, 'such fine devices but ourselves', 'p. 382: as → but'],
  [/(\S+κ)η( \(<foreign lang='la' rend='italic'>Animo in pectoribus)/, '$1ῃ$2', 'p. 396: ἀνάγκη → ἀνάγκῃ'],
  [/principim individuationis/, 'principium individuationis', 'p. 423: principim → principium'],
  [/δια την βασιλειαν, των/, 'δια την βασιλειαν των', 'p. 425: no comma after βασιλειαν'],
  [/first(\s+)chapter <hi rend='italic'>De Cive<\/hi>/, "first$1chapter of his <hi rend='italic'>De Cive</hi>", 'p. 429: insert "of his"'],
  [/το ευ ζην;/, 'το ευ ζῃν;', 'p. 445: ζην → ζῃν'],
  [/Ουδ᾽ ὁ παρ ουρανος/, 'Ουδ᾽ ὁ πας ουρανος', 'p. 453: παρ → πας'],
  [/frighten(\s+)ever future/, 'frighten$1every future', 'p. 463: ever → every'],
  [/των πρως τι/, 'των προς τι', 'p. 467: πρως → προς'],
  [/Wiedergeborennen/, 'Wiedergeborenen', 'p. 496: Wiedergeborennen → Wiedergeborenen'],
  [/though this is hard to\s+find out/, 'which is certainly hard to explain', 'p. 520: "though this is hard to find out" → "which is certainly hard to explain"'],
  [/wish to fruition/, 'desire to aversion', 'p. 531: wish to fruition → desire to aversion'],
];

const SOURCES = [
  // ---- Tier 1: canon, quotable ------------------------------------------
  {
    slug: 'plutarch-de-auditu-babbitt-1927',
    tier: 1, author: 'Plutarch', work: 'On Listening to Lectures',
    language: 'english', translator: 'F.C. Babbitt',
    edition: 'Loeb Classical Library 197 (Moralia I)', edition_year: 1927,
    text_type: 'primary', quotable_on_air: true, license_status: PD_US,
    urls: [`${LC}/E/Roman/Texts/Plutarch/Moralia/De_auditu*.html`],
    parser: 'lacuscurtius', parse: { patterns: moraliaCite, parentOf: () => 'De auditu' },
    expect: ['Babbitt'],
    registrations: [{
      question_id: 'Q14', role: 'defends',
      position: 'Philosophical teaching is to be judged by whether the hearer is improved, not by the pleasure or display of the lecture; the listener must turn the discourse on his own character and conduct.',
    }],
  },
  {
    slug: 'plutarch-de-liberis-educandis-babbitt-1927',
    tier: 1, author: 'Plutarch', work: 'On the Education of Children',
    language: 'english', translator: 'F.C. Babbitt',
    edition: 'Loeb Classical Library 197 (Moralia I)', edition_year: 1927,
    text_type: 'primary', quotable_on_air: true, license_status: PD_US,
    urls: [`${LC}/E/Roman/Texts/Plutarch/Moralia/De_liberis_educandis*.html`],
    parser: 'lacuscurtius', parse: { patterns: moraliaCite, parentOf: () => 'De liberis educandis' },
    expect: ['Babbitt'],
    // Kyle, 2026-09-26: credited to Plutarch. Babbitt's introduction doubts the
    // attribution; the review report carries that note.
    cleaningNote: 'Authorship doubted since antiquity and by Babbitt; credited to Plutarch by decision of 2026-09-26.',
    registrations: [{
      question_id: 'Q14', role: 'states',
      position: 'Education completes nature through instruction and habit, and philosophy stands at the head of it as the formation of character rather than a body of learning.',
    }],
  },
  {
    slug: 'epictetus-discourses-oldfather-vol1-1925',
    tier: 1, author: 'Epictetus', work: 'Discourses (tr. Oldfather)',
    language: 'english', translator: 'W.A. Oldfather',
    edition: 'Loeb Classical Library 131 (vol. I, Discourses Books I–II)', edition_year: 1925,
    text_type: 'primary', quotable_on_air: true, license_status: PD_US,
    urls: [],
    discover: 'archive.org: creator Oldfather, title Epictetus, 1925 (vol. I, LCL 131). Confirm the title page before fetching.',
    parser: 'ia-ocr', parse: { language: 'english' },
    expect: ['Oldfather'],
    pending: 'The Loeb scans print Greek and English on facing pages with section numbers in the margins; page-unit OCR is not citation chunking. Needs a facing-page splitter and a section-number reader, written against a real scan.',
    registrations: [
      { question_id: 'Q04', role: 'defends', position: 'The only good is a right moral choice (prohairesis); externals are neither good nor bad, so nothing outside the will can make a life go badly.' },
      { question_id: 'Q14', role: 'defends', position: 'Philosophy is the training of choice and assent, shown in how one lives; reading, lecturing and display without that training are not philosophy (3.21, 3.23).' },
      { question_id: 'Q15', role: 'defends', position: 'Every wrongdoer acts from a false judgment of what is good and is in contradiction with what he really wants; show him the contradiction and he will stop (1.18, 1.28, 2.26).' },
    ],
  },
  {
    slug: 'epictetus-discourses-oldfather-vol2-1928',
    tier: 1, author: 'Epictetus', work: 'Discourses (tr. Oldfather)',
    language: 'english', translator: 'W.A. Oldfather',
    edition: 'Loeb Classical Library 218 (vol. II, Discourses Books III–IV)', edition_year: 1928,
    text_type: 'primary', quotable_on_air: true, license_status: PD_US,
    urls: [],
    discover: 'archive.org: creator Oldfather, title Epictetus, 1928 (vol. II, LCL 218). Confirm the title page before fetching. Holds 3.21, 3.22, 3.23: stage first.',
    parser: 'ia-ocr', parse: { language: 'english' },
    expect: ['Oldfather'],
    pending: 'As for vol. I: needs a facing-page splitter and section-number reader written against the real scan.',
    // Registered once, with vol. I: same work.
  },
  {
    slug: 'gellius-attic-nights-rolfe-1927',
    tier: 1, author: 'Gellius', work: 'Attic Nights',
    language: 'english', translator: 'J.C. Rolfe',
    edition: 'Loeb Classical Library 195, 200, 212', edition_year: 1927,
    text_type: 'primary', quotable_on_air: true, license_status: PD_US,
    urls: Array.from({ length: 20 }, (_, i) => `${LC}/E/Roman/Texts/Gellius/${i + 1}*.html`),
    parser: 'lacuscurtius',
    // Citation form on Thayer's Gellius pages not yet read: set from --inspect.
    parse: { patterns: { citeId: null } },
    expect: ['Rolfe'],
    supersedes: { author: 'Gellius', work: 'Attic Nights', translator: null }, // the 4 rows of 19.1
    registrations: [{
      question_id: 'Q05', role: 'states',
      position: 'Reports the Stoic doctrine, from Epictetus, that the sage feels the first involuntary movements of fear but does not assent to them (19.1), and Taurus on anger and its correction (1.26).',
    }],
  },
  {
    slug: 'gellius-attic-nights-latin',
    tier: 1, author: 'Gellius', work: 'Attic Nights (Latin)',
    language: 'latin', translator: 'original',
    edition: 'Latin text as printed with Rolfe, Loeb Classical Library (1927)', edition_year: 1927,
    text_type: 'primary', quotable_on_air: true, license_status: PD_US,
    urls: Array.from({ length: 20 }, (_, i) => `${LC}/L/Roman/Texts/Gellius/${i + 1}*.html`),
    parser: 'lacuscurtius', parse: { patterns: { citeId: null } },
    parallelOf: 'gellius-attic-nights-rolfe-1927',
  },
  {
    slug: 'dl-lives-book6-hicks-1925',
    tier: 1, author: 'Diogenes Laërtius', work: 'Lives of Eminent Philosophers, Book VI',
    language: 'english', translator: 'R.D. Hicks',
    edition: 'Loeb Classical Library 185 (Lives, vol. II)', edition_year: 1925,
    text_type: 'primary', quotable_on_air: true, license_status: PD_US,
    urls: ['https://en.wikisource.org/w/index.php?title=Lives_of_the_Eminent_Philosophers/Book_VI&action=raw'],
    sourceUrl: 'https://en.wikisource.org/wiki/Lives_of_the_Eminent_Philosophers/Book_VI',
    parser: 'numbered',
    parse: { format: 'wikitext', citePrefix: '6.', parentOf: dl6Life, labelOf: (c) => (dl6Life(c) ? `Life of ${dl6Life(c)}` : null) },
    expect: ['Hicks'],
    // Kyle, 2026-09-26: deprecate Yonge's Book VI once Hicks is in, as for Book VII.
    supersedes: { author: 'Diogenes Laërtius', work: 'Lives of Eminent Philosophers', translator: 'C.D. Yonge', locatorLike: '6.%' }, // 52 live rows on 2026-09-28
    registrations: [
      { question_id: 'Q14', role: 'states', position: 'The Cynics: philosophy as a way of life lived in public, a short cut to virtue by practice and endurance rather than by doctrine.' },
      { question_id: 'Q09', role: 'states', position: 'Diogenes and Crates: virtue is self-sufficient; wealth, reputation and birth are nothing, and the wise man needs nothing he cannot supply himself.' },
    ],
  },
  {
    slug: 'cicero-academica-yonge',
    tier: 1, author: 'Cicero', work: 'Academica',
    language: 'english', translator: 'C.D. Yonge',
    edition: 'Bohn\'s Classical Library, 1875 printing of Yonge\'s 1853 translation (Gutenberg #29247)', edition_year: 1875,
    text_type: 'primary', quotable_on_air: true, license_status: PD_US,
    urls: ['https://www.gutenberg.org/cache/epub/29247/pg29247.txt'],
    // Kyle, 2026-09-26: re-chunk with locators and deprecate the current rows.
    // Yonge prints chapters, not the standard sections Long cites (1.16 is in
    // chapter IV). The locator is the section range of each chapter, read from
    // the Latin text's chapter-to-section numbering: an aligner that is not
    // written yet, because neither text could be read from this session.
    parser: 'academica-aligned',
    pending: 'Aligner not written: needs Yonge\'s chapter headings and the Latin chapter/section numbering read from the fetched files.',
    supersedes: { author: 'Cicero', work: 'Academica', translator: 'C.D. Yonge' }, // 109 live rows on 2026-09-28
  },
  {
    slug: 'cicero-academica-latin',
    tier: 1, author: 'Cicero', work: 'Academica (Latin)',
    language: 'latin', translator: 'original',
    edition: 'The Latin Library text', edition_year: null, // the Latin Library's source edition, once confirmed
    text_type: 'primary', quotable_on_air: true, license_status: PD_US,
    urls: ['https://www.thelatinlibrary.com/cicero/acad.shtml', 'https://www.thelatinlibrary.com/cicero/acad2.shtml'],
    parser: 'numbered', parse: { marker: 'bracket' },
    parallelOf: 'cicero-academica-yonge',
    pending: 'Edition behind the Latin Library text not yet confirmed; edition_year stays null and the source is not staged until it is recorded.',
  },

  // ---- Tier 2: reference, not quotable ----------------------------------
  {
    slug: 'bonhoeffer-epictet-und-die-stoa-1890',
    tier: 2, author: 'Adolf Bonhöffer', work: 'Epictet und die Stoa',
    language: 'german', translator: 'original', edition: 'Stuttgart: Enke', edition_year: 1890,
    text_type: 'scholarship', quotable_on_air: false, license_status: PD_US,
    urls: [],
    discover: 'archive.org: creator Bonhöffer, title "Epictet und die Stoa", 1890. Test one page for Fraktur before trusting the OCR.',
    parser: 'ia-ocr', parse: { language: 'german' },
    expect: ['Epictet'],
    registrations: [{ question_id: 'Q04', role: 'states', position: 'A systematic reconstruction of Epictetus\'s psychology and ethics against the Old Stoa: the good lies wholly in the right use of impressions.' }],
  },
  {
    slug: 'halbauer-de-diatribis-epicteti-1911',
    // The spec gives the initial A.; take the full name from the title page.
    tier: 2, author: 'Halbauer', work: 'De diatribis Epicteti',
    language: 'latin', translator: 'original', edition: 'Leipzig dissertation', edition_year: 1911,
    text_type: 'scholarship', quotable_on_air: false, license_status: PD_US,
    urls: [],
    discover: 'archive.org: title "De diatribis Epicteti", 1911. No scan confirmed to exist; if none, record as skipped.',
    parser: 'ia-ocr', parse: { language: 'latin' },
    registrations: [{ question_id: 'Q14', role: 'states', position: 'The Discourses as diatribe: philosophy delivered as protreptic address to a hearer, a teaching practice rather than a treatise.' }],
  },
  {
    slug: 'schenkl-dissertationes-1916-greek',
    tier: 2, author: 'Epictetus', work: 'Discourses (Greek, Schenkl 1916)',
    language: 'ancient_greek', translator: 'original',
    edition: 'H. Schenkl, Epicteti Dissertationes ab Arriano digestae, editio maior, Leipzig: Teubner', edition_year: 1916,
    // Kyle, 2026-09-26: not quotable on air.
    text_type: 'primary', quotable_on_air: false, license_status: PD_US,
    urls: [],
    discover: 'archive.org: Schenkl, Epicteti Dissertationes, Teubner 1916 (editio maior). Check whether Perseus\'s Greek Epictetus is this text; if so, prefer it to OCR.',
    parser: 'ia-ocr', parse: { language: 'ancient_greek' },
    leafRange: null, // Greek text leaves, set from --inspect; the introduction is a separate source
    cleaningNote: 'Each Greek page carries Schenkl\'s apparatus at its foot, which plain OCR does not separate; the apparatus lines inflate the garble estimate.',
  },
  {
    slug: 'schenkl-dissertationes-1916-introduction',
    tier: 2, author: 'Heinrich Schenkl', work: 'Epicteti Dissertationes, praefatio',
    language: 'latin', translator: 'original',
    edition: 'H. Schenkl, Epicteti Dissertationes ab Arriano digestae, editio maior, Leipzig: Teubner', edition_year: 1916,
    text_type: 'scholarship', quotable_on_air: false, license_status: PD_US,
    urls: [],
    discover: 'Same scan as schenkl-dissertationes-1916-greek.',
    parser: 'ia-ocr', parse: { language: 'latin' },
    leafRange: null,
    cleaningNote: 'Textual scholarship; occupies no cell in the question map (admission test 3). Staged for Kyle\'s translation work; promotion is his call.',
  },

  // ---- Stoic scholarship, 1881–1910: from PDFs Kyle uploaded -------------
  // Staged 2026-09-28 from archive.org scans pushed to the corpus-pdfs branch
  // (this container cannot reach archive.org). extract-pdf.py wrote each
  // PDF's text layer to data/raw/<slug>/; the PDF itself is kept by hash in
  // the manifest. Admission tests: docs/corpus/ADMISSIONS_2026-09-28_STOIC_SCHOLARSHIP.md.
  {
    slug: 'jackson-seneca-and-kant-1881', batch: SCHOLARSHIP_BATCH, citedBy: SCHOLARSHIP_CITED_BY,
    tier: 2, author: 'W.T. Jackson', work: 'Seneca and Kant',
    language: 'english', translator: 'original',
    edition: 'Seneca and Kant; or, an Exposition of Stoic and Rationalistic Ethics, with a Comparison of the Two Systems. Dayton, Ohio: United Brethren Publishing House',
    edition_year: 1881,
    text_type: 'scholarship', quotable_on_air: false, license_status: PD_US,
    urls: [], localFiles: ['SenecaAndKant.txt'],
    sourceUrl: 'https://archive.org/details/cu31924031229622',
    parser: 'ia-ocr',
    parse: { language: 'english', stripRunningHeads: true, pageOffset: 8, chapterBreak: /^CHAPTER [IVXL]+\.?$/, runningHead: /^(\S{1,5} )?Sen\S{0,3} (and|una) \S{1,6}( \S{1,5})?$/ },
    leafRange: [17, 111], // chapter I to the last page; preface, contents and index out
    expect: ['Seneca and Kant'],
    cleaningNote: 'Carries a Christian apologetic frame (admission test 7): the conclusion (pp. 101–103) judges Stoicism "in its inmost essence a system of selfishness" and "far below" the Gospel. Held as a critic, never as agreement.',
    registrations: [
      { question_id: 'Q04', role: 'attacks', position: 'Stoic and Kantian ethics agree that virtue is sought for itself and not for happiness, but the Stoic sage\'s self-sufficiency is pride: a system with no forgiveness, repentance or need of grace, and its licence of suicide concedes that virtue does not master every circumstance.' },
      { question_id: 'Q06', role: 'complicates', position: 'Seneca grounds duty in life according to nature; Kant grounds it in the autonomous rational will and refuses any natural end as its source. Setting the two side by side shows the Stoic ought depending on a providential nature that Kant will not grant.' },
    ],
  },
  {
    slug: 'hicks-stoic-and-epicurean-1910', batch: SCHOLARSHIP_BATCH, citedBy: SCHOLARSHIP_CITED_BY,
    tier: 2, author: 'R.D. Hicks', work: 'Stoic and Epicurean',
    language: 'english', translator: 'original',
    edition: 'The Epochs of Philosophy, ed. J.G. Hibben. New York: Charles Scribner\'s Sons',
    edition_year: 1910,
    text_type: 'scholarship', quotable_on_air: false, license_status: PD_US,
    urls: [], localFiles: ['stoicandepicurea002438mbp.txt'],
    sourceUrl: 'https://archive.org/details/stoicandepicurea002438mbp',
    parser: 'ia-ocr',
    parse: { language: 'english', stripRunningHeads: true, pageOffset: 28, chapterBreak: /^CHAPTER [IVXL]+\.?$/, runningHead: /^STOIC AND EPICUREAN$/ },
    leafRange: [31, 427], // chapter I (p. 3) to the end of the text; half-title, bibliography and index out
    expect: ['Hicks'],
    registrations: [
      { question_id: 'Q01', role: 'states', position: 'Sets Stoic pantheism and providence, a rational fiery pneuma pervading one living cosmos, against Epicurean atomism, in which the world arises from the chance swerve of atoms and the gods take no part.' },
      { question_id: 'Q03', role: 'complicates', position: 'Expounds the Stoic criterion, the apprehensive presentation, and then the Academic (Arcesilaus, Carneades) and Pyrrhonist attacks on it, so that the Stoic claim to certainty is read against its strongest ancient opponents.' },
    ],
  },
  {
    slug: 'davidson-stoic-creed-1907', batch: SCHOLARSHIP_BATCH, citedBy: SCHOLARSHIP_CITED_BY,
    tier: 2, author: 'W.L. Davidson', work: 'The Stoic Creed',
    language: 'english', translator: 'original',
    edition: 'Religion in Literature and Life. Edinburgh: T. & T. Clark',
    edition_year: 1907,
    text_type: 'scholarship', quotable_on_air: false, license_status: PD_US,
    urls: [], localFiles: ['thestoiccreed00daviuoft.txt'],
    sourceUrl: 'https://archive.org/details/thestoiccreed00daviuoft',
    parser: 'ia-ocr',
    parse: { language: 'english', stripRunningHeads: true, pageOffset: 28, chapterBreak: /^CHAPTER [IVXL]+\.?$/, runningHead: /^(\S(1, 4) )?THE STOIC CREED( \S{1,4})?$/ },
    leafRange: [29, 282], // body, pp. 1–254; the appendix on pragmatism, index and publisher's lists out
    expect: ['DAVIDSON'],
    cleaningNote: 'Published in a religious series (T. & T. Clark, "Religion in Literature and Life"); the theology chapters read Stoicism with an eye to Christian theism (admission test 7). The appendix on pragmatism and humanism (pp. 255–266) is left out as off the question map.',
    registrations: [
      { question_id: 'Q04', role: 'states', position: 'A systematic exposition of Stoic ethics, living according to nature, virtue the sole good, externals indifferent, set against the Epicurean contrast and assessed for its present-day value.' },
      { question_id: 'Q01', role: 'states', position: 'Stoic theology and religion: a providential, rational God immanent in the cosmos, with the Stoic treatment of divination, prayer and the problem of evil.' },
    ],
  },
  {
    slug: 'brehier-chrysippe-1910', batch: SCHOLARSHIP_BATCH, citedBy: SCHOLARSHIP_CITED_BY,
    tier: 2, author: 'Émile Bréhier', work: 'Chrysippe',
    language: 'french', translator: 'original',
    edition: 'Les Grands Philosophes. Paris: Félix Alcan',
    edition_year: 1910,
    text_type: 'scholarship', quotable_on_air: false, license_status: PD_US,
    urls: [], localFiles: ['chrysippe00br.txt'],
    sourceUrl: 'https://archive.org/details/chrysippe00br',
    parser: 'ia-ocr',
    parse: { language: 'french', stripRunningHeads: true, pageOffset: 14, chapterBreak: /^(CHAPITRE [IVXLA-Z]+|CONCLUSION)\.?$/ },
    leafRange: [15, 294], // introduction to conclusion; the index and table of contents out
    expect: ['CHRYSIPPE'],
    cleaningNote: 'In French and untranslated: it answers French-language retrieval only, and English queries filtered to english will not reach it. Greek quotations are OCR-garbled throughout (Latin-script renderings of Greek type).',
    registrations: [
      { question_id: 'Q03', role: 'states', position: 'Reads the comprehensive impression (phantasia kataleptike) as passive, against Brochard\'s active reading: certainty lies in the impression itself, with assent following it.' },
      { question_id: 'Q07', role: 'states', position: 'Chrysippus\'s reconciliation of fate and responsibility (De fato 12–13 read with Diogenianus): the co-fated (confatalia) and the distinction of principal from concurrent causes, so that an event is necessary only through the antecedents it implies.' },
      { question_id: 'Q05', role: 'states', position: 'For Chrysippus the passion is a judgment, but not the opinion that something is good or evil: it is the further judgment that it is fitting to be agitated by it, a weak supposition that shows the soul\'s failure to resist rather than ignorance. The soul is one reason with no irrational part, so the passion is in our power and is cured by correcting that judgment.' }, // corrected by 20260928201705
    ],
  },

  // ---- English summaries of sources English retrieval cannot reach ------
  {
    slug: 'brehier-chrysippe-1910-en-summary', batch: SCHOLARSHIP_BATCH, citedBy: SCHOLARSHIP_CITED_BY,
    tier: 2, author: 'Émile Bréhier', work: 'Chrysippe (English summary)',
    language: 'english', translator: 'original',
    edition: 'English summary, section by section, of Chrysippe (Les Grands Philosophes. Paris: Félix Alcan)',
    edition_year: 1910,
    text_type: 'paper_summary', quotable_on_air: false, license_status: PD_US,
    urls: [], repoFiles: ['docs/corpus/summaries/brehier-chrysippe-1910.md'],
    sourceUrl: 'https://archive.org/details/chrysippe00br',
    parser: 'summary-md',
    licenseEvidence: 'A summary in our own words of Émile Bréhier, Chrysippe (Paris: Félix Alcan, 1910), published abroad before 1931 and so public domain in the United States. Written from the French text staged as brehier-chrysippe-1910; no sentence of the original is translated whole.',
    cleaningNote: 'Written 2026-09-28 so that Bréhier\'s positions answer English retrieval; the French rows (brehier-chrysippe-1910) answer French retrieval only. Each ## section is one chunk and carries the page range it summarises.',
    // Same work and positions as the French source; registered under this
    // work too, since registrations key on (author, work).
    registrations: [
      { question_id: 'Q03', role: 'states', position: 'Reads the comprehensive impression (phantasia kataleptike) as a wholly passive image whose clarity is immanent in it, against the active readings of Brochard, Stein, Ganter and Hirzel: certainty lies in the impression, and assent and comprehension follow it.' },
      { question_id: 'Q05', role: 'states', position: 'For Chrysippus the passion is a judgment, but not the opinion that something is good or evil: it is the further judgment that it is fitting to be agitated by it, a weak supposition that shows the soul\'s failure to resist rather than ignorance. The soul is one reason with no irrational part, so the passion is in our power and is cured by correcting that judgment.' },
      { question_id: 'Q07', role: 'states', position: 'Chrysippus reconciles fate and responsibility through the co-fated (confatalia) and the cylinder: every event has antecedent causes, but the auxiliary cause acts only through the principal cause in the agent\'s own nature, so assent depends on the impression yet is the work of reason. Bréhier counts the principle of antecedent causes among Chrysippus\'s glories but judges his treatment of future contingents dialectical juggling.' },
      { question_id: 'Q08', role: 'complicates', position: 'Denies that the Old Stoa was pantheist: for Chrysippus the individual soul is not a fragment of the world-soul, the generated world is not itself a god, and the world stands to the individual as parent to offspring. The fragment doctrine belongs to Posidonius and Seneca.' },
      { question_id: 'Q01', role: 'states', position: 'Chrysippean providence without dualism: fate, providence, necessity and Zeus are one, so evils that come as by-products of goods are willed together with the whole, not imposed by a necessity above the divine will (a dualism Bréhier allows only for Cleanthes).' },
    ],
  },
  // ---- Musonius Rufus, Lutz's English (2026-09-29) ------------------------
  // Asked for by Kyle on 2026-09-29. Verbatim, license_status
  // 'public_domain_no_renewal' since 2026-09-30 (was 'unverified'): a US
  // publication of 1947 is public domain unless its copyright was renewed,
  // and the renewal search (below) found none. Never quotable on air, which
  // stays reserved for 'public_domain_us'. Admission record:
  // docs/corpus/ADMISSIONS_2026-09-29_MUSONIUS_LUTZ.md.
  {
    slug: 'musonius-lectures-lutz-1947', batch: 'musonius-lutz-2026-09', citedBy: ['Requested by Kyle, 2026-09-29'],
    tier: 1, author: 'Musonius Rufus', work: 'Lectures',
    language: 'english', translator: 'Cora E. Lutz',
    edition: 'Yale Classical Studies 10', edition_year: 1947,
    text_type: 'primary', quotable_on_air: false, license_status: 'public_domain_no_renewal',
    urls: [], localFiles: ['MUSONIUSRUFUSSTOICFRAGMENTS_djvu.txt'],
    sourceUrl: 'https://archive.org/details/MUSONIUSRUFUSSTOICFRAGMENTS',
    licenseEvidence: 'Cora E. Lutz, "Musonius Rufus: The Roman Socrates," Yale Classical Studies 10 (New Haven: Yale University Press, 1947). A US publication of 1947 is in the public domain unless its copyright was renewed in its 28th year (1974-1975). No renewal found. Searched 2026-09-29, and again more widely 2026-09-30, in the Copyright Office\'s Catalog of Copyright Entries, Third Series (archive.org OCR of the printed volumes): Part 1, Books and Pamphlets, Jan-Jun and Jul-Dec of 1974, 1975 and 1976, index and registration sections (vols. 28-30, twelve volumes), and Part 2, Periodicals, 1974, 1975 and 1976. Terms: "Lutz", "Musonius", "Roman Socrates", "Socrates", "Rufus", "Yale Classical", "Classical Studies", and every renewal entry naming Yale, Yale University Press as claimant included, that cites a 1946 or 1947 original (28 entries, read one by one). No entry renews the Musonius or Yale Classical Studies 10. The only Cora Lutz entry is a new 1975 registration of her Essays on Manuscripts and Rare Books (A652121, 30 Jun 1975), not a renewal. Yale University Press did renew other books of 1946-47 in these volumes (The Influence of Sea Power in World War 2, R613520; the Yale Shakespeare, R602998-R602999), so its renewals are present there and the search finds them. Not searched: the Stanford Copyright Renewal Database and the Copyright Office\'s online records, which the searching environment could not reach. Source: every row comes from the scan of the 1947 volume (archive.org MUSONIUSRUFUSSTOICFRAGMENTS, uploaded 2014), which holds the lectures only, with no front matter and nothing from the 2020 reissue.',
    parser: 'facing-ocr',
    // Every list below was read off the file on 2026-09-29, and the parser
    // refuses the source if any entry no longer matches.
    parse: {
      language: 'english',
      firstPage: 33,
      translationHead: /^MUSONI\w*\s+RUFUS\b/i,
      originalHead: /CORA\b|LUTZ\s*$/,
      originalOpening: /^(ΜΟΥΣΩΝΙΟΥ|MOTSONIO|MOT\s*QNIOT)/,
      maxSectionWords: 300,
      keepHyphen: ['self', 'ill'],
      // Lutz's numbering, and the English headings as the OCR has them.
      // Lecture II's heading is Lutz's own supplement ("<THAT MAN ...").
      sections: [
      { cite: 'I', title: 'That there is no need of giving many proofs for one problem', heading: /^THAT THERE IS NO NEED OF GIVING MANY PROOFS/ },
      { cite: 'II', title: 'That man is born with an inclination toward virtue', heading: /^<?THAT MAN IS BORN WITH AN INCLINATION/ },
      { cite: 'III', title: 'That women too should study philosophy', heading: /^THAT WOMEN TOO SHOULD STUDY PHILOSOPHY/ },
      { cite: 'IV', title: 'Should daughters receive the same education as sons?', heading: /^SHOULD DAUGHTERS RECEIVE THE SAME/ },
      { cite: 'V', title: 'Which is more effective, theory or practice?', heading: /^WHICH IS MORE EFFECTIVE, THEORY OR PRACTICE/ },
      { cite: 'VI', title: 'On training', heading: /^ON TRAINING$/ },
      { cite: 'VII', title: 'That one should disdain hardships', heading: /^THAT ONE SHOULD DISDAIN HARDSHIPS/ },
      { cite: 'VIII', title: 'That kings also should study philosophy', heading: /^THAT KINGS ALSO SHOULD STUDY PHILOSOPHY/ },
      { cite: 'IX', title: 'That exile is not an evil', heading: /^THAT EXILE \[8 NOT AN EVIL/ },
      { cite: 'X', title: 'Will the philosopher prosecute anyone for personal injury?', heading: /^WILL THE PHILOSOPHER PROSECUTE ANYONE/ },
      { cite: 'XI', title: 'What means of livelihood is appropriate for a philosopher?', heading: /^WHAT MEANS OF LIVELIHOOD IS APPROPRIATE FOR/ },
      { cite: 'XII', title: 'On sexual indulgence', heading: /^ON SEXUAL INDULGENCE/ },
      { cite: 'XIIIA', title: 'What is the chief end of marriage?', heading: /^WHAT IS THE CHIEF END OF MARRIAGE\?/ },
      { cite: 'XIIIB', title: 'What is the chief end of marriage?', heading: /^WHAT 15 THE CHIEF END OF MARRIAGE\?/ },
      { cite: 'XIV', title: 'Is marriage a handicap for the pursuit of philosophy?', heading: /^IS MARRIAGE A HANDICAP FOR THE PURSUIT/ },
      { cite: 'XV', title: 'Should every child that is born be raised?', heading: /^SHOULD EVERY CHILD THAT IS BORN BE RAISED/ },
      { cite: 'XVI', title: 'Must one obey one’s parents under all circumstances?', heading: /^MUST ONE OBEY ONE.S PARENTS UNDER ALL/ },
      { cite: 'XVII', title: 'What is the best viaticum for old age?', heading: /^WHAT IS THE BEST VIATICUM FOR OLD AGE/ },
      { cite: 'XVIIIA', title: 'On food', heading: /^ON FOOD$/ },
      { cite: 'XVIIIB', title: 'On food', heading: /^ON FOOD$/ },
      { cite: 'XIX', title: 'On clothing and shelter', heading: /^ON CLOTHING AND SHELTER/ },
      { cite: 'XX', title: 'On furnishings', heading: /^ON FURNISHINGS/ },
      { cite: 'XXI', title: 'On cutting the hair', heading: /^ON CUTTING THE HAIR/ },
      ],
      // Notes carried over from an earlier page open without a line number.
      noteContinuations: [
        { start: 'mere rhetoric, for Plutarch' },
        { start: 'in Ephesus. The rest of the audience' },
        { start: 'wholly consistent with the true Stoic' },
        { start: 'They are a target for the satirist' },
        { start: 'possibly from Philo' },
        { start: 'for a philosopher were may' },
        { start: 'was passed in 18 B.C.' },
        { start: 'are mad (πάντες' },
        { start: 'bears out Musonius’ estimate' },
        // The end of the note on Theognis, set into the sentence "those who
        // lead such a life" (XII, p. 87).
        { start: '16 f., 21f. Elegies 33-36.', lines: 1 },
      ],
      // Lines the OCR lost. The scan's page images show every one of them, so
      // each is filled with the words read off the image (`from` names it:
      // archive.org MUSONIUSRUFUSSTOICFRAGMENTS, image n, 0-based, a
      // two-page spread), checked word by word on 2026-09-30. Nothing here is
      // reconstructed from context.
      gaps: [
        { after: 'you may understand', note: 'VIII, p. 67: the first nine lines of the page, after "you may understand" at the foot of p. 65', from: 'image 17 (pp. 66-67)',
          fill: 'from this. The attribute of a kingly person is obviously the ability to rule peoples and cities well and to be worthy to govern men. Well, then, who would be a more capable head of a city or more worthy to govern men than the philosopher? For it behooves him (if he is truly a philosopher) to be intelligent, disciplined, noble-minded, a good judge of what is just and of what is seemly, efficient in putting his plans into effect, patient under hardship. In addition to this, he should be courageous, fearless, resolute in the face of things apparently disastrous, and' },
        { after: 'besides beneficent, helpful, and', note: 'VIII, p. 67: the end of the line after "helpful, and"', from: 'image 17 (pp. 66-67)',
          fill: 'humane. Could anyone be' },
        { after: 'better able to govern than such a man? N Ο one,', note: 'VIII, p. 67: two lines after "No one"', from: 'image 17 (pp. 66-67)',
          fill: 'Even if he does not have many subjects obedient to him, he is not for that reason less kingly, for it is enough to rule one’s' },
        { after: 'if he is skilled in horse-', note: 'VIII, p. 67: two lines after "skilled in horse-"', from: 'image 17 (pp. 66-67)',
          fill: 'manship. And so the title of kingly person belongs to the one who has only one or two subjects just as well as to the one who' },
        { after: 'told him that he was grateful for what he', note: 'VIII, p. 67: the start of the line after "grateful for what he"', from: 'image 17 (pp. 66-67)',
          fill: 'said and added,' },
        { after: 'can nourish man well,', note: 'XVIIIA, p. 113: three lines after "can nourish man well,"', from: 'image 40 (pp. 112-113)',
          fill: 'and also food (other than flesh) from animals which are domesticated. Of these foods the most useful are those which can be used at once without fire, since they are also most easily available; for example fruits in season, some of the green vegetables, milk,' },
        { after: 'are not unsuitable, and are all', note: 'XVIIIA, p. 113: eleven lines after "and are all", the passage on meat', from: 'image 40 (pp. 112-113)',
          fill: 'natural food for man. On the other hand he showed that meat was a less civilized kind of food and more appropriate for wild animals. He held that it was a heavy food and an obstacle to thinking and reasoning, since the exhalations rising from it being turbid darkened the soul. For this reason also the people who make larger use of it seem slower in intellect. Furthermore, as man of all creatures on earth is the nearest of kin to the gods, so he should be nourished in a manner most like the gods. Now the vapors rising from the earth and water are sufficient for them, and so, he said, we ought to be nourished on food most like that, the lightest and purest; for thus our souls would be pure and dry, and being so, would be finest and wisest, as it seemed to Hera-' },
        { after: 'clitus when he said,', note: 'XVIIIA, p. 113: the quotation of Heraclitus', from: 'image 40 (pp. 112-113)',
          fill: '“The clear dry soul is wisest and best.”' },
        { after: 'much worse than the un-', note: 'XVIIIA, p. 113: five lines after "than the un-"', from: 'image 40 (pp. 112-113)',
          fill: 'reasoning brutes. For even if they, driven by appetite as by a lash, fall upon their food, nevertheless they are not guilty of making a fuss about their food and exercising ingenuity about it, but they are satisfied with what comes their way, seeking satiety only, nothing more. But we contrive all kinds of arts and devices to give relish to eating and to make more enticing the act of' },
      ],
      // OCR fixes: only where one reading is possible. The OCR clipped the
      // right margin of p. 107; the words it took are read off the page image
      // (image 37, pp. 106-107), which is not clipped. Each is logged with a count.
      fixes: [
        [/that\.there/g,'that there','"that.there" → "that there" (I)'],
        [/not‘an evil/g,'not an evil','"not‘an evil" → "not an evil" (I)'],
        [/\btra(?:m|im)ing\b/g,'training','"traming", "traiming" → "training" (I, IV)'],
        [/pleasure\? \| To come/g,'pleasure? To come','stray "|" (I)'],
        [/eagle’s flight \| So all/g,'eagle’s flight / So all','verse break printed as "|" → "/" (IX)'],
        [/with Just measure/g,'with just measure','"Just measure" → "just measure" (I)'],
        [/virtue 15 inborn/g,'virtue is inborn','"15 inborn" → "is inborn" (II)'],
        [/\b15 fitting\b/g,'is fitting','"15 fitting" → "is fitting" (XIV, XVI)'],
        [/these\. Τῇ this is true/g,'these. If this is true','"Τῇ this is true" → "If this is true" (III)'],
        [/lavish im expense/g,'lavish in expense','"im expense" → "in expense" (III)'],
        [/placed im the strongest/g,'placed in the strongest','"im the strongest" → "in the strongest" (XVI)'],
        [/It\.would/g,'It would','"It.would" → "It would" (IV)'],
        [/\b1 (am|tell|used)\b/g,'I $1','"1 am", "1 tell", "1 used" → "I …" (IV, IX, XVII)'],
        [/virtues are In no respect/g,'virtues are in no respect','"In no respect" → "in no respect" (IV)'],
        [/\bJeading\b/g,'leading','"Jeading" → "leading" (V)'],
        [/avoidance οὗ pleasures/g,'avoidance of pleasures','"οὗ" → "of" (VI)'],
        [/greed\? -How could/g,'greed? How could','stray "-" (VI)'],
        [/those who seck the worse/g,'those who seek the worse','"seck" → "seek" (VII)'],
        [/shall we not be - ready/g,'shall we not be ready','stray "-" (VII)'],
        [/extravagance; αὖ trains one/g,'extravagance; it trains one','"αὖ trains one" → "it trains one", parallel to "it teaches one" before it (VIII)'],
        [/when ‘these qualities/g,'when these qualities','stray "‘" (VIII)'],
        [/how ἃ man may avoid/g,'how a man may avoid','"ἃ man" → "a man" (VIII)'],
        [/a good manpr No/g,'a good man? No','"manpr" → "man?" (VIII)'],
        [/such a man\? N Ο one,/g,'such a man? No one.','"N Ο one," → "No one." (VIII; the page, image 17, has a full stop)'],
        [/deserve the hame of king/g,'deserve the name of king','"hame" → "name" (VIII)'],
        [/because one who\. masters/g,'because one who masters','"who. masters" → "who masters" (VIII)'],
        [/What if we are ‘kept/g,'What if we are kept','stray "‘" (IX)'],
        [/\b(he) Says\b/g,'$1 says','"he Says" → "he says" (IX, XI)'],
        [/courage and\. justice/g,'courage and justice','"and. justice" → "and justice" (IX)'],
        [/most hateful _thing/g,'most hateful thing','stray "_" (IX)'],
        [/You may he sure/g,'You may be sure','"may he sure" → "may be sure" (XI)'],
        [/Are ‘not sowing/g,'Are not sowing','stray "‘" (XI)'],
        [/way of life to bis nor/g,'way of life to his nor','"bis" → "his" (XI)'],
        [/the life of the 5011,/g,'the life of the soil,','"5011" → "soil" (XI)'],
        [/guilt\. ‘“ That’s/g,'guilt. “ That’s','stray "‘" (XII)'],
        [/on cither side/g,'on either side','"cither" → "either" (XIIIB)'],
        [/labor, and _ not wanting/g,'labor, and not wanting','stray "_" (XIIIB)'],
        [/which are born\. to live/g,'which are born to live','stray "." (XIV)'],
        [/does Kros more properly/g,'does Eros more properly','"Kros" → "Eros" (XIV; Eros is named two sentences before)'],
        [/whom It 1s considered/g,'whom it is considered','"It 1s" → "it is" (XV)'],
        [/the very one that 1s best/g,'the very one that is best','"1s" → "is" (XVII)'],
        [/but Iam a poor man/g,'but I am a poor man','"Iam" → "I am" (XV)'],
        [/and if J have many/g,'and if I have many','"J have" → "I have" (XV)'],
        [/larks arid blackbirds/g,'larks and blackbirds','"arid" → "and" (XV)'],
        [/friendship, SO whoever/g,'friendship, so whoever','"SO" → "so" (XV)'],
        [/find than‘a good brother/g,'find than a good brother','"than‘a" → "than a" (XV)'],
        [/choose the philosopher 5\. life/g,'choose the philosopher’s life','"philosopher 5. life" → "philosopher’s life" (XVI, p. 107, clipped right margin)'],
        [/your duty les in/g,'your duty lies in','"les" → "lies" (XVI, p. 107)'],
        [/your father will \. strain you/g,'your father will restrain you','"will . strain" → "will restrain": the page prints "re-/strain" (XVI, p. 107, image 37)'],
        [/your study o philosophy/g,'your study of philosophy','"study o" → "study of" (XVI, p. 107)'],
        [/for we " a study philosophy/g,'for we do not study philosophy','"we \" a study" → "we do not study" (XVI, p. 107, image 37)'],
        [/any other part o : e body/g,'any other part of the body','"part o : e body" → "part of the body" (XVI, p. 107)'],
        [/from using τ nor from/g,'from using it nor from','"using τ" → "using it" (XVI, p. 107, image 37)'],
        [/the good an not liking/g,'the good and not liking','"good an" → "good and" (XVI, p. 107)'],
        [/nor again-from choosing/g,'nor again from choosing','"again-from" → "again from" (XVI, p. 107)'],
        [/long hair nor in τ from/g,'long hair nor deviate from','"nor in τ from" → "nor deviate from" (XVI, p. 107, image 37)'],
        [/To be sure, suc! things/g,'To be sure, such things','"suc!" → "such" (XVI, p. 107)'],
        [/but = losophy does/g,'but philosophy does','"= losophy" → "philosophy" (XVI, p. 107)'],
        [/thinking out wha is/g,'thinking out what is','"wha" → "what" (XVI, p. 107)'],
        [/these thmgs in his/g,'these things in his','"thmgs" → "things" (XVII)'],
        [/sequel even tothe best/g,'sequel even to the best','"tothe" → "to the" (XVII)'],
        [/no smal\] significance/g,'no small significance','"smal]" → "small" (XVIIIA)'],
        [/unimportant ~onsequences/g,'unimportant consequences','"~onsequences" → "consequences" (XVIIIA)'],
        [/in self-control\] in eating/g,'in self-control in eating','"self-control]" → "self-control" (XVIIIA)'],
        [/follows\. Ags one should/g,'follows. As one should','"Ags" → "As" (XVIIIA)'],
        [/is natural to US,/g,'is natural to us,','"US" → "us" (XVIIIA)'],
        [/as some People have/g,'as some people have','"People" → "people" (XVIIIA)'],
        [/when they -have them/g,'when they have them','stray "-" (XVIIIB)'],
        [/beneficial\?P And/g,'beneficial? And','stray "P" (XVIIIB)'],
        [/twice a day, since - it/g,'twice a day, since it','stray "-" (XVIIIB)'],
        [/feet by\. close fitting/g,'feet by close fitting','"by. close" → "by close" (XIX)'],
        [/this our ‘ houses/g,'this our houses','stray "‘" (XIX)'],
        [/and the wie which/g,'and the wine which','"wie" → "wine" (XX)'],
        // Punctuation the OCR misread, checked on the page images of 2026-09-30.
        [/the art of music, Likewise/g,'the art of music. Likewise','"music, Likewise" → "music. Likewise" (VIII, p. 67, image 17)'],
        [/becomes a statesman, When/g,'becomes a statesman. When','"statesman, When" → "statesman. When" (VIII, p. 67, image 17)'],
        [/benefit yourself,”/g,'benefit yourself.”','"yourself,”" → "yourself.”" (VIII, p. 67, image 17)'],
        [/meditating upon it\.’/g,'meditating upon it.”','"it.’" → "it.”" (XVI, p. 107, image 37)'],
        [/eating and drinking, Once,/g,'eating and drinking. Once,','"drinking, Once" → "drinking. Once" (XVIIIA, p. 113, image 40)'],
        [/But how, he said, we feed/g,'But now, he said, we feed','"But how" → "But now" (XVIIIA, p. 113, image 40)'],
        [/the act of swallowing, We have/g,'the act of swallowing. We have','"swallowing, We" → "swallowing. We" (XVIIIA, p. 113, image 40)'],
      ],
    },
    // "XVIIIA, p. 113": Lutz's lecture and the printed page.
    locatorOf: (c) => `${c.parent}, ${String(c.printed_pages).includes('–') ? 'pp.' : 'p.'} ${c.printed_pages}`,
    expect: ['CORA E. LUTZ', 'MUSONIUS RUFUS'],
    cleaningNote: 'English only, from archive.org OCR of the facing-page edition: the Greek pages, Lutz\'s notes and apparatus, running heads and margin line numbers are dropped. The file ends at Lecture XXI; the minor fragments that follow in Lutz are not in it. Lines the OCR lost (VIII, p. 67, five places; XVIIIA, p. 113, four, including the passage on meat and the quotation of Heraclitus; XVI, p. 107, four words at a clipped right margin) are filled from the scan\'s own page images, read word by word on 2026-09-30; the `gaps` and `fixes` above name the image for each. No chunk carries "[…]". The Greek of these lectures (eulogikon.org, Hense) is already held under the same author and work with language ancient_greek; its chunks are 400-word windows that cross lectures, so no English chunk is paired to one (paired_chunk_id null).',
    registrations: [
      { question_id: 'Q14', role: 'defends', position: 'Philosophy is practice, not theory: virtue is learned like medicine or music, by training the soul and body to act on what the lessons teach, and practice is the more effective of the two (Lectures V, VI); the philosopher shows his teaching in his life, even working the land beside his pupils (XI).' },
      { question_id: 'Q09', role: 'defends', position: 'Exile takes nothing that is truly good: it leaves water, earth, air and the society of men, gives leisure for virtue, and cannot remove courage, justice or self-control; the misery felt in exile comes from vice, not from exile (Lecture IX).' },
      { question_id: 'Q10', role: 'states', position: 'A king above all men must study philosophy, since to judge justly, to be self-controlled and courageous and to prevail in argument are what philosophy teaches; the good king is of necessity a philosopher and the philosopher a kingly person (Lecture VIII).' },
    ],
  },
  // ---- Plutarch, Cato the Younger, Perrin 1919 (2026-10-03) ---------------
  // Requested by Kyle, 2026-10-03. Staged only; promotion is Kyle's call.
  // LacusCurtius and perseus.tufts.edu were both refused by the session's
  // egress proxy, so the text is the Perseus Digital Library's own TEI of
  // Perrin's translation, read from PerseusDL/canonical-greekLit on GitHub at
  // a pinned commit (data/raw/<slug>/manifest.json). Admission record:
  // docs/corpus/ADMISSIONS_2026-10-03_PLUTARCH_CATO_MINOR.md.
  {
    slug: 'plutarch-cato-minor-perrin-1919', batch: 'plutarch-cato-minor-2026-10', citedBy: ['Requested by Kyle, 2026-10-03'],
    tier: 1, author: 'Plutarch', work: 'Life of Cato the Younger',
    language: 'english', translator: 'Bernadotte Perrin',
    edition: 'Loeb Classical Library 100 (Plutarch\'s Lives, vol. VIII)', edition_year: 1919,
    text_type: 'primary', quotable_on_air: true, license_status: PD_US,
    urls: [], localFiles: ['tlg0007.tlg050.perseus-eng2.xml'],
    sourceUrl: 'https://github.com/PerseusDL/canonical-greekLit/blob/bcc5df0602f3b3fe6fefe1e1d575602a25ab1db6/data/tlg0007/tlg050/tlg0007.tlg050.perseus-eng2.xml',
    licenseEvidence: 'Bernadotte Perrin, tr., Plutarch\'s Lives, vol. VIII (Sertorius and Eumenes, Phocion and Cato the Younger), Loeb Classical Library 100. Cambridge, MA: Harvard University Press; London: William Heinemann Ltd., 1919. Published in 1919, before 1931: public domain in the United States. The text is the Perseus Digital Library\'s digitisation (urn:cts:greekLit:tlg0007.tlg050.perseus-eng2, Trustees of Tufts University), whose TEI header reads: "Available under a Creative Commons Attribution-ShareAlike 4.0 International License". That license covers Perseus\'s encoding; the 1919 translation it carries is public domain. Attribution: Perseus Digital Library, Tufts University.',
    parser: 'perseus-tei',
    parse: {
      labelOf: (c) => `Chapter ${String(c).split('.')[0]}`,
      fixes: [
        // 58.7: a stray "72" before an empty <note/>. The footnote's text is
        // not in the TEI; "72" is not Perrin's wording. Check against the
        // printed page (archive.org plutarchslives08plut) when it can be reached.
        [/camps,72<note resp="editor" place="inline" anchored="true"\/>/g, 'camps,<note resp="editor" place="inline" anchored="true"/>', 'stray "72" before an empty note (58.7, "Caesar was in possession of their camps,")'],
      ],
    },
    // "Plut. Cat. Min. 5" for a whole chapter, "Plut. Cat. Min. 5.1–3" for part of one.
    locatorOf: (c, sections) => catoLocator(c, sections),
    sectionLabelOf: (c, sections) => catoLabel(c, sections),
    expect: ['Bernadotte Perrin', '1919', 'Cato the Younger'],
    cleaningNote: 'From the Perseus TEI: Perrin\'s footnotes (<note>, 77 with text) leave the body and are staged as note chunks linked to their passage; one empty <note/> is dropped with the stray "72" before it (see parse.fixes). The TEI keeps quotations as <q> markup without the printed quotation marks, so the marks are supplied from that markup (“…”, ‘…’ inside a quotation; a speech running on into the next section is left open, as in print). Verse lines are joined with " / ". Perseus\'s chapter and section numbers are Perrin\'s. Nothing in Perrin\'s wording is changed.',
    registrations: [
      { question_id: 'Q10', role: 'complicates', position: 'Cato is the Stoic who goes into politics and will not bend in it: he trains for public speech as a philosopher (4.1–2), fights bribery and Caesar, and loses the consulship rather than change his manners (49–50). Plutarch counts the cost: judged by results, Cato was "wholly wrong" to refuse Pompey\'s marriage alliance, which drove Pompey to Caesar (30.6), and Cicero faults him for not courting the people when the state needed him (50.2).' },
      { question_id: 'Q13', role: 'complicates', position: 'The Roman candidate for the Stoic sage, drawn by a Platonist who admires him: steadfast from childhood, indifferent to heat, cold, office and death, yet seen to show "more passion than philosophy" at his brother\'s death (11.2), and vehement and inflexible where flexibility would have served. The Life presses the question of whether such a man is a sage or a magnificent extremist.' },
      { question_id: 'Q14', role: 'states', position: 'Philosophy as a way of life lived in public office: Cato studies with Antipater of Tyre (4.1), hardens his body to heat and cold and walks while his friends ride (5.3, 9.3), brings the Stoic Athenodorus back to his camp and keeps philosophers about him (10, 57), and on his last night argues the Stoic paradox that the good man alone is free and reads Plato\'s dialogue On the Soul twice before taking his life (67–68).' },
      { question_id: 'Q05', role: 'complicates', position: 'Cato is famed for firmness against pleasures and fears, yet grieves for Caepio with lamentation and a costly funeral; Plutarch defends the grief as tenderness mingled with inflexibility rather than a lapse (11.2–3), so the Stoic ideal of freedom from passion meets a case its admirers would not call a fault.' },
    ],
  },

  // Requested by Kyle, 2026-12-09, so that "How Stoic is your week?" can quote
  // the Encheiridion in Long's words (the quiz's own decision). A second
  // translation beside Higginson's, which stays live: nothing is superseded.
  // Gutenberg was refused by the session's egress proxy, so the text is the
  // Perseus Digital Library's TEI of Long, read from PerseusDL/canonical-
  // greekLit at a pinned commit (data/raw/<slug>/manifest.json). Admission
  // record: docs/corpus/ADMISSIONS_2026-12-09_ENCHIRIDION_LONG.md.
  {
    slug: 'epictetus-enchiridion-long-1890', batch: 'enchiridion-long-2026-12', citedBy: ['Requested by Kyle, 2026-12-09'],
    tier: 1, author: 'Epictetus', work: 'Enchiridion (tr. Long)',
    language: 'english', translator: 'George Long',
    edition: 'The Discourses of Epictetus, with the Encheiridion and Fragments (London: George Bell and Sons, 1890; Long\'s translation first published 1877)', edition_year: 1890,
    text_type: 'primary', quotable_on_air: true, license_status: PD_US,
    urls: [], localFiles: ['tlg0557.tlg002.perseus-eng3.xml'],
    sourceUrl: 'https://github.com/PerseusDL/canonical-greekLit/blob/8eaad8b8140c96ff6dbbb3aa750af81b88e46807/data/tlg0557/tlg002/tlg0557.tlg002.perseus-eng3.xml',
    licenseEvidence: 'George Long, tr., The Discourses of Epictetus, with the Encheiridion and Fragments. London: George Bell and Sons, 1890 (the translation was first published in 1877). Published before 1931: public domain in the United States. The text is the Perseus Digital Library\'s digitisation (urn:cts:greekLit:tlg0557.tlg002.perseus-eng3, Trustees of Tufts University), whose TEI header reads: "Available under a Creative Commons Attribution-ShareAlike (CC BY-SA) license." That license covers Perseus\'s encoding; the 1890 translation it carries is public domain. Attribution: Perseus Digital Library, Tufts University.',
    parser: 'perseus-tei',
    parse: {
      labelOf: (c) => `Chapter ${c}`,
      // Slips in the Perseus transcription (a stray full stop, a word broken
      // across a line or page, one misread letter). None is Long's wording.
      // Not checked against the printed page: archive.org was not reachable.
      fixes: [
        [/And add this\. reflection/g, 'And add this reflection', 'stray full stop (9, "And add this reflection")'],
        [/and were so\. called\./g, 'and were so called.', 'stray full stop (15, "so called")'],
        [/either when a\. child/g, 'either when a child', 'stray full stop (16, "a child")'],
        [/that you do not\. lament/g, 'that you do not lament', 'stray full stop (16, "do not lament")'],
        [/man’s child\. or wife/g, 'man’s child or wife', 'stray full stop (26, "child or wife")'],
        [/earnestness is about\. it:/g, 'earnestness is about it:', 'stray full stop (52, "about it")'],
        [/an ill- instructed man/g, 'an ill-instructed man', 'line-break space in "ill-instructed" (5)'],
        [/a philo- <pb n="394"\/> sopher/g, '<pb n="394"/>a philosopher', 'word broken across pages 393 and 394 ("philosopher", 22)'],
        [/your asso- siates/g, 'your associates', 'word broken across a line and misread ("associates", 33)'],
        [/we lie; out the demonstration/g, 'we lie; but the demonstration', '"out" for "but" (52)'],
        [/φεωρήματα/g, 'θεωρήματα', 'φ for θ in θεωρήματα (52)'],
      ],
    },
    expect: ['George Long', 'Encheiridion', 'George Bell'],
    cleaningNote: 'From the Perseus TEI: one chunk per chapter, cited by Long\'s chapter number (1 to 53, the standard numbering). Long\'s footnotes (<note>) leave the body and are staged as note chunks linked to their chapter; the note on the title sits in the <head> and is dropped with it. Quotation marks are restored from <q> markup and verse lines (53) joined with " / ". Eleven transcription slips are corrected (parse.fixes: stray full stops, words broken across a line or page, "out" for "but" and φ for θ in 52), unchecked against the printed page. Long\'s own parenthetical glosses and Greek words are kept as printed.',
    registrations: [
      { question_id: 'Q04', role: 'defends', position: 'The Encheiridion opens by dividing things into those in our power (opinion, movement toward a thing, desire, aversion) and those not (body, property, reputation, office): whoever takes only his own as his own can never be compelled, hindered or harmed (1), and the person making progress expects all advantage and harm from himself, not from externals (48).' },
      { question_id: 'Q05', role: 'defends', position: 'Men are disturbed not by what happens but by their opinions about it (5); faced with another\'s grief, one should see that the opinion, not the event, afflicts him, and may sympathise and even lament with him in words while not lamenting inwardly (16).' },
      { question_id: 'Q07', role: 'states', position: 'Wish things to happen as they do happen and life will flow smoothly (8); the handbook closes with Cleanthes\'s prayer to be led by Zeus and Destiny, following willingly since the unwilling must follow all the same, and with Socrates\'s word that Anytus and Meletus can kill him but cannot harm him (53).' },
      { question_id: 'Q14', role: 'defends', position: 'Philosophy is shown in what one does: do not call yourself a philosopher or talk theorems among the uninstructed, but act on them (46); being able to explain Chrysippus is nothing to be proud of, using his precepts is (49); and people spend their effort on the theory of demonstration while neglecting the first and most necessary part, the use of precepts, so that they lie with the proof that one ought not to lie ready to hand (52).' },
    ],
  },

  // Requested by Kyle, 2026-12-10 ("Re-ingest it"): Higginson's Enchiridion as
  // one row per chapter, in place of the 400-word windows cut from Gutenberg
  // 45109 on 2026-06-03 (the 1948 Liberal Arts Press reprint, which merges
  // chapters 50 to 53 into two and carried its bibliography and a
  // publisher's catalogue into the corpus). The text is the Perseus TEI of the 1890
  // Nelson edition, standard numbering 1 to 53, from the same pinned commit
  // as Long's. Work stays 'Enchiridion', so the Library keeps its entry, and
  // promotion deprecates every live window row of that work and translator.
  {
    slug: 'epictetus-enchiridion-higginson-1890', batch: 'enchiridion-higginson-2026-12', citedBy: ['Requested by Kyle, 2026-12-10'],
    tier: 1, author: 'Epictetus', work: 'Enchiridion',
    language: 'english', translator: 'Thomas Wentworth Higginson',
    edition: 'The Works of Epictetus, His Discourses, in Four Books, the Enchiridion, and Fragments (New York: Thomas Nelson and Sons, 1890; Higginson\'s translation first published 1865)', edition_year: 1890,
    text_type: 'primary', quotable_on_air: true, license_status: PD_US,
    urls: [], localFiles: ['tlg0557.tlg002.perseus-eng4.xml'],
    sourceUrl: 'https://github.com/PerseusDL/canonical-greekLit/blob/8eaad8b8140c96ff6dbbb3aa750af81b88e46807/data/tlg0557/tlg002/tlg0557.tlg002.perseus-eng4.xml',
    supersedes: { author: 'Epictetus', work: 'Enchiridion', translator: 'Thomas Wentworth Higginson' }, // 22 live window rows (chunk_index 7–28) on 2026-12-10
    licenseEvidence: 'Thomas Wentworth Higginson, tr., The Works of Epictetus, His Discourses, in Four Books, the Enchiridion, and Fragments. New York: Thomas Nelson and Sons, 1890 (the translation was first published in 1865). Published before 1931: public domain in the United States. The text is the Perseus Digital Library\'s digitisation (urn:cts:greekLit:tlg0557.tlg002.perseus-eng4, Trustees of Tufts University), whose TEI header reads: "Available under a Creative Commons Attribution-ShareAlike (CC BY-SA) license." That license covers Perseus\'s encoding; the 1890 translation it carries is public domain. Attribution: Perseus Digital Library, Tufts University.',
    parser: 'perseus-tei',
    parse: {
      labelOf: (c) => `Chapter ${c}`,
      // Slips in the Perseus transcription, found by comparing the built text
      // word by word with the Liberal Arts Press reprint in
      // texts/epictetus-enchiridion.txt (the same translation), which has the
      // intended reading at each; the printed 1890 page was not reachable
      // (archive.org refused by the proxy).
      fixes: [
        [/this occurrence itself,- for another/g, 'this occurrence itself,—for another', '"-" for "—" (16, "itself,—for another")'],
        [/you will be \.nobody anywhere/g, 'you will be nobody anywhere', 'stray full stop (24, "be nobody")'],
        [/rejoice that he\. has them/g, 'rejoice that he has them', 'stray full stop (25, "he has them")'],
        [/his reproaches, his- correction/g, 'his reproaches, his correction', 'stray hyphen (30, "his correction")'],
        [/For ever\} creature/g, 'For every creature', '"ever}" for "every" (31)'],
        [/trembling, -but/g, 'trembling,—but', '"-" for "—" (32, "trembling,—but")'],
        [/or drink, -the vulgar/g, 'or drink,—the vulgar', '"-" for "—" (33, "drink,—the vulgar topics")'],
        [/points of time, -that/g, 'points of time,—that', '"-" for "—" (34, "time,—that in which")'],
        // Higginson's signature on his notes, printed "—H." as Carter's is "—C." (27).
        [/the Discourses\.-H\./g, 'the Discourses.—H.', 'note signature (29, "—H.")'],
        [/by the Deity\.- H\./g, 'by the Deity.—H.', 'note signature (32 note, "—H.")'],
        // Chapter 53: the sources of the four quoted maxims were Higginson's
        // footnotes in print (the reprint keeps them as notes 8 to 11); in the
        // TEI they are inline <bibl>s with a stray signature after each. They
        // become notes on 53, and the two prose quotations get their marks.
        [/<bibl>Cleanthes, in Diogenes Laertius, quoted also by Seneca, Epistle 107\.- H\.<\/bibl>/g, '<note>Cleanthes, in Diogenes Laertius, quoted also by Seneca, Epistle 107.—H.</note>', 'source of the first maxim as a note (53)'],
        [/<bibl>Euripides, Fragments\.<\/bibl> <\/cit>—H\./g, '<note>Euripides, Fragments.—H.</note> </cit>', 'source of the second maxim as a note (53)'],
        [/<quote>O Crito, if it thus pleases the gods, thus let it be\.<\/quote> <bibl n="Plat\. Crito 54e">Plato, Crito,17<\/bibl> <\/cit>-H\./g, '<q>O Crito, if it thus pleases the gods, thus let it be.</q> <note>Plato, Crito, 17.—H.</note> </cit>', 'third maxim quoted, its source as a note (53)'],
        [/<quote>Anytus and Melitus may kill me indeed; but hurt me they cannot\.<\/quote> <bibl n="Plat\. Apol\. 30c">Apology, 18\.<\/bibl> <\/cit> -H\./g, '<q>Anytus and Melitus may kill me indeed; but hurt me they cannot.</q> <note>Apology, 18.—H.</note> </cit>', 'fourth maxim quoted, its source as a note (53)'],
      ],
    },
    expect: ['Thomas Wentworth Higginson', 'The Enchiridion', 'Thomas Nelson'],
    cleaningNote: 'From the Perseus TEI of the 1890 Nelson edition: one chunk per chapter, cited by the standard chapter number (1 to 53), replacing the 400-word windows of the 1948 reprint. Chapter 29 is printed in this edition as Higginson\'s one-line note that it repeats Discourses 3.15, and is kept as printed. The notes (Carter\'s on 27, Higginson\'s on 32, and the sources of the four maxims in 53, inline <bibl>s in the TEI) are staged as note chunks linked to their chapter. Quotation marks are restored from <q> markup and the verse of 53 joined with " / ". Ten transcription slips are corrected (parse.fixes), each checked against the 1948 reprint of the same translation, not against the printed 1890 page.',
  },
  // ---- Hierocles, Ethical Fragments, Taylor 1822 (2026-12-10) -------------
  // Requested by Kyle, 2026-12-10 ("Add Taylor's Hierocles"), so that the
  // Circles of Concern exhibit can quote Hierocles' circles word for word.
  // Staged only; promotion is Kyle's call. The session's egress proxy refused
  // downloads from www.gutenberg.org, so the text was read in a browser from
  // Gutenberg eBook #75184 and transcribed by hand into TEI
  // (data/raw/<slug>/). Admission record:
  // docs/corpus/ADMISSIONS_2026-12-10_HIEROCLES_TAYLOR.md.
  {
    slug: 'hierocles-ethical-fragments-taylor-1822', batch: 'hierocles-taylor-2026-12', citedBy: ['Requested by Kyle, 2026-12-10'],
    tier: 1, author: 'Hierocles', work: 'Ethical Fragments (tr. Taylor)',
    language: 'english', translator: 'Thomas Taylor',
    edition: 'Political Fragments of Archytas, Charondas, Zaleucus, and other Ancient Pythagoreans, Preserved by Stobæus; and also, Ethical Fragments of Hierocles (Chiswick: printed by C. Whittingham for the translator, 1822), pp. 75–115',
    edition_year: 1822,
    text_type: 'primary', quotable_on_air: true, license_status: PD_US,
    urls: [], localFiles: ['hierocles-ethical-fragments-taylor-1822.xml'],
    sourceUrl: 'https://www.gutenberg.org/ebooks/75184',
    licenseEvidence: 'Thomas Taylor, tr., Political Fragments of Archytas, Charondas, Zaleucus, and other Ancient Pythagoreans, Preserved by Stobæus; and also, Ethical Fragments of Hierocles. Chiswick: printed by C. Whittingham for the translator, 1822. Published in 1822, before 1931: public domain in the United States. Read from Project Gutenberg eBook #75184 (released 2025-01-23), whose header gives the original publication as "Chiswick: Printed for the translator, 1822" and the translator as Thomas Taylor; the eBook was produced by the Online Distributed Proofreading Team from Internet Archive page images.',
    parser: 'perseus-tei',
    parse: {
      labelOf: (c) => HIEROCLES_FRAGMENTS[String(c).split('.')[0]],
      pages: true,
      noteNumbers: true,
    },
    // "Fragment 6, pp. 106–107": Taylor's seven fragments, numbered in his
    // order, with the printed pages. The paragraph numbers inside a fragment
    // belong to this transcription, not to a reference system, so they stay
    // out of the locator.
    locatorOf: (c) => `Fragment ${c.parent}, ${String(c.printed_pages).includes('–') ? 'pp.' : 'p.'} ${c.printed_pages}`,
    expect: ['Thomas Taylor', 'Chiswick', '1822', 'circumscribed by many circles'],
    cleaningNote: 'Hand transcription of Taylor\'s Ethical Fragments of Hierocles (pp. 75–115 of the 1822 volume), read from Project Gutenberg\'s proofread HTML of eBook #75184; the download itself was refused by the session\'s proxy. Each of the seven fragments is a chapter and each printed paragraph a section; chunks never cross a fragment. Printed pages come from <pb> markers. Taylor\'s footnotes 36 to 53 leave the body and are staged as note chunks under his own numbers. Verse quotations are joined with " / ". The only departures from the printed page are Project Gutenberg\'s three corrections ("separated" for "seperated", p. 81; "affairs" for a line-broken "af-affairs", p. 98; "th\'" for "the\'" in note 51), recorded in the TEI header. Taylor ascribes the fragments to Hierocles of Alexandria, the fifth-century Platonist; they are now generally given to Hierocles the Stoic (second century AD), whose On Appropriate Acts Stobaeus excerpts. The author is held as "Hierocles", which the corpus agents already map to the Stoics.',
    registrations: [
      { question_id: 'Q08', role: 'defends', position: 'Each person stands at the centre of concentric circles: the mind with the body, then parents, brothers, wife and children, then the nearer and the remaining kin, the common people, the tribe, the citizens, the neighbouring towns, the province, and outermost the whole human race. Right conduct draws the circles in toward the centre, treating each ring as if it stood one closer and calling cousins brothers and uncles fathers (Fragment 6).' },
      { question_id: 'Q06', role: 'defends', position: 'Nature gave plants nature alone, animals impulse, and man reason, so that he might look to Nature herself and choose what accords with her; marriage and children are duties because Nature made us social and fitted us for them, and a single life is chosen only when circumstances require it (Fragment 5).' },
      { question_id: 'Q10', role: 'defends', position: 'The country is a secondary god and a first parent, to be preferred to oneself and one\'s family, since the citizen\'s good is one with the city\'s as a finger\'s is with the hand; its laws and old customs are to be kept, and children are owed to the city as its future citizens (Fragments 2 and 5).' },
      { question_id: 'Q01', role: 'defends', position: 'The gods are immutable and never the cause of evil, which proceeds from vice alone; the misfortunes they send are punishment and correction, not malice, and poetry errs in saying they can be bent by offerings (Fragment 1).' },
    ],
  },
  // ---- Schopenhauer, The World as Will and Idea, Haldane & Kemp (2026-12-14)
  // Requested by Kyle, 2026-12-14 ("Add Schopenhauer instead", in place of a
  // copyrighted 2020 study of Schopenhauer). Staged only; promotion is Kyle's
  // call. The session's egress proxy refused www.gutenberg.org and
  // archive.org, so the three volumes were read from Project Gutenberg's own
  // TEI files (#38427, #40097, #40868) in the GITenberg git mirror, at pinned
  // commits (data/raw/<slug>/manifest.json). Admission record:
  // docs/corpus/ADMISSIONS_2026-12-14_SCHOPENHAUER_HALDANE_KEMP.md.
  {
    slug: 'schopenhauer-world-as-will-haldane-kemp-1909', batch: 'schopenhauer-haldane-kemp-2026-12', citedBy: ['Requested by Kyle, 2026-12-14'],
    tier: 1, author: 'Arthur Schopenhauer', work: 'The World as Will and Idea',
    language: 'english', translator: 'R. B. Haldane and J. Kemp',
    edition: 'The World as Will and Idea, tr. R. B. Haldane and J. Kemp, 3 vols. (London: Kegan Paul, Trench, Trübner & Co., 1909): vol. 1, seventh edition; vols. 2 and 3, sixth edition. First published 1883–1886.',
    edition_year: 1909,
    text_type: 'primary', quotable_on_air: true, license_status: PD_US,
    urls: [], localFiles: ['38427-tei.tei', '40097-tei.tei', '40868-tei.tei'],
    sourceUrl: 'https://www.gutenberg.org/ebooks/38427',
    licenseEvidence: 'Arthur Schopenhauer, The World as Will and Idea, tr. R. B. Haldane and J. Kemp, 3 vols. London: Kegan Paul, Trench, Trübner & Co., 1909 (vol. 1 seventh edition, vols. 2 and 3 sixth edition; first published 1883–1886). Published in 1909, before 1931: public domain in the United States. Read from Project Gutenberg eBooks #38427, #40097 and #40868 (https://www.gutenberg.org/ebooks/38427, /40097, /40868), whose title pages give the translators, the publisher and the 1909 printings; the eBooks were produced by Gutenberg volunteers from page images.',
    parser: 'pg-tei',
    parse: {
      headAction: schopenhauerHead,
      fixes: { 1: SCHOPENHAUER_VOL1_CORRIGENDA },
    },
    locatorOf: schopenhauerLocator,
    expect: ['R. B. Haldane', 'J. Kemp', 'Kegan Paul', '1909', 'The world is my idea', 'Frankfort-on-the-Maine'],
    cleaningNote: 'Schopenhauer\'s own text from the three volumes of Haldane and Kemp\'s translation (the work now usually called The World as Will and Representation; H&K render Vorstellung as "idea"). Kept: the prefaces to the first, second and third editions (the third, which H&K printed among the corrigenda at the end of vol. 3, cited 4.n), the four Books by section (§ 1 to 71, cited 1.<§>.<paragraph>), the Criticism of the Kantian Philosophy (2.n), and the fifty chapters of Supplements (3.<chapter>.<paragraph>). Left out as the translators\' own matter: their preface, their abstract of the Fourfold Root in the appendix to vol. 3, the index and the corrigenda list. Each printed paragraph is a section and chunks never cross a §, a chapter or a preface; a paragraph over 600 words is cut at sentence ends into parts of about 420 words, joined again with a space when they share a chunk. Schopenhauer\'s footnotes stay with his text, after the paragraph that calls them, as "[Note: ...]", and a note on a chapter heading opens the chapter in brackets. Book epigraphs open the Book\'s first section. Printed pages come from Gutenberg\'s page markers, per volume. Forty-three of the translators\' own corrections to vol. 1 (their "Corrigenda and Addenda in Vol. I", end of vol. 3), which the Gutenberg text does not carry, are applied as fixes, among them the missing heading "§ 25" (p. 166); the rest are listed in the admission record with the reason each was left. Greek is as Gutenberg transcribed it, mostly without accents. Not compared with page images.',
    registrations: [
      { question_id: 'Q05', role: 'complicates', position: 'Stoic ethics is the most complete attempt to use reason to spare us pain: by knowing that what we lose was never ours to keep we are freed from desire and fear. Schopenhauer admires it but judges it a contradiction, wanting to live without suffering, and calls the sage a lay-figure; peace comes not from reason\'s insight into goods and evils but from the will turning against itself (First Book, § 16; Supplements, ch. 16).' },
      { question_id: 'Q09', role: 'complicates', position: 'Agrees that fortune cannot make a life good, but denies that anything can: all satisfaction is only the end of a want, never a positive good, and life swings like a pendulum between pain and ennui, so the Stoic promise of happiness through virtue fails as surely as the promise of happiness through goods (Fourth Book, §§ 56–59; Supplements, ch. 46).' },
      { question_id: 'Q11', role: 'complicates', position: 'Death ends the individual, its consciousness and its intellect, which are phenomena under time; but the will, the inner nature of which every individual is an appearance, is untouched by birth and death, so we are right neither to hope for personal survival nor to fear annihilation (Fourth Book, § 54; Supplements, ch. 41).' },
      { question_id: 'Q01', role: 'attacks', position: 'The inner nature of the world is a blind, endless striving with no aim and no reason, and the order we find in it is the form of our own knowing; far from a providential cosmos, this is the worst of possible worlds, as bad as a world can be and still go on existing (Second Book, §§ 27–29; Supplements, chs. 28 and 46).' },
      { question_id: 'Q07', role: 'complicates', position: 'Every action follows with strict necessity from a person\'s unalterable character and the motives presented, yet responsibility is real because freedom lies not in single acts but in what one is: what we do follows from what we are, so the root of guilt lies in our being rather than in the single act (Fourth Book, §§ 55 and 70; Supplements, chs. 47 and 48).' },
    ],
  },
];

// Cato the Younger: a chunk is cited by chapter when it holds the whole
// chapter, and by chapter and section range when it holds part of one.
function catoChapterOf(c) { return String(c.parent); }
function catoSectionsIn(chapter, sections) {
  return sections.filter((s) => String(s.cite).split('.')[0] === chapter).map((s) => String(s.cite).split('.')[1]);
}
function catoRange(c) {
  const first = String(c.cites[0]).split('.')[1];
  const last = String(c.cites[c.cites.length - 1]).split('.')[1];
  return first === last ? first : `${first}–${last}`;
}
function catoWhole(c, sections) {
  return c.cites.length === catoSectionsIn(catoChapterOf(c), sections).length;
}
function catoLocator(c, sections) {
  const ch = catoChapterOf(c);
  return catoWhole(c, sections) ? `Plut. Cat. Min. ${ch}` : `Plut. Cat. Min. ${ch}.${catoRange(c)}`;
}
function catoLabel(c, sections) {
  const ch = catoChapterOf(c);
  if (catoWhole(c, sections)) return `Chapter ${ch}`;
  const r = catoRange(c);
  return `Chapter ${ch}, ${r.includes('–') ? 'sections' : 'section'} ${r}`;
}

// Schopenhauer, The World as Will and Idea (Haldane & Kemp, 1909): what each
// heading in Gutenberg's three TEI files is. A heading not named here refuses
// the source. Citations: 0.1 and 0.2 the prefaces to the first and second
// editions, 1.<§> the four Books, 2 the Criticism of the Kantian Philosophy,
// 3.<chapter> the Supplements, 4 the preface to the third edition.
const ROMAN = { I: 1, V: 5, X: 10, L: 50, C: 100 };
function romanToInt(r) {
  let n = 0;
  for (let i = 0; i < r.length; i++) {
    const v = ROMAN[r[i]];
    n += v < (ROMAN[r[i + 1]] || 0) ? -v : v;
  }
  return n;
}
const ORDINAL_BOOK = { First: 'First Book', Second: 'Second Book', Third: 'Third Book', Fourth: 'Fourth Book' };
function schopenhauerHead(head, state) {
  const h = head.replace(/\s+/g, ' ').trim();
  let m;
  if (h === 'Footnotes') return { stop: true };
  if (h === "Translators' Preface.") return { skip: true };
  if ((m = h.match(/^Preface To The (First|Second) Edition\.$/i))) {
    const n = m[1].toLowerCase() === 'first' ? 1 : 2;
    return { unit: `0.${n}`, key: `pref${n}`, label: `Preface to the ${m[1]} Edition` };
  }
  if ((m = h.match(/^(First|Second|Third|Fourth) Book\. The World As (Idea|Will)\.$/i))) {
    return { unit: '1', key: 's', sectionMarker: /^§\s*(\d+)\./, label: `${ORDINAL_BOOK[m[1]]}: The World as ${m[2]}` };
  }
  if (/^(First|Second) Aspect\./i.test(h) || /^(First|Second) Half\./i.test(h) || /^Figure \d+$/.test(h)) return { ignore: true };
  if (h === 'Appendix: Criticism of the Kantian Philosophy.') return { unit: '2', key: 'kant', label: 'Appendix: Criticism of the Kantian Philosophy' };
  if ((m = h.match(/^Supplements to the (First|Second|Third|Fourth) Book\.$/i))) return { context: `Supplements to the ${m[1]} Book` };
  // Vol. 3 ends with the translators' appendix: an abstract of the Fourfold
  // Root, in eight bare "Chapter" headings, then the index.
  if (h === 'Appendix.' || h === 'Abstract.' || h === 'Index.') { state.translatorsMatter = true; return { skip: true }; }
  if ((m = h.match(/^Chapter ([IVXLC]+)\.\s*(.*)$/))) {
    if (state.translatorsMatter) return { skip: true };
    const n = romanToInt(m[1]);
    if (!m[2] || !state.context) return { unknown: true };
    return { unit: `3.${n}`, key: `ch${n}`, label: `${state.context}, ch. ${n}: ${m[2].replace(/\.$/, '')}` };
  }
  if (h === 'Notes to the Annexed Table.' || /^\(\d\) To No\. \d+ of Matter\.$/.test(h) || h === 'Note On What Has Been Said About Bichat.') return { subhead: true };
  // The preface to the third edition, which H&K printed at the head of their
  // corrigenda to vol. 1 ("Page xxxii. insert"). The list after it is theirs.
  if (h === 'Corrigenda And Addenda In Vol. I.') {
    return { unit: '4', key: 'pref3', label: 'Preface to the Third Edition', keepFrom: /^What is true and genuine/, keepThrough: /September 1859/ };
  }
  return { unknown: true };
}

// "§ 54 (vol. 1, pp. 350–352)", "Supplements, ch. 41 (vol. 3, pp. 249–251)":
// H&K's volume and pages, so a quotation can be found in the printed book.
function schopenhauerLocator(c) {
  const [vol, key] = String(c.parent).split('|');
  const v = vol.replace(/^v/, '');
  const pages = c.printed_pages ? `, ${String(c.printed_pages).includes('–') ? 'pp.' : 'p.'} ${c.printed_pages}` : '';
  let where;
  if (/^s\d+$/.test(key)) where = `§ ${key.slice(1)}`;
  else if (/^ch\d+$/.test(key)) where = `Supplements, ch. ${key.slice(2)}`;
  else if (key === 'kant') where = 'Criticism of the Kantian Philosophy';
  else if (key === 'pref1') where = 'Preface to the First Edition';
  else if (key === 'pref2') where = 'Preface to the Second Edition';
  else if (key === 'pref3') return `Preface to the Third Edition (printed in vol. 3${pages}, among the corrigenda)`;
  else where = key;
  return `${where} (vol. ${v}${pages})`;
}


module.exports = { BATCH, SOURCES, dl6Life };
