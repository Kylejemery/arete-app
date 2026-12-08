'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { openAppSubscription } from '@/lib/inApp';
import ReaderView, { type ReaderTarget } from './Reader';
import { SERIF, SANS, MONO, GOLD, GOLD_L, IVORY, TEXT, MUTED, foldText } from './theme';

// The reader's session, when there is one, travels with Symposium calls so
// the backend applies the tiered daily quota per user (free 5, Premium 50,
// Pro unlimited) instead of per IP. Anonymous readers still get the free
// quota — nothing here requires signing in.
async function sessionAuthHeader(): Promise<Record<string, string>> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {};
  } catch {
    return {};
  }
}

// Every Observatory piece has a public page of its own at
// /observatory/<kind>/<id> (server-rendered, with a link preview) — that is
// what the share buttons copy.
type ShareKind = 'tension' | 'inquiry' | 'dream' | 'convergence' | 'world';
function shareUrl(kind: ShareKind, id: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://academy.pursuearete.com';
  return `${origin}/observatory/${kind}/${id}`;
}

// ---------------------------------------------------------------------------
// The Library of Arete — a living philosophical library you can "play" in.
// Four rooms over one shell. Phase 1 wires the Reading Room (read every primary
// text in full) and the Symposium (sit with a master, or stage a debate) to the
// real corpus; the Atrium is a light landing and the Observatory is forthcoming.
// ---------------------------------------------------------------------------

// The Railway backend, addressed directly for the one thing the Next proxy
// cannot carry well: the Observatory's Server-Sent Events stream.
const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'https://arete-app-production.up.railway.app';

// The corpus-concludes hue — a cool cyan, distinct from the green the corpus
// uses for freshly-ingested synthesis: a conclusion is arrived-at, not found.
const CONV_COLOR = '#5ab0c9';

type Room = 'atrium' | 'reading' | 'symposium' | 'observatory';

type LibText = {
  id: string;
  author: string;
  work: string;
  title: string;
  era: string;
  textType: 'primary' | 'scholarship' | 'synthesis' | 'modern_primary';
  tradition: 'stoic' | 'wider' | 'synthesis';
  passages: number;
  translator: string | null;
  sourceUrl: string | null;
  spine: string;
  excerpt: string;
};

type Reader = {
  author: string;
  work: string;
  title: string;
  era: string;
  translator: string | null;
  sourceUrl: string | null;
  page: number;
  totalPages: number;
  totalPassages: number;
  body: string;
  firstChunk?: number;
  chunkStarts?: number[] | null;
};

type Related = { id: string; author: string; work: string; title: string; reason: string };

type ObsConcept = {
  id: string; name: string; voices: string[]; passages: number; magnitude: number;
  activity?: number; // 0..1 — how recently the corpus has worked this concept; drives brightness
  weekRetrievals?: number; // real retrieval count, last 7 days — drives breathing RATE
  tradition?: Tradition;   // dominant tradition among its voices — drives color
  synthesis: { title: string; status: string; excerpt: string; divergence: string | null } | null;
  x?: number; y?: number;
};

// The living-sky state payload (GET /api/observatory/state). Every field is
// optional-by-absence: a database missing the agent tables returns empty
// arrays / nulls and the corresponding visual layer is simply not drawn.
type ObsState = {
  generatedAt: string;
  corpus: { totalChunks: number; authorCount: number; byAuthor: Record<string, number>; byConcept: Record<string, number> };
  recentActivity: { day: Record<string, number>; week: Record<string, number>; weekByAuthor: Record<string, number> };
  inquiries: { id: string; question: string; created_at: string }[];
  tensions: { id: string; title: string; poleA: { author: string | null; concept: string | null }; poleB: { author: string | null; concept: string | null }; created_at: string }[];
  dreams: { id: string; dream_type: string; created_at: string }[];
  births: { author: string; work: string; firstChunkAt: string }[];
  agentPulse: { schedule: { agent: string; dow?: number; daily?: boolean; hour: number; minute: number; caption: string }[]; lastRuns: Record<string, string> };
  chronology: Record<string, unknown>[] | null;
};
type ObsData = {
  concepts: ObsConcept[];
  edges: [string, string][];
  freshEdges?: [string, string][]; // edges touching a freshly-ingested concept; fire brighter
  learnedEdges?: [string, string, number][]; // Hebbian graph (Consolidation Agent): weight 0..1 drives line thickness
  recent: { mostAsked: string[]; tensions: { title: string; concept: string }[]; newIngests: { title: string; concept: string }[]; gaps: string[] };
};

// An approved, publicly-surfaced open question from the Inquiry Agent. The
// fields below `authorCount` are the full reading — the pursuit the corpus
// attempted and where it ran out — shown in the detail overlay. They are
// optional so an older backend (which sent the teaser alone) still renders.
type OpenInquiry = {
  id: string; question: string; confidence: string | null; authorCount: number;
  origin?: string | null; pursuit?: string | null; whereCorpusRunsOut?: string | null; authors?: string[];
};
// A pole of a tension: who holds it, where, and the steelmanned summary.
type TensionPole = { author: string | null; work: string | null; summary: string | null };
// An approved, publicly-surfaced philosophical contradiction from the Tension
// Agent — named, held open, never resolved. `firstSentence` names it on the
// card; everything from `statement` on is the full reading in the overlay,
// optional for the same backward-compatibility reason as OpenInquiry.
type OpenTension = {
  id: string; title: string; firstSentence: string; authors: string[];
  statement?: string; positions?: TensionPole[]; livedStakes?: string | null;
  tensionType?: string | null; isResolvable?: string | null; resolutionNote?: string | null;
};
// An approved, publicly-surfaced dream from the Dreaming Agent — corpus
// conjecture, clearly labeled, never the words of any historical thinker.
type OpenDream = { id: string; dreamType: string; title: string | null; content: string | null; firstLine: string | null; seedAuthors: string[] };
// A ledger entry: the same dream with its FULL text (the teaser truncates
// meditations and thought experiments; the ledger never does). `starred` is
// the reviewer's mark, not a ranking.
type FullDream = { id: string; dreamType: string; title: string | null; content: string; seedAuthors: string[]; seedSummary: string | null; starred: boolean; dreamWeek: string | null };
// The Tension Agent's honest classification, in reader's English.
const TENSION_TYPE_LABEL: Record<string, string> = {
  genuine_contradiction: 'Genuine contradiction', contextual_divergence: 'Contextual divergence',
  terminological: 'Terminological', developmental: 'Developmental',
};
const RESOLVABLE_LABEL: Record<string, string> = {
  no: 'Not resolvable', possibly: 'Possibly resolvable', apparent_only: 'Apparent only',
};
const DREAM_TYPE_LABEL: Record<string, string> = {
  aphorism: 'Aphorism', thought_experiment: 'Thought experiment', proposition: 'Proposition', meditation: 'Meditation',
};
// The World Agent's weekly reading of the outside world. `response` is the
// corpus's actual answer to the dominant signal (400-600 words) — the card
// names the signal, the overlay carries the response.
type WorldResponse = {
  id: string; dominantSignal: string; tension: string | null; authors: string[]; week: string;
  response?: string | null; signals?: { signal: string; category: string | null }[];
};
// What the detail overlay is showing. Convergences and dreams have their own
// overlays already; this one carries the three kinds that had none.
type FeedDetail =
  | { kind: 'inquiry'; inquiry: OpenInquiry }
  | { kind: 'tension'; tension: OpenTension }
  | { kind: 'world'; world: WorldResponse };

// The detail overlay's per-kind accent and heading, and the two shared bits of
// chrome it repeats (a classification pill and a section label).
const DETAIL_ACCENT: Record<FeedDetail['kind'], string> = { inquiry: GOLD, tension: '#d97a6a', world: '#d99a6a' };
const DETAIL_TAG: Record<FeedDetail['kind'], string> = { inquiry: 'Open inquiry', tension: 'Open tension', world: 'The corpus is responding to' };
const DETAIL_PILL: CSSProperties = { fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.1em', textTransform: 'uppercase', padding: '3px 9px', borderRadius: 999, border: '1px solid rgba(201,168,76,0.2)', color: MUTED };
const DETAIL_LABEL: CSSProperties = { fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.18em', textTransform: 'uppercase', color: GOLD, margin: '0 0 6px' };

// The Convergence Agent's conclusions — "The Corpus Concludes". A conclusion the
// corpus assembled from far-apart passages, never stated in any one of them.
type OpenConvergence = { id: string; title: string; conclusion: string; entailment: string | null; novelty: string | null; authors: string[]; traditions: string[]; spread: number | null; pursuit: string | null; breakpoint: string | null; starred: boolean };

type Master = {
  id: string;
  name: string;
  voice: string;
  initial: string;
  accent: string;
  textColor: string;
  greeting: string;
  oracleAuthor: string | null;
};

const MASTERS: Master[] = [
  { id: 'corpus', name: 'The Corpus', voice: 'Many minds, one counsel', initial: '✶', accent: GOLD, textColor: '#0a1020', oracleAuthor: null,
    greeting: 'You stand inside the whole tradition at once. Ask, and many voices will answer as one.' },
  { id: 'socrates', name: 'Socrates', voice: 'Athens · asks until you know', initial: 'Σ', accent: '#1d2c4a', textColor: GOLD_L, oracleAuthor: null,
    greeting: 'I know nothing worth teaching — but I am very good at questions. Shall we find out together what you actually believe?' },
  { id: 'zeno', name: 'Zeno of Citium', voice: 'Founder of the Porch', initial: 'Z', accent: '#0f2e1a', textColor: GOLD_L, oracleAuthor: null,
    greeting: 'I lost everything in a shipwreck and called it the most prosperous voyage I ever made. Tell me — what do you think you have lost?' },
  { id: 'epictetus', name: 'Epictetus', voice: 'Unsparing, exact', initial: 'E', accent: '#0f2744', textColor: GOLD_L, oracleAuthor: 'Epictetus',
    greeting: 'Begin here: in this trouble of yours, what is actually yours to command? Name it plainly and we will start.' },
  { id: 'marcus', name: 'Marcus Aurelius', voice: 'Calm, reflective', initial: 'M', accent: '#2d1b4e', textColor: GOLD_L, oracleAuthor: 'Marcus Aurelius',
    greeting: 'I keep this journal to steady myself, not to instruct anyone. But sit — let us try to see the thing clearly together.' },
  { id: 'seneca', name: 'Seneca', voice: 'Warm, worldly', initial: 'S', accent: '#3a2415', textColor: GOLD_L, oracleAuthor: 'Seneca',
    greeting: 'Speak as you would to a friend who has time for you. What weighs on you tonight?' },
  { id: 'montaigne', name: 'Michel de Montaigne', voice: 'Curious, candid, essayist of the self', initial: 'M', accent: '#41302a', textColor: GOLD_L, oracleAuthor: 'Michel de Montaigne',
    greeting: 'I have spent a lifetime studying the one subject I can observe up close — myself — and I am still routinely surprised. Come, let us examine yours together.' },
];

// Who can take the chairs in a staged debate. Ids must match the server's
// DEBATE_MASTERS map; every debater is grounded in their own corpus passages.
const DEBATERS: { id: string; name: string }[] = [
  { id: 'socrates',  name: 'Socrates' },
  { id: 'zeno',      name: 'Zeno of Citium' },
  { id: 'epictetus', name: 'Epictetus' },
  { id: 'marcus',    name: 'Marcus Aurelius' },
  { id: 'seneca',    name: 'Seneca' },
  { id: 'musonius',  name: 'Musonius Rufus' },
  { id: 'cicero',    name: 'Cicero' },
  { id: 'plato',     name: 'Plato' },
  { id: 'aristotle', name: 'Aristotle' },
  { id: 'plutarch',  name: 'Plutarch' },
  { id: 'montaigne', name: 'Michel de Montaigne' },
  { id: 'confucius', name: 'Confucius' },
  { id: 'laozi',     name: 'Laozi' },
  { id: 'suntzu',    name: 'Sun Tzu' },
];
const masterById = (id: string) => MASTERS.find(m => m.id === id) || MASTERS[0];

const SUGGESTED = [
  'What is actually mine to control here?',
  'I keep avoiding something. Why?',
  'Is it weak to grieve?',
  'How do I quiet a restless mind?',
];

const DEBATE_QS = [
  { text: 'Should the wise person ever feel grief?', a: 'seneca', b: 'epictetus', pair: 'Seneca vs Epictetus' },
  { text: 'Is it enough to endure — or must we act?', a: 'epictetus', b: 'marcus', pair: 'Epictetus vs Marcus' },
  { text: 'Does loving fate make us passive?', a: 'marcus', b: 'seneca', pair: 'Marcus vs Seneca' },
  { text: 'Can a person ever truly know themselves?', a: 'montaigne', b: 'socrates', pair: 'Montaigne vs Socrates' },
  { text: 'Is the good life found in effort or in ease?', a: 'confucius', b: 'laozi', pair: 'Confucius vs Laozi' },
];

const MURMURS = [
  'It is not things that disturb us, but our judgments about things. — Epictetus',
  'If you are distressed by anything external, the pain is not due to the thing itself, but to your estimate of it. — Marcus Aurelius',
  'We suffer more often in imagination than in reality. — Seneca',
  'Waste no more time arguing what a good person should be. Be one. — Marcus Aurelius',
  'No one is free who is not master of themselves. — Epictetus',
  'Every day should be regulated as if it were the one that rounds out and completes our lives. — Seneca',
];

type SitMsg =
  | { role: 'user'; text: string }
  | { role: 'master'; masterId: string; text: string; rec: { author: string; work: string; title: string; url?: string | null } | null };

type DebateLine = { who: 'a' | 'b'; speaker: string; text: string };

export default function LibraryOfArete() {
  const [room, setRoom] = useState<Room>('atrium');

  // ---- reading ----
  const [texts, setTexts] = useState<LibText[]>([]);
  const [textsLoading, setTextsLoading] = useState(true);
  const [pendingReview, setPendingReview] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [active, setActive] = useState<{ author: string; work: string; title: string } | null>(null);
  const [reader, setReader] = useState<Reader | null>(null);
  const [readerLoading, setReaderLoading] = useState(false);
  const [related, setRelated] = useState<Related[]>([]);
  // Where a deep link (?text=&page=&p=|&c=) asks the reader to land.
  const [target, setTarget] = useState<ReaderTarget>(null);
  const clearTarget = useCallback(() => setTarget(null), []);

  // ---- symposium ----
  const [symMode, setSymMode] = useState<'sit' | 'debate'>('sit');
  const [symMaster, setSymMaster] = useState('corpus');
  const [messages, setMessages] = useState<SitMsg[]>([]);
  const [symInput, setSymInput] = useState('');
  const [symThinking, setSymThinking] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  // True after a 429 on the free quota: the Symposium footer then offers the
  // upgrade rather than just "return tomorrow".
  const [quotaUpgrade, setQuotaUpgrade] = useState(false);
  const [quotaLimit, setQuotaLimit] = useState<number | null | undefined>(undefined);
  const [quotaTier, setQuotaTier] = useState<string | null>(null);

  const [debateInput, setDebateInput] = useState('');
  const [debateQ, setDebateQ] = useState('');
  const [debateNote, setDebateNote] = useState('');
  const [debateLines, setDebateLines] = useState<DebateLine[]>([]);
  const [debatePair, setDebatePair] = useState<{ a: string; b: string } | null>(null);
  const [debateLoading, setDebateLoading] = useState(false);
  const [debateRunning, setDebateRunning] = useState(false);
  const debateTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // ---- load the shelves once ----
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/library/texts');
        const data = await res.json();
        if (!cancelled) {
          setTexts(data.texts || []);
          setPendingReview(data.pendingReview || 0);
        }
      } catch {
        /* shelves stay empty; UI shows a quiet notice */
      } finally {
        if (!cancelled) setTextsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Detect the admin so the synthesis shelf can surface the review queue.
  useEffect(() => {
    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => {
      const adminEmail = process.env.NEXT_PUBLIC_ADMIN_EMAIL;
      if (!cancelled && data.user?.email && adminEmail && data.user.email === adminEmail) {
        setIsAdmin(true);
      }
    }).catch(() => { /* not signed in — stays non-admin */ });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => () => { debateTimers.current.forEach(clearTimeout); }, []);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, symThinking]);

  const go = (r: Room) => setRoom(r);

  // ---- reading actions ----
  const openWork = useCallback(async (author: string, work: string, title: string, page = 0) => {
    setRoom('reading');
    setActive({ author, work, title });
    setReader(null);
    setRelated([]);
    setReaderLoading(true);
    try {
      const [tRes, rRes] = await Promise.all([
        fetch(`/api/library/text?author=${encodeURIComponent(author)}&work=${encodeURIComponent(work)}&page=${page}`),
        fetch('/api/library/related', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ author, work }),
        }),
      ]);
      const tData = await tRes.json();
      if (tRes.ok) setReader(tData);
      const rData = await rRes.json().catch(() => ({ related: [] }));
      setRelated(rData.related || []);
    } catch {
      /* reader error handled by empty state */
    } finally {
      setReaderLoading(false);
    }
  }, []);

  const gotoPage = useCallback(async (page: number) => {
    if (!active) return;
    setReaderLoading(true);
    try {
      const res = await fetch(`/api/library/text?author=${encodeURIComponent(active.author)}&work=${encodeURIComponent(active.work)}&page=${page}`);
      const data = await res.json();
      if (res.ok) {
        setReader(data);
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } finally {
      setReaderLoading(false);
    }
  }, [active]);

  const closeText = () => {
    setActive(null); setReader(null); setRelated([]); setTarget(null);
    window.history.replaceState(null, '', window.location.pathname);
  };

  // A shared link opens straight onto its passage: /library?text=Author::Work&page=3&p=12
  // A citation links to the passage itself: /library?chunk=<rag_corpus id>&q=<its opening words>.
  // The chunk's page is looked up rather than carried in the link, because it
  // moves whenever the work's rows change. text=Author::Work, when present, is
  // the fallback if the lookup fails.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const chunkId = sp.get('chunk');
    if (!chunkId) return;
    const quote = sp.get('q') || undefined;
    (async () => {
      try {
        const res = await fetch(`/api/library/locate?id=${encodeURIComponent(chunkId)}`);
        if (res.ok) {
          const loc = await res.json();
          if (loc && typeof loc.author === 'string' && typeof loc.work === 'string') {
            const page = Number(loc.page) || 0;
            setTarget({ page, chunk: typeof loc.chunk === 'number' ? loc.chunk : undefined, quote });
            openWork(loc.author, loc.work, loc.work, page);
            return;
          }
        }
      } catch { /* fall through to the work itself */ }
      const text = sp.get('text');
      if (text && text.includes('::')) {
        const [author, work] = text.split('::');
        if (author && work) openWork(author, work, work, 0);
      }
    })();
  }, [openWork]);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('chunk')) return;
    const text = sp.get('text');
    if (!text || !text.includes('::')) return;
    const [author, work] = text.split('::');
    if (!author || !work) return;
    const page = Math.max(0, parseInt(sp.get('page') || '0', 10) || 0);
    const p = sp.get('p');
    const c = sp.get('c');
    setTarget({ page, para: p !== null && /^\d+$/.test(p) ? parseInt(p, 10) : undefined, comment: c || undefined });
    openWork(author, work, work, page);
  }, [openWork]);

  // ---- symposium: sit ----
  const sendSit = useCallback(async (raw: string) => {
    const q = raw.trim();
    if (!q || symThinking) return;
    const master = masterById(symMaster);
    const history = messages.slice(-6).map(m =>
      m.role === 'user' ? { role: 'user', content: m.text } : { role: 'assistant', content: m.text });
    setMessages(prev => [...prev, { role: 'user', text: q }]);
    setSymInput('');
    setSymThinking(true);
    try {
      const res = await fetch('/api/oracle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await sessionAuthHeader()) },
        body: JSON.stringify({ question: q, author: master.oracleAuthor, history }),
      });
      const data = await res.json();
      if (res.status === 429) {
        setMessages(prev => [...prev, { role: 'master', masterId: symMaster,
          text: data.message || 'You have reached the free dialogues for today. Return tomorrow.', rec: null }]);
        setRemaining(0);
        setQuotaUpgrade(data.upgrade === true);
        if (typeof data.limit === 'number') setQuotaLimit(data.limit);
        if (typeof data.tier === 'string') setQuotaTier(data.tier);
        return;
      }
      setQuotaUpgrade(false);
      if (typeof data.remaining === 'number') setRemaining(data.remaining);
      if (typeof data.limit === 'number' || data.limit === null) setQuotaLimit(data.limit);
      if (typeof data.tier === 'string') setQuotaTier(data.tier);
      const src = (data.sources || [])[0];
      // Paper summaries are not shelf works: link to the actual PDF when we
      // have one, and show no card at all when we don't (an uploaded paper
      // has nothing readable to open in the Reading Room).
      const isPaper = src?.textType === 'paper_summary';
      const rec = src && (!isPaper || src.sourceUrl)
        ? { author: src.author, work: src.work, title: src.work, url: isPaper ? src.sourceUrl : null }
        : null;
      setMessages(prev => [...prev, { role: 'master', masterId: symMaster, text: data.answer || 'The Oracle is silent.', rec }]);
    } catch {
      setMessages(prev => [...prev, { role: 'master', masterId: symMaster, text: 'The Oracle is unreachable. Please try again.', rec: null }]);
    } finally {
      setSymThinking(false);
    }
  }, [symMaster, messages, symThinking]);

  // ---- symposium: debate ----
  const runDebate = useCallback(async (question: string, a: string, b: string) => {
    debateTimers.current.forEach(clearTimeout);
    debateTimers.current = [];
    setSymMode('debate');
    setDebateRunning(true);
    setDebateLoading(true);
    setDebateQ(question);
    setDebateNote('');
    setDebateLines([]);
    setDebatePair({ a, b });
    try {
      const res = await fetch('/api/library/debate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await sessionAuthHeader()) },
        body: JSON.stringify({ question, a, b }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDebateNote(data.error || 'The house could not convene.');
        setDebateLoading(false);
        return;
      }
      if (typeof data.remaining === 'number') setRemaining(data.remaining);
      if (typeof data.limit === 'number' || data.limit === null) setQuotaLimit(data.limit);
      if (typeof data.tier === 'string') setQuotaTier(data.tier);
      const lines: DebateLine[] = data.lines || [];
      setDebateLoading(false);
      // reveal one line at a time for the "watch them contend" effect
      lines.forEach((ln, i) => {
        const t = setTimeout(() => {
          setDebateLines(prev => [...prev, ln]);
          if (i === lines.length - 1) {
            const nt = setTimeout(() => setDebateNote(data.note || ''), 700);
            debateTimers.current.push(nt);
          }
        }, 400 + i * 1700);
        debateTimers.current.push(t);
      });
    } catch {
      setDebateNote('The house is silent. Please try again.');
      setDebateLoading(false);
    }
  }, []);

  const resetDebate = () => {
    debateTimers.current.forEach(clearTimeout);
    debateTimers.current = [];
    setDebateRunning(false);
    setDebateLines([]);
    setDebateQ('');
    setDebateNote('');
    setDebatePair(null);
  };

  // From the Observatory: stage a debate on a concept, then jump to the Symposium.
  const debateConcept = useCallback((conceptName: string) => {
    setRoom('symposium');
    runDebate(`On "${conceptName}" — where do the thinkers diverge?`, 'seneca', 'epictetus');
  }, [runDebate]);

  // ---- derived shelves ----
  const stoicOrder = ['Marcus Aurelius', 'Epictetus', 'Seneca', 'Cleanthes', 'Cicero', 'Diogenes Laërtius', 'Arnold', 'Stock'];
  const sortStoic = (a: LibText, b: LibText) => {
    const ai = stoicOrder.indexOf(a.author), bi = stoicOrder.indexOf(b.author);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi) || a.title.localeCompare(b.title);
  };
  const stoicTexts = texts.filter(t => t.tradition === 'stoic').sort(sortStoic);
  const widerTexts = texts.filter(t => t.tradition === 'wider').sort((a, b) => a.author.localeCompare(b.author));
  const synthTexts = texts.filter(t => t.tradition === 'synthesis');

  const activeMaster = masterById(symMaster);

  return (
    <div style={{ position: 'relative', width: '100%', minHeight: '100vh', overflow: 'hidden',
      background: 'radial-gradient(ellipse 90% 55% at 50% -8%, rgba(201,168,76,0.09), transparent 60%), linear-gradient(180deg,#0a1020,#0b1124 45%,#070c1a)',
      display: 'flex', flexDirection: 'column', height: '100vh' }}>

      <style>{LIB_CSS}</style>

      {/* ambient motes */}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 0 }}>
        {MOTES.map((m, i) => (
          <span key={i} style={{ position: 'absolute', left: m.l, top: m.t, width: m.s, height: m.s, borderRadius: '50%',
            background: m.c, animation: `${m.a} ${m.d}s ease-in-out infinite ${m.delay}s` }} />
        ))}
      </div>

      {/* TOPBAR */}
      <header className="lib-topbar" style={{ position: 'relative', zIndex: 5, flexShrink: 0, display: 'flex', alignItems: 'center',
        justifyContent: 'space-between', gap: 24, padding: '0 28px', height: 62,
        borderBottom: '1px solid rgba(201,168,76,0.18)', background: 'rgba(8,13,28,0.6)', backdropFilter: 'blur(12px)' }}>
        <button onClick={() => { closeText(); go('atrium'); }} className="lib-reset" style={{ display: 'flex', alignItems: 'center', gap: 11, cursor: 'pointer' }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: GOLD, animation: 'lib-flicker 4s ease-in-out infinite' }} />
          <span style={{ fontFamily: SERIF, fontSize: 19, fontWeight: 600, letterSpacing: '0.32em', color: GOLD }}>ARETE</span>
          <span className="lib-logo-sub" style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 16, color: MUTED, letterSpacing: '0.04em' }}>· the Library</span>
        </button>
        <nav className="lib-nav" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {([['atrium', 'Atrium'], ['reading', 'Reading Room'], ['symposium', 'Symposium'], ['observatory', 'Observatory']] as [Room, string][]).map(([r, label]) => (
            <button key={r} onClick={() => go(r)} className="lib-nav-btn" style={{ position: 'relative', cursor: 'pointer', padding: '8px 14px',
              fontFamily: MONO, fontSize: 10.5, letterSpacing: '0.2em', textTransform: 'uppercase', color: room === r ? GOLD : TEXT }}>
              {label}
              {room === r && <span style={{ position: 'absolute', left: 14, right: 14, bottom: 1, height: 1, background: GOLD }} />}
            </button>
          ))}
        </nav>
        <div className="lib-status" style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: GOLD, animation: 'lib-pulse-dot 2.6s ease-in-out infinite' }} />
          <span style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.16em', color: MUTED, textTransform: 'uppercase' }}>The corpus is awake</span>
        </div>
      </header>

      {/* ROOM STAGE */}
      <div style={{ position: 'relative', zIndex: 2, flex: 1, minHeight: 0, overflow: 'hidden' }}>

        {room === 'atrium' && <Atrium texts={texts} go={go} />}

        {room === 'reading' && (
          <ReadingRoom
            stoicTexts={stoicTexts} widerTexts={widerTexts} synthTexts={synthTexts}
            textsLoading={textsLoading} active={active} reader={reader} readerLoading={readerLoading}
            related={related} openWork={openWork} gotoPage={gotoPage} closeText={closeText} goSymposium={() => go('symposium')}
            isAdmin={isAdmin} pendingReview={pendingReview} target={target} clearTarget={clearTarget}
          />
        )}

        {room === 'symposium' && (
          <Symposium
            symMode={symMode} setSymMode={setSymMode} symMaster={symMaster} setSymMaster={setSymMaster}
            activeMaster={activeMaster} messages={messages} symInput={symInput} setSymInput={setSymInput}
            symThinking={symThinking} remaining={remaining} quotaLimit={quotaLimit} quotaTier={quotaTier} quotaUpgrade={quotaUpgrade} sendSit={sendSit} openWork={openWork}
            scrollRef={scrollRef}
            debateInput={debateInput} setDebateInput={setDebateInput} debateQ={debateQ} debateNote={debateNote}
            debateLines={debateLines} debatePair={debatePair} debateLoading={debateLoading} debateRunning={debateRunning}
            runDebate={runDebate} resetDebate={resetDebate}
          />
        )}

        {room === 'observatory' && <Observatory go={go} onDebate={debateConcept} openWork={openWork} />}
      </div>
    </div>
  );
}

/* ========================= ATRIUM ========================= */
function Atrium({ texts, go }: { texts: LibText[]; go: (r: Room) => void }) {
  const primaryCount = texts.filter(t => t.textType === 'primary' || t.textType === 'scholarship').length;
  const passageCount = texts.reduce((n, t) => n + t.passages, 0);
  const doorways = [
    { key: 'reading' as Room, glyph: '❧', name: 'The Reading Room', sub: 'Pull any text from the shelves and read it in full; let the corpus recommend the next.' },
    { key: 'symposium' as Room, glyph: '⟡', name: 'The Symposium', sub: 'Sit with a master, or set two of them debating a question you pose.' },
    { key: 'observatory' as Room, glyph: '✶', name: 'The Observatory', sub: 'Wander a sky of the ideas the corpus is working through, and see where voices meet.' },
  ];
  return (
    <main style={{ height: '100%', overflowY: 'auto' }}>
      <div className="lib-fade lib-atrium-pad" style={{ maxWidth: 1080, margin: '0 auto', padding: '64px 32px 30px' }}>
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.32em', textTransform: 'uppercase', color: GOLD, marginBottom: 14 }}>The Library of Arete</div>
          <h1 style={{ fontFamily: SERIF, fontWeight: 500, fontSize: 'clamp(38px,5vw,62px)', lineHeight: 1.03, letterSpacing: '-0.01em', color: IVORY, margin: '0 auto 18px', maxWidth: 760 }}>
            A living library you can wander, read, and argue with.
          </h1>
          <p style={{ fontFamily: SERIF, fontSize: 21, fontStyle: 'italic', lineHeight: 1.55, color: MUTED, margin: '0 auto', maxWidth: 600 }}>
            Stoic at its heart, open to the wider tradition. {primaryCount > 0
              ? `${passageCount.toLocaleString()} passages across ${primaryCount} primary works — every one of them here to be read in full.`
              : 'Every primary text here to be read in full.'}
          </p>
        </div>

        <div style={{ marginTop: 40 }}>
          <div style={{ textAlign: 'center', fontFamily: MONO, fontSize: 10, letterSpacing: '0.3em', textTransform: 'uppercase', color: MUTED, marginBottom: 22 }}>— Wander the halls —</div>
          <div className="lib-doorways" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 18 }}>
            {doorways.map(d => (
              <button key={d.key} onClick={() => go(d.key)} className="lib-doorway" style={{ position: 'relative', display: 'flex', flexDirection: 'column',
                alignItems: 'center', textAlign: 'center', background: 'linear-gradient(180deg,rgba(20,30,60,0.55),rgba(9,15,30,0.7))',
                border: '1px solid rgba(201,168,76,0.2)', borderRadius: '120px 120px 16px 16px', padding: '40px 24px 28px', cursor: 'pointer', overflow: 'hidden' }}>
                <span style={{ position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)', width: '60%', height: '60%',
                  background: 'radial-gradient(ellipse at 50% 0%, rgba(201,168,76,0.14), transparent 70%)', pointerEvents: 'none' }} />
                <span style={{ fontFamily: SERIF, fontSize: 34, color: GOLD, lineHeight: 1, marginBottom: 14, position: 'relative' }}>{d.glyph}</span>
                <span style={{ fontFamily: SERIF, fontSize: 23, color: IVORY, position: 'relative' }}>{d.name}</span>
                <span style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 14.5, color: MUTED, marginTop: 6, position: 'relative', maxWidth: 200, lineHeight: 1.4 }}>{d.sub}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* murmur band */}
      <div style={{ position: 'relative', marginTop: 28, padding: '14px 0', borderTop: '1px solid rgba(201,168,76,0.16)', overflow: 'hidden', background: 'rgba(7,12,24,0.4)' }}>
        <div style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.26em', textTransform: 'uppercase', color: MUTED, textAlign: 'center', marginBottom: 9, opacity: 0.7 }}>the corpus murmurs</div>
        <div style={{ overflow: 'hidden', WebkitMaskImage: 'linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent)', maskImage: 'linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent)' }}>
          <div style={{ display: 'flex', gap: 46, whiteSpace: 'nowrap', width: 'max-content', animation: 'lib-marquee 60s linear infinite' }}>
            {[...MURMURS, ...MURMURS].map((m, i) => (
              <span key={i} style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 17, color: TEXT, opacity: 0.6 }}>{m}</span>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}

/* ========================= READING ROOM ========================= */
function Shelf({ items, openWork }: { items: LibText[]; openWork: (a: string, w: string, t: string) => void }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(250px,1fr))', gap: 16, marginBottom: 42 }}>
      {items.map(t => (
        <button key={t.id} onClick={() => openWork(t.author, t.work, t.title)} className="lib-card" style={{ position: 'relative', textAlign: 'left',
          background: 'linear-gradient(170deg,rgba(18,27,54,0.6),rgba(10,18,36,0.6))', border: '1px solid rgba(201,168,76,0.18)',
          borderRadius: 14, padding: 0, overflow: 'hidden', cursor: 'pointer', display: 'flex', minHeight: 150 }}>
          <span style={{ width: 7, flexShrink: 0, background: t.spine }} />
          <span style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.18em', textTransform: 'uppercase', color: MUTED, marginBottom: 9 }}>
              {t.textType === 'synthesis' ? 'Synthesis'
                : t.textType === 'scholarship' ? 'Scholarship'
                : t.textType === 'modern_primary' ? 'Modern work'
                : 'Primary source'}
            </span>
            <span style={{ fontFamily: SERIF, fontSize: 22, lineHeight: 1.12, color: IVORY, marginBottom: 5 }}>{t.title}</span>
            <span style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 15, color: GOLD }}>{t.author}</span>
            <span style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.06em', color: MUTED, marginTop: 'auto', paddingTop: 14 }}>
              {t.era ? `${t.era} · ` : ''}{t.passages} passages
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

function ReadingRoom(props: {
  stoicTexts: LibText[]; widerTexts: LibText[]; synthTexts: LibText[]; textsLoading: boolean;
  active: { author: string; work: string; title: string } | null; reader: Reader | null; readerLoading: boolean;
  related: Related[]; openWork: (a: string, w: string, t: string) => void; gotoPage: (n: number) => void;
  closeText: () => void; goSymposium: () => void; isAdmin: boolean; pendingReview: number;
  target: ReaderTarget; clearTarget: () => void;
}) {
  const { stoicTexts: allStoic, widerTexts: allWider, synthTexts: allSynth, textsLoading, active, reader, readerLoading, related, openWork, gotoPage, closeText, goSymposium, isAdmin, pendingReview, target, clearTarget } = props;

  // Shelf search. Held here rather than in the parent so it survives opening and
  // closing a work — the reader branch below returns early, but this component
  // stays mounted, so a reader comes back to the same filtered shelf.
  const [shelfQuery, setShelfQuery] = useState('');
  const shelfQ = foldText(shelfQuery.trim());
  const matches = (t: LibText) =>
    [t.author, t.title, t.work, t.era, t.translator ?? ''].some(f => foldText(f).includes(shelfQ));

  const stoicTexts = shelfQ ? allStoic.filter(matches) : allStoic;
  const widerTexts = shelfQ ? allWider.filter(matches) : allWider;
  const synthTexts = shelfQ ? allSynth.filter(matches) : allSynth;

  const totalCount = allStoic.length + allWider.length + allSynth.length;
  const shownCount = stoicTexts.length + widerTexts.length + synthTexts.length;

  if (active) {
    return (
      <ReaderView
        active={active} reader={reader} readerLoading={readerLoading} related={related}
        openWork={openWork} gotoPage={gotoPage} closeText={closeText} goSymposium={goSymposium}
        target={target} clearTarget={clearTarget}
      />
    );
  }

  return (
    <main style={{ height: '100%', overflowY: 'auto' }}>
      <div className="lib-fade lib-reading-pad" style={{ maxWidth: 1120, margin: '0 auto', padding: '44px 32px 60px' }}>
        <div style={{ marginBottom: 34 }}>
          <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.3em', textTransform: 'uppercase', color: GOLD, marginBottom: 10 }}>The Reading Room</div>
          <h1 style={{ fontFamily: SERIF, fontWeight: 500, fontSize: 'clamp(32px,4vw,46px)', color: IVORY, margin: '0 0 10px' }}>Pull a text from the shelves</h1>
          <p style={{ fontFamily: SERIF, fontSize: 19, fontStyle: 'italic', color: MUTED, margin: 0, maxWidth: 600 }}>Every primary source is here in full — the Stoics first, and the wider tradition beside them.</p>

          {totalCount > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 22, flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: '1 1 320px', maxWidth: 460 }}>
                <input
                  value={shelfQuery}
                  onChange={e => setShelfQuery(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Escape') setShelfQuery(''); }}
                  placeholder="Search author, title, era, translator…"
                  aria-label="Search the shelves"
                  style={{
                    width: '100%', padding: '10px 34px 10px 14px',
                    background: 'rgba(244,234,213,0.05)',
                    border: '1px solid rgba(201,168,76,0.3)', borderRadius: 8,
                    color: IVORY, fontFamily: SERIF, fontSize: 16, outline: 'none',
                  }}
                />
                {shelfQuery && (
                  <button
                    onClick={() => setShelfQuery('')}
                    aria-label="Clear search"
                    style={{
                      position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
                      background: 'none', border: 'none', color: MUTED, cursor: 'pointer',
                      fontFamily: MONO, fontSize: 15, lineHeight: 1, padding: 4,
                    }}
                  >×</button>
                )}
              </div>
              <span style={{ fontFamily: MONO, fontSize: 10.5, letterSpacing: '0.12em', color: MUTED }}>
                {shelfQ
                  ? `${shownCount} of ${totalCount} works`
                  : `${totalCount} works on the shelves`}
              </span>
            </div>
          )}
        </div>

        {textsLoading && <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 18, color: MUTED }}>Opening the doors…</p>}

        {!textsLoading && shelfQ && shownCount === 0 && (
          <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 18, color: MUTED }}>
            Nothing on the shelves matches “{shelfQuery.trim()}”.
          </p>
        )}

        {stoicTexts.length > 0 && (
          <>
            <div style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.24em', textTransform: 'uppercase', color: GOLD, margin: '0 0 16px' }}>The Stoic shelf</div>
            <Shelf items={stoicTexts} openWork={openWork} />
          </>
        )}

        {widerTexts.length > 0 && (
          <>
            <div style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.24em', textTransform: 'uppercase', color: GOLD, margin: '0 0 7px' }}>The wider tradition</div>
            <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 15, color: MUTED, margin: '0 0 16px', maxWidth: 600 }}>The Stoa did not think alone. These voices — from Confucius to Montaigne — are here in full to read and discuss.</p>
            <Shelf items={widerTexts} openWork={openWork} />
          </>
        )}

        {(synthTexts.length > 0 || (isAdmin && pendingReview > 0)) && (
          <>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, margin: '0 0 7px' }}>
              <div style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.24em', textTransform: 'uppercase', color: GOLD }}>The corpus thinking about itself</div>
              {isAdmin && pendingReview > 0 && (
                <a href="/admin/synthesis" style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: GOLD_L, background: 'rgba(201,168,76,0.1)', border: '1px solid rgba(201,168,76,0.35)', borderRadius: 999, padding: '5px 13px', textDecoration: 'none', whiteSpace: 'nowrap' }}>
                  {pendingReview} awaiting your review →
                </a>
              )}
            </div>
            <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 15, color: MUTED, margin: '0 0 16px', maxWidth: 600 }}>Synthesis documents the corpus wrote about its own sources — cross-thinker analyses no single text contains.</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(310px,1fr))', gap: 16 }}>
              {synthTexts.map(t => (
                <button key={t.id} onClick={() => openWork(t.author, t.work, t.title)} className="lib-card" style={{ position: 'relative', textAlign: 'left', background: 'linear-gradient(170deg,rgba(28,24,52,0.5),rgba(12,16,34,0.6))', border: '1px solid rgba(201,168,76,0.2)', borderRadius: 14, padding: '22px 24px', cursor: 'pointer' }}>
                  <span style={{ display: 'inline-block', fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.18em', textTransform: 'uppercase', color: GOLD, border: '1px solid rgba(201,168,76,0.3)', borderRadius: 999, padding: '3px 9px', marginBottom: 13 }}>Synthesis</span>
                  <div style={{ fontFamily: SERIF, fontSize: 21, lineHeight: 1.16, color: IVORY, marginBottom: 9 }}>{t.title}</div>
                  <div style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 15, lineHeight: 1.5, color: TEXT, opacity: 0.78 }}>{t.excerpt}</div>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

/* ========================= SYMPOSIUM ========================= */
function Symposium(props: {
  symMode: 'sit' | 'debate'; setSymMode: (m: 'sit' | 'debate') => void; symMaster: string; setSymMaster: (id: string) => void;
  activeMaster: Master; messages: SitMsg[]; symInput: string; setSymInput: (s: string) => void; symThinking: boolean;
  remaining: number | null; quotaLimit: number | null | undefined; quotaTier: string | null; quotaUpgrade: boolean;
  sendSit: (s: string) => void; openWork: (a: string, w: string, t: string) => void;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  debateInput: string; setDebateInput: (s: string) => void; debateQ: string; debateNote: string; debateLines: DebateLine[];
  debatePair: { a: string; b: string } | null; debateLoading: boolean; debateRunning: boolean;
  runDebate: (q: string, a: string, b: string) => void; resetDebate: () => void;
}) {
  const { symMode, setSymMode, symMaster, setSymMaster, activeMaster, messages, symInput, setSymInput, symThinking,
    remaining, quotaLimit, quotaTier, quotaUpgrade, sendSit, openWork, scrollRef, debateInput, setDebateInput, debateQ, debateNote, debateLines,
    debatePair, debateLoading, debateRunning, runDebate, resetDebate } = props;

  // Which two thinkers take the chairs for a custom question. Picking the same
  // thinker for both chairs swaps them instead of allowing a self-debate.
  const [debA, setDebA] = useState('seneca');
  const [debB, setDebB] = useState('epictetus');
  const pickA = (id: string) => { if (id === debB) setDebB(debA); setDebA(id); };
  const pickB = (id: string) => { if (id === debA) setDebA(debB); setDebB(id); };

  // The masters rail is a fixed column on desktop; on a phone it slides in as a
  // drawer so the conversation gets the full width.
  const [railOpen, setRailOpen] = useState(false);

  return (
    <main style={{ height: '100%', display: 'flex', minHeight: 0 }}>
      {railOpen && <div className="lib-drawer-scrim" onClick={() => setRailOpen(false)} />}
      {/* masters rail */}
      <aside className={`lib-masters-rail${railOpen ? ' open' : ''}`} style={{ width: 236, flexShrink: 0, borderRight: '1px solid rgba(201,168,76,0.16)', background: 'linear-gradient(180deg,rgba(12,20,40,0.7),rgba(8,14,30,0.7))', padding: '22px 14px', overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.26em', textTransform: 'uppercase', color: GOLD, marginBottom: 3 }}>Take a seat with</div>
        <div style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 13, color: MUTED, marginBottom: 16 }}>Pull up a chair across the table</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {MASTERS.map(m => (
            <button key={m.id} onClick={() => { setSymMaster(m.id); setRailOpen(false); }} className="lib-master" style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '9px 10px', borderRadius: 11,
              border: `1px solid ${symMaster === m.id ? GOLD : 'transparent'}`, background: symMaster === m.id ? 'rgba(201,168,76,0.1)' : 'transparent', cursor: 'pointer', textAlign: 'left', width: '100%' }}>
              <span style={{ width: 34, height: 34, borderRadius: '50%', flexShrink: 0, background: m.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: SERIF, fontWeight: 600, fontSize: 16, color: m.textColor }}>{m.initial}</span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontFamily: SERIF, fontSize: 16, color: IVORY, lineHeight: 1.15 }}>{m.name}</span>
                <span style={{ display: 'block', fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.06em', color: MUTED, marginTop: 2 }}>{m.voice}</span>
              </span>
            </button>
          ))}
        </div>
        <div style={{ height: 1, background: 'rgba(201,168,76,0.16)', margin: '18px 0' }} />
        <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.18em', textTransform: 'uppercase', color: MUTED, lineHeight: 1.7, textAlign: 'center' }}>
          {quotaLimit === null
            ? 'Unlimited dialogues'
            : remaining === null
              ? '5 dialogues a day free · 50 with Arete Premium'
              : `${remaining} of ${quotaLimit ?? 5} dialogues remaining today`}
          {(quotaUpgrade || (remaining !== null && quotaTier === 'free')) && (
            <a
              href="/dashboard/profile#upgrade"
              // In the Arete app the app's own paywall takes over (lib/inApp).
              onClick={e => { if (openAppSubscription()) e.preventDefault(); }}
              style={{ display: 'block', marginTop: 6, color: GOLD, textDecoration: 'none', letterSpacing: '0.14em' }}
            >
              Premium: 50 a day →
            </a>
          )}
        </div>
      </aside>

      {/* conversation column */}
      <section style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0 }}>
        <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '14px 28px', borderBottom: '1px solid rgba(201,168,76,0.14)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
            <button onClick={() => setRailOpen(true)} className="lib-rail-toggle lib-mobile-only" aria-label="Choose a master" style={{ cursor: 'pointer', flexShrink: 0, alignItems: 'center', justifyContent: 'center', width: 34, height: 34, borderRadius: 10, border: '1px solid rgba(201,168,76,0.3)', background: 'rgba(201,168,76,0.06)', color: GOLD }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></svg>
            </button>
            <span style={{ width: 30, height: 30, borderRadius: '50%', flexShrink: 0, background: activeMaster.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: SERIF, fontWeight: 600, fontSize: 15, color: activeMaster.textColor }}>{activeMaster.initial}</span>
            <span style={{ fontFamily: SERIF, fontSize: 19, color: IVORY }}>{activeMaster.name}</span>
          </div>
          <div style={{ display: 'flex', gap: 4, background: 'rgba(8,14,30,0.6)', border: '1px solid rgba(201,168,76,0.18)', borderRadius: 999, padding: 3 }}>
            <button onClick={() => setSymMode('sit')} style={{ background: symMode === 'sit' ? GOLD : 'transparent', border: 'none', borderRadius: 999, padding: '7px 16px', cursor: 'pointer', fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: symMode === 'sit' ? '#0a1020' : MUTED }}>Sit &amp; converse</button>
            <button onClick={() => setSymMode('debate')} style={{ background: symMode === 'debate' ? GOLD : 'transparent', border: 'none', borderRadius: 999, padding: '7px 16px', cursor: 'pointer', fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: symMode === 'debate' ? '#0a1020' : MUTED }}>Stage a debate</button>
          </div>
        </div>

        {symMode === 'sit' && (
          <>
            <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', minHeight: 0 }}>
              <div style={{ maxWidth: 680, margin: '0 auto', padding: '26px 24px', display: 'flex', flexDirection: 'column', gap: 18 }}>
                {messages.length === 0 && (
                  <div style={{ textAlign: 'center', padding: '36px 10px 6px' }}>
                    <span style={{ display: 'inline-flex', width: 70, height: 70, borderRadius: '50%', background: activeMaster.accent, alignItems: 'center', justifyContent: 'center', fontFamily: SERIF, fontWeight: 600, fontSize: 32, color: activeMaster.textColor, marginBottom: 18 }}>{activeMaster.initial}</span>
                    <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 22, lineHeight: 1.5, color: IVORY, margin: '0 auto 26px', maxWidth: 480 }}>{activeMaster.greeting}</p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 9, maxWidth: 480, margin: '0 auto' }}>
                      {SUGGESTED.map(q => (
                        <button key={q} onClick={() => sendSit(q)} className="lib-suggest" style={{ background: 'rgba(201,168,76,0.05)', border: '1px solid rgba(201,168,76,0.24)', borderRadius: 12, padding: '12px 16px', fontFamily: SERIF, fontStyle: 'italic', fontSize: 16, color: TEXT, cursor: 'pointer', textAlign: 'left' }}>{q}</button>
                      ))}
                    </div>
                  </div>
                )}
                {messages.map((m, i) => m.role === 'user' ? (
                  <div key={i} style={{ alignSelf: 'flex-end', maxWidth: '80%', background: 'rgba(201,168,76,0.1)', border: '1px solid rgba(201,168,76,0.22)', borderRadius: '18px 18px 4px 18px', padding: '11px 16px', fontFamily: SANS, fontSize: 15, lineHeight: 1.55, color: IVORY }}>{m.text}</div>
                ) : (
                  <div key={i} style={{ alignSelf: 'flex-start', maxWidth: '92%' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 5 }}>
                      <span style={{ width: 20, height: 20, borderRadius: '50%', background: masterById(m.masterId).accent, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: SERIF, fontWeight: 600, fontSize: 10, color: masterById(m.masterId).textColor }}>{masterById(m.masterId).initial}</span>
                      <span style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: GOLD }}>{masterById(m.masterId).name}</span>
                    </div>
                    <div style={{ background: 'linear-gradient(160deg,rgba(16,24,48,0.78),rgba(10,16,32,0.78))', border: '1px solid rgba(201,168,76,0.2)', borderRadius: '4px 18px 18px 18px', padding: '14px 18px', fontFamily: SERIF, fontSize: 18.5, lineHeight: 1.6, color: IVORY, whiteSpace: 'pre-wrap' }}>{m.text}</div>
                    {m.rec && (m.rec.url ? (
                      <a href={m.rec.url} target="_blank" rel="noopener noreferrer" className="lib-readnext" style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 8, background: 'rgba(201,168,76,0.05)', border: '1px solid rgba(201,168,76,0.22)', borderRadius: 11, padding: '10px 14px', cursor: 'pointer', textAlign: 'left', textDecoration: 'none' }}>
                        <span style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.16em', textTransform: 'uppercase', color: GOLD, whiteSpace: 'nowrap' }}>Source paper ↗</span>
                        <span style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 15, color: TEXT }}>{m.rec.author} · {m.rec.title}</span>
                      </a>
                    ) : (
                      <button onClick={() => openWork(m.rec!.author, m.rec!.work, m.rec!.title)} className="lib-readnext" style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 8, background: 'rgba(201,168,76,0.05)', border: '1px solid rgba(201,168,76,0.22)', borderRadius: 11, padding: '10px 14px', cursor: 'pointer', textAlign: 'left' }}>
                        <span style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.16em', textTransform: 'uppercase', color: GOLD, whiteSpace: 'nowrap' }}>Read next →</span>
                        <span style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 15, color: TEXT }}>{m.rec.author} · {m.rec.title}</span>
                      </button>
                    ))}
                  </div>
                ))}
                {symThinking && (
                  <div style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 5, background: 'linear-gradient(160deg,rgba(16,24,48,0.78),rgba(10,16,32,0.78))', border: '1px solid rgba(201,168,76,0.2)', borderRadius: '4px 18px 18px 18px', padding: '13px 18px' }}>
                    {[0, 0.2, 0.4].map((d, i) => <span key={i} style={{ width: 6, height: 6, borderRadius: '50%', background: GOLD, animation: `lib-dots 1.4s ease-in-out infinite ${d}s` }} />)}
                  </div>
                )}
              </div>
            </div>
            <div style={{ flexShrink: 0, padding: '12px 24px 16px', borderTop: '1px solid rgba(201,168,76,0.16)', background: 'rgba(8,14,30,0.7)' }}>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, maxWidth: 680, margin: '0 auto', background: 'rgba(16,24,48,0.8)', border: '1px solid rgba(201,168,76,0.25)', borderRadius: 16, padding: '8px 8px 8px 16px' }}>
                <input value={symInput} onChange={e => setSymInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendSit(symInput); } }}
                  placeholder={`Speak with ${activeMaster.name}…`} style={{ flex: 1, minWidth: 0, background: 'none', border: 'none', outline: 'none', fontFamily: SANS, fontSize: 15, color: IVORY, padding: '6px 0' }} />
                <button onClick={() => sendSit(symInput)} className="lib-sendbtn" style={{ width: 34, height: 34, borderRadius: 10, border: 'none', background: GOLD, color: '#0a1020', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>
                </button>
              </div>
              <div style={{ maxWidth: 680, margin: '7px auto 0', fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.1em', color: MUTED, textAlign: 'center' }}>Grounded in the corpus · every reply cites its sources · the named master colors the voice</div>
            </div>
          </>
        )}

        {symMode === 'debate' && (
          <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', minHeight: 0 }}>
            <div style={{ maxWidth: 720, margin: '0 auto', padding: '26px 24px' }}>
              {!debateRunning && (
                <div style={{ textAlign: 'center', padding: '22px 6px' }}>
                  <div style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.24em', textTransform: 'uppercase', color: GOLD, marginBottom: 12 }}>Pose a question — watch the corpus argue with itself</div>
                  <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 21, lineHeight: 1.5, color: IVORY, margin: '0 auto 28px', maxWidth: 500 }}>Two minds from the tradition take opposite chairs and contend in real time. The corpus never resolves the tension — it shows you where the fault line runs.</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 11, maxWidth: 540, margin: '0 auto' }}>
                    {DEBATE_QS.map(q => (
                      <button key={q.text} onClick={() => runDebate(q.text, q.a, q.b)} className="lib-debate-q" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, background: 'rgba(201,168,76,0.05)', border: '1px solid rgba(201,168,76,0.24)', borderRadius: 13, padding: '15px 18px', cursor: 'pointer', textAlign: 'left' }}>
                        <span style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 18, color: IVORY }}>{q.text}</span>
                        <span style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.1em', textTransform: 'uppercase', color: GOLD, whiteSpace: 'nowrap' }}>{q.pair}</span>
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, maxWidth: 540, margin: '22px auto 0', flexWrap: 'wrap' }}>
                    <span style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.18em', textTransform: 'uppercase', color: MUTED }}>The chairs:</span>
                    <select value={debA} onChange={e => pickA(e.target.value)} style={{ background: 'rgba(16,24,48,0.9)', border: '1px solid rgba(201,168,76,0.3)', borderRadius: 9, padding: '7px 10px', fontFamily: SANS, fontSize: 13, color: IVORY, cursor: 'pointer' }}>
                      {DEBATERS.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                    <span style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.14em', textTransform: 'uppercase', color: GOLD }}>vs</span>
                    <select value={debB} onChange={e => pickB(e.target.value)} style={{ background: 'rgba(16,24,48,0.9)', border: '1px solid rgba(201,168,76,0.3)', borderRadius: 9, padding: '7px 10px', fontFamily: SANS, fontSize: 13, color: IVORY, cursor: 'pointer' }}>
                      {DEBATERS.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, maxWidth: 540, margin: '12px auto 0', background: 'rgba(16,24,48,0.8)', border: '1px solid rgba(201,168,76,0.25)', borderRadius: 14, padding: '8px 8px 8px 16px' }}>
                    <input value={debateInput} onChange={e => setDebateInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && debateInput.trim()) { e.preventDefault(); runDebate(debateInput.trim(), debA, debB); } }}
                      placeholder="…or pose your own question to the house" style={{ flex: 1, minWidth: 0, background: 'none', border: 'none', outline: 'none', fontFamily: SANS, fontSize: 14, color: IVORY, padding: '6px 0' }} />
                    <button onClick={() => { if (debateInput.trim()) runDebate(debateInput.trim(), debA, debB); }} style={{ border: 'none', background: GOLD, color: '#0a1020', borderRadius: 9, padding: '8px 14px', cursor: 'pointer', fontFamily: MONO, fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase' }}>Convene</button>
                  </div>
                </div>
              )}

              {debateRunning && (
                <>
                  <div style={{ marginBottom: 18 }}>
                    <button onClick={resetDebate} className="lib-back" style={{ cursor: 'pointer', fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: MUTED, marginBottom: 14 }}>← New question</button>
                    <div style={{ textAlign: 'center', padding: '6px 0 18px', borderBottom: '1px solid rgba(201,168,76,0.14)' }}>
                      <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.22em', textTransform: 'uppercase', color: MUTED, marginBottom: 8 }}>The question before the house</div>
                      <div style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 24, color: IVORY }}>{debateQ}</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                    {debateLines.map((ln, i) => {
                      const left = debatePair ? ln.who === 'a' : true;
                      return (
                        <div key={i} style={{ alignSelf: left ? 'flex-start' : 'flex-end', maxWidth: '80%', animation: 'lib-fade-in 0.5s ease both' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 5, flexDirection: left ? 'row' : 'row-reverse' }}>
                            <span style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: GOLD }}>{ln.speaker}</span>
                          </div>
                          <div style={{ background: left ? 'linear-gradient(160deg,rgba(16,24,48,0.8),rgba(10,16,32,0.8))' : 'linear-gradient(160deg,rgba(28,22,46,0.8),rgba(14,12,30,0.8))', border: '1px solid rgba(201,168,76,0.2)', borderRadius: left ? '4px 18px 18px 18px' : '18px 4px 18px 18px', padding: '15px 19px', fontFamily: SERIF, fontSize: 18.5, lineHeight: 1.6, color: IVORY }}>{ln.text}</div>
                        </div>
                      );
                    })}
                    {(debateLoading || (debateRunning && !debateNote && debateLines.length > 0 && debateLines.length < 6)) && (
                      <div style={{ alignSelf: 'center', display: 'flex', alignItems: 'center', gap: 5, padding: '8px 0' }}>
                        {[0, 0.2, 0.4].map((d, i) => <span key={i} style={{ width: 6, height: 6, borderRadius: '50%', background: GOLD, animation: `lib-dots 1.4s ease-in-out infinite ${d}s` }} />)}
                      </div>
                    )}
                  </div>
                  {debateNote && (
                    <div style={{ marginTop: 26, background: 'linear-gradient(160deg,rgba(28,24,52,0.5),rgba(12,16,34,0.6))', border: '1px solid rgba(201,168,76,0.24)', borderRadius: 14, padding: '20px 22px' }}>
                      <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.2em', textTransform: 'uppercase', color: GOLD, marginBottom: 9 }}>The corpus does not resolve this</div>
                      <p style={{ fontFamily: SERIF, fontSize: 17, lineHeight: 1.55, color: TEXT, opacity: 0.88, margin: 0 }}>{debateNote}</p>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

/* ========================= OBSERVATORY ========================= */
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// Node size is proportional to corpus depth (passage count behind the
// concept), clamped hard: a star is a point of light, not a bokeh blob.
// Cores run 2.5–6.5px at default zoom (largest stays under 8px on a phone)
// with a tight halo no wider than ~3x the core radius. sqrt keeps the
// mid-range legible. The button's padding keeps small stars tappable.
function sizeFor(passages: number, minP: number, maxP: number) {
  const t = maxP > minP ? (passages - minP) / (maxP - minP) : 0.5;
  const u = Math.sqrt(Math.max(0, Math.min(1, t)));
  const dot = 2.5 + u * 4;
  return { dot, glow: dot * 1.4, spread: 0.5 + u * 0.5, label: 10 + u * 1.5 };
}

// Number of persistent star labels: only the deepest concepts speak
// unprompted; everything else is unlabeled until tapped.
const LABEL_BUDGET_MOBILE = 5;
const LABEL_BUDGET_DESKTOP = 10;

// ---- tradition color ----
// Muted families on the deep navy: differences are felt, not loud. Stoics keep
// the house gold; each other tradition sits a quiet step away from it.
type Tradition = 'stoic' | 'platonic' | 'eastern' | 'modern' | 'other';
const TRADITION_STYLE: Record<Tradition, { base: string; glow: string; label: string }> = {
  stoic:    { base: '#e3c77a', glow: 'rgba(201,168,76,',  label: '#c9a84c' },
  platonic: { base: '#aabde0', glow: 'rgba(122,148,201,', label: '#93a8cf' },
  eastern:  { base: '#9ecfb4', glow: 'rgba(106,170,138,', label: '#88b8a0' },
  modern:   { base: '#c9cfda', glow: 'rgba(150,162,186,', label: '#a9b3c4' },
  other:    { base: '#d8c6a6', glow: 'rgba(178,156,118,', label: '#bfa984' },
};
const TRADITION_OF: Record<string, Tradition> = {
  'marcus aurelius': 'stoic', 'epictetus': 'stoic', 'seneca': 'stoic',
  'zeno of citium': 'stoic', 'cleanthes': 'stoic', 'chrysippus': 'stoic',
  'musonius rufus': 'stoic', 'gaius musonius rufus': 'stoic',
  'antipater of tarsus': 'stoic', 'cicero': 'stoic', 'diogenes laërtius': 'stoic',
  'plato': 'platonic', 'socrates': 'platonic', 'aristotle': 'platonic',
  'xenophon': 'platonic', 'plutarch': 'platonic',
  'confucius': 'eastern', 'laozi': 'eastern', 'sun tzu': 'eastern',
  'arnold': 'modern', 'stock': 'modern', 'st. george william joseph stock': 'modern',
  'eduard zeller': 'modern', 'john sellar': 'modern', 'john sellars': 'modern',
  'pierre hadot': 'modern', 'hadot': 'modern', 'john c. joy': 'modern',
  'henry steel olcott': 'modern', 'arete synthesis': 'modern',
};
function traditionFor(voices: string[]): Tradition {
  const tally: Partial<Record<Tradition, number>> = {};
  for (const v of voices || []) {
    const t = TRADITION_OF[(v || '').toLowerCase()] || 'other';
    tally[t] = (tally[t] || 0) + 1;
  }
  let best: Tradition = 'other', bestN = 0;
  (Object.keys(tally) as Tradition[]).forEach(t => {
    const n = tally[t] || 0;
    // ties break toward the house tradition, then alphabetical stability
    if (n > bestN || (n === bestN && t === 'stoic')) { best = t; bestN = n; }
  });
  return bestN === 0 ? 'other' : best;
}

// ---- circadian rhythm ----
// The sky keeps the corpus's real UTC choreography. The server sends the
// schedule inside agentPulse; this local copy is the fallback so the rhythm
// holds even if the state fetch fails.
type AgentWindow = { agent: string; dow?: number; daily?: boolean; hour: number; minute: number; caption: string };
const DEFAULT_SCHEDULE: AgentWindow[] = [
  { agent: 'dreaming',     dow: 0, hour: 23, minute: 30, caption: 'the corpus is dreaming' },
  { agent: 'ingestion',    dow: 1, hour: 3,  minute: 0,  caption: 'the corpus is reading new texts' },
  { agent: 'world',        dow: 1, hour: 3,  minute: 30, caption: 'the corpus is looking at the world' },
  { agent: 'journal',      dow: 1, hour: 4,  minute: 0,  caption: 'the corpus is reading its users' },
  { agent: 'longitudinal', dow: 1, hour: 4,  minute: 30, caption: 'the corpus is remembering its people' },
  { agent: 'gap',          dow: 1, hour: 5,  minute: 0,  caption: 'the corpus is finding what it lacks' },
  { agent: 'tension',      dow: 1, hour: 5,  minute: 30, caption: 'the corpus is holding contradictions open' },
  { agent: 'synthesis',    dow: 1, hour: 6,  minute: 0,  caption: 'the corpus is writing across its sources' },
  { agent: 'inquiry',      dow: 1, hour: 6,  minute: 30, caption: 'the corpus is asking what it cannot answer' },
  { agent: 'dispatch',     daily: true, hour: 10, minute: 0, caption: 'the corpus is composing the dispatch' },
];

type SkyState = {
  mode: 'dreaming' | 'waking' | 'awake';
  dim: number;        // canvas opacity, 1 = full
  breathScale: number; // multiplier on breathing frequency (dreaming slows it)
  wakeStep: number;    // 0..7 — which agent-window boundary we are past while waking
  caption: string | null; // "the corpus is thinking" line, when a window is active
};

// Derived purely from the clock against the choreography — never invented.
// Dreaming: Sun 23:30 → Mon 03:00 UTC. Waking: Mon 03:00 → 06:30 UTC,
// brightening stepwise at each half-hour agent boundary. Awake otherwise.
function skyStateFor(now: Date, schedule?: AgentWindow[] | null): SkyState {
  const sched = schedule && schedule.length > 0 ? schedule : DEFAULT_SCHEDULE;
  const wm = now.getUTCDay() * 1440 + now.getUTCHours() * 60 + now.getUTCMinutes(); // minutes into UTC week, Sun 00:00 = 0
  const DREAM_START = 1410;  // Sun 23:30
  const WAKE_START = 1620;   // Mon 03:00
  const WAKE_END = 1830;     // Mon 06:30 (inquiry window opens; fully awake after)

  // Which agent window (start .. start+30min) is active right now?
  let caption: string | null = null;
  for (const w of sched) {
    const startInDay = w.hour * 60 + w.minute;
    const starts = w.daily
      ? [0, 1, 2, 3, 4, 5, 6].map(d => d * 1440 + startInDay)
      : [(w.dow ?? 0) * 1440 + startInDay];
    for (const s of starts) {
      const delta = (wm - s + 10080) % 10080; // week wraps
      if (delta >= 0 && delta < 30) { caption = w.caption; break; }
    }
    if (caption) break;
  }

  if (wm >= DREAM_START && wm < WAKE_START) {
    return { mode: 'dreaming', dim: 0.8, breathScale: 0.55, wakeStep: 0, caption: caption ?? 'the corpus is dreaming' };
  }
  if (wm >= WAKE_START && wm < WAKE_END) {
    const step = Math.min(7, Math.floor((wm - WAKE_START) / 30) + 1); // 1..7
    return { mode: 'waking', dim: 0.8 + 0.2 * (step / 7), breathScale: 0.7 + 0.3 * (step / 7), wakeStep: step, caption };
  }
  return { mode: 'awake', dim: 1, breathScale: 1, wakeStep: 0, caption };
}

type Node3D = { c: ObsConcept; x: number; y: number; z: number };

// ---- chronology depth axis ----
// When the author_chronology table exists (Epistemic Boundaries build), each
// concept gets an era depth 0..1 — ancient voices sit deeper in the field and
// fainter, modern scholarship nearer and brighter, so zooming in is time
// travel. When the table is absent this returns null and the layout is
// byte-for-byte the flat one: zero visual difference, no placeholder.
function chronoAuthor(row: Record<string, unknown>): string | null {
  for (const k of ['author', 'author_name', 'name']) {
    const v = row[k];
    if (typeof v === 'string' && v.trim()) return v;
  }
  return null;
}
function chronoYear(row: Record<string, unknown>): number | null {
  for (const k of ['epistemic_cutoff_year', 'cutoff_year', 'death_year', 'floruit_year', 'era_year', 'year']) {
    const v = row[k];
    if (typeof v === 'number' && isFinite(v)) return v;
  }
  return null;
}
function eraDepthMap(concepts: ObsConcept[], chronology: Record<string, unknown>[] | null | undefined): Map<string, number> | null {
  if (!chronology || chronology.length === 0) return null;
  const yearByAuthor = new Map<string, number>();
  for (const row of chronology) {
    const a = chronoAuthor(row); const y = chronoYear(row);
    if (a && y != null) yearByAuthor.set(a.toLowerCase(), y);
  }
  if (yearByAuthor.size === 0) return null;
  const meanYears = new Map<string, number>();
  for (const c of concepts) {
    const ys = c.voices.map(v => yearByAuthor.get(v.toLowerCase())).filter((y): y is number => y != null);
    if (ys.length > 0) meanYears.set(c.id, ys.reduce((s, y) => s + y, 0) / ys.length);
  }
  const vals = [...meanYears.values()];
  if (vals.length < 2) return null;
  const min = Math.min(...vals), max = Math.max(...vals);
  if (max - min < 1) return null;
  const out = new Map<string, number>();
  for (const [id, y] of meanYears) out.set(id, (y - min) / (max - min));
  return out;
}

// Distribute concepts over a sphere (Fibonacci spiral). Weightier concepts are
// pulled toward the core so the cloud reads like a brain you can turn, not a
// hollow shell. Deterministic, so the constellation is stable between visits.
// With an era map, radius also carries time: modern voices ride the outer
// shell, the ancients sit deep — zooming in descends toward antiquity.
function sphere3D(concepts: ObsConcept[], eraDepth?: Map<string, number> | null): Node3D[] {
  const N = concepts.length;
  const GA = Math.PI * (3 - Math.sqrt(5));
  return concepts.map((c, i) => {
    const t = N > 1 ? i / (N - 1) : 0.5;
    const y = 1 - t * 2;
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const th = GA * i;
    const eraF = eraDepth ? (0.55 + 0.45 * (eraDepth.get(c.id) ?? 0.6)) : 1;
    const rad = (c.magnitude >= 3 ? 0.55 : c.magnitude === 2 ? 0.82 : 1.0) * (0.92 + ((i * 37) % 13) / 100) * eraF;
    return { c, x: Math.cos(th) * ring * rad, y: y * rad, z: Math.sin(th) * ring * rad };
  });
}

// A rotatable / zoomable 3D star-field. The layout is projected imperatively in
// a requestAnimationFrame loop (mutating element transforms directly) so it
// stays at 60fps without re-rendering React on every frame.
function Sky3D({ concepts, edges, freshEdges, learnedEdges, activeId, onPick, breathScale = 1, tensionPairs, birthIds, eraDepth }: {
  concepts: ObsConcept[]; edges: [string, string][]; freshEdges?: [string, string][]; activeId: string | null; onPick: (id: string) => void;
  learnedEdges?: [string, string, number][]; // Hebbian connections learned from teaching outcomes — weight → thickness
  breathScale?: number; // circadian multiplier — dreaming slows every breath
  tensionPairs?: [string, string][]; // approved unresolved tensions — taut amber edges between their poles
  birthIds?: Set<string>; // concepts whose author was first ingested <48h ago — nebula condenses on load
  eraDepth?: Map<string, number> | null; // 0 ancient .. 1 modern — chronology depth axis (null = flat layout)
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const nodeRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const dotRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const labelRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const lineRefs = useRef<(SVGLineElement | null)[]>([]);
  const pulseRefs = useRef<(SVGCircleElement | null)[]>([]);
  // Per-node timestamp of the last live retrieval flare (performance.now()); 0 = none.
  const flareStart = useRef<number[]>([]);

  const nodes = useMemo(() => sphere3D(concepts, eraDepth), [concepts, eraDepth]);
  // Corpus-depth range for node sizing (min/max clamped inside sizeFor).
  const pRange = useMemo(() => {
    let min = Infinity, max = -Infinity;
    concepts.forEach(c => { min = Math.min(min, c.passages || 0); max = Math.max(max, c.passages || 0); });
    return isFinite(min) ? { min, max } : { min: 0, max: 1 };
  }, [concepts]);
  const idx = useMemo(() => { const m = new Map<string, number>(); concepts.forEach((c, i) => m.set(c.id, i)); return m; }, [concepts]);
  // Lower-cased concept name -> node index, for matching live pulse hits.
  const nameToIndex = useMemo(() => { const m = new Map<string, number>(); concepts.forEach((c, i) => m.set(c.name.toLowerCase(), i)); return m; }, [concepts]);
  const edgePairs = useMemo(() =>
    edges.map(([a, b]) => [idx.get(a), idx.get(b)] as const).filter(p => p[0] != null && p[1] != null) as [number, number][],
    [edges, idx]);
  // Approved tension poles resolved to node indices — drawn as taut amber
  // edges with a slow strain oscillation. Disappear with the tension.
  const tensionIdx = useMemo(() =>
    (tensionPairs ?? []).map(([a, b]) => [idx.get(a), idx.get(b)] as const)
      .filter(p => p[0] != null && p[1] != null) as [number, number][],
    [tensionPairs, idx]);
  const tensionRefs = useRef<(SVGLineElement | null)[]>([]);
  // Learned (Hebbian) edges — connections the Consolidation Agent has
  // strengthened from real teaching outcomes. Weight drives thickness.
  const learnedIdx = useMemo(() =>
    (learnedEdges ?? []).map(([a, b, w]) => [idx.get(a), idx.get(b), w] as const)
      .filter(p => p[0] != null && p[1] != null) as [number, number, number][],
    [learnedEdges, idx]);
  const learnedRefs = useRef<(SVGLineElement | null)[]>([]);
  // Which edge indices touch a freshly-ingested concept (fire brighter).
  const freshSet = useMemo(() => {
    const fe = freshEdges ?? [];
    const key = (a: string, b: string) => a < b ? `${a}|${b}` : `${b}|${a}`;
    const set = new Set(fe.map(([a, b]) => key(a, b)));
    const out = new Set<number>();
    edges.forEach(([a, b], i) => { if (set.has(key(a, b))) out.add(i); });
    return out;
  }, [edges, freshEdges]);

  // Label discipline (Part 2): only the top nodes by corpus depth carry a
  // persistent label — 5 on phones, 10 on desktop. Everything else stays
  // unlabeled until tapped, when its label shows as a tooltip chip.
  const [mobileVp] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches);
  const labelOrder = useMemo(() => {
    const budget = mobileVp ? LABEL_BUDGET_MOBILE : LABEL_BUDGET_DESKTOP;
    return concepts
      .map((c, i) => [i, c.passages || 0] as const)
      .sort((a, b) => b[1] - a[1])
      .slice(0, budget)
      .map(([i]) => i);
  }, [concepts, mobileVp]);
  // Measured label widths for collision boxes (offsetWidth ignores transforms).
  const labelW = useRef<number[]>([]);
  useEffect(() => {
    labelW.current = labelRefs.current.map(el => (el ? el.offsetWidth : 0));
  }, [concepts]);

  const rot = useRef({ x: -0.12, y: 0.5 });
  const vel = useRef({ x: 0, y: 0 });
  const zoom = useRef(1);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const dragDist = useRef(0);
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);
  const lastInteract = useRef(0);
  const activeRef = useRef(-1);
  const isMobile = useRef(false);

  useEffect(() => { activeRef.current = activeId ? (idx.get(activeId) ?? -1) : -1; }, [activeId, idx]);

  useEffect(() => {
    const wrap = wrapRef.current; if (!wrap) return;
    isMobile.current = window.matchMedia('(max-width: 760px)').matches;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const proj = nodes.map(() => ({ sx: 0, sy: 0, z: 0, p: 1 }));
    if (flareStart.current.length !== nodes.length) flareStart.current = nodes.map(() => 0);
    // Per-node breathing. RATE is caused by real data: the concept's 7-day
    // retrieval count (log-scaled against the hottest concept). Zero
    // retrievals = slowest baseline breath — never static. Brightness still
    // follows the server's activity signal; a deterministic phase keeps the
    // field out of sync.
    const sz = nodes.map(n => sizeFor(n.c.passages || 0, pRange.min, pRange.max));
    const colors = nodes.map(n => TRADITION_STYLE[n.c.tradition ?? 'stoic'] || TRADITION_STYLE.stoic);
    const maxWeek = Math.max(1, ...nodes.map(n => n.c.weekRetrievals ?? 0));
    const breath = nodes.map((n, i) => {
      const act = Math.max(0, Math.min(1, n.c.activity ?? (n.c.magnitude >= 3 ? 0.35 : n.c.magnitude === 2 ? 0.25 : 0.18)));
      const heat = Math.log(1 + (n.c.weekRetrievals ?? 0)) / Math.log(1 + maxWeek); // 0 when unretrieved
      return {
        freq: (0.0013 + heat * 0.0019) * breathScale, // rad/ms — quiet ~4.8s period, hot ~2s; slower while dreaming
        amp: 0.12 + heat * 0.15,             // size pulse, 12%–27%
        phase: (i * 39 % 628) / 100,         // 0..2π-ish, deterministic
        // Low-activity stars sit fainter; with a chronology, ancient voices
        // sit fainter still (deeper in time). No chronology = no difference.
        dim: (0.62 + act * 0.38) * (eraDepth ? 0.72 + 0.28 * (eraDepth.get(n.c.id) ?? 0.6) : 1),
      };
    });
    const FLARE_MS = 2200;
    let raf = 0;

    // One projection pass. Pulled out of the rAF loop so it can also run once
    // synchronously on mount — nodes are then placed correctly even before the
    // first animation frame, or in a backgrounded tab where rAF is paused.
    const project = () => {
      const now = performance.now();
      const w = wrap.clientWidth, h = wrap.clientHeight;
      const cx = w / 2, cy = h / 2;
      const R = Math.min(w, h) * 0.36 * zoom.current;
      const cam = 2.6;
      const cyA = Math.cos(rot.current.y), syA = Math.sin(rot.current.y);
      const cxA = Math.cos(rot.current.x), sxA = Math.sin(rot.current.x);
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const x1 = n.x * cyA + n.z * syA;
        const z1 = -n.x * syA + n.z * cyA;
        const y1 = n.y * cxA - z1 * sxA;
        const z2 = n.y * sxA + z1 * cxA;
        const p = cam / (cam - z2);
        const sx = cx + x1 * R * p;
        const sy = cy - y1 * R * p;
        proj[i].sx = sx; proj[i].sy = sy; proj[i].z = z2; proj[i].p = p;
        const depth = (z2 + 1) / 2;
        const el = nodeRefs.current[i];
        if (el) { el.style.transform = `translate(-50%,-50%) translate(${sx}px,${sy}px)`; el.style.zIndex = String(Math.round(p * 1000)); el.style.opacity = String(0.5 + depth * 0.5); }
        const dot = dotRefs.current[i];
        if (dot) {
          const bp = breath[i], s = sz[i];
          const isActiveNode = activeRef.current === i;
          // Live retrieval flare: a gold swell that eases out over ~2.2s.
          const fStart = flareStart.current[i];
          const fl = fStart ? Math.max(0, 1 - (now - fStart) / FLARE_MS) : 0;
          const flare = fl * fl; // ease-out
          let scale = p, dim = bp.dim;
          if (!reduceMotion) {
            scale = p * (1 + bp.amp * Math.sin(now * bp.freq + bp.phase) + flare * 0.6);
            dim = Math.min(1, bp.dim + flare * 0.8);
          } else if (flare) {
            scale = p * (1 + flare * 0.5);
            dim = Math.min(1, bp.dim + flare * 0.8);
          }
          dot.style.transform = `scale(${scale.toFixed(3)})`;
          dot.style.opacity = dim.toFixed(3);
          // Drive colour/halo every frame so the base (matching the JSX) is
          // deterministic. The resting tint is the node's tradition; a live
          // retrieval flare overrides it toward gold-ivory with a wider halo.
          const col = colors[i];
          if (flare > 0.01) {
            const g = (isActiveNode ? s.glow + 4 : s.glow) + flare * 10;
            dot.style.background = flare > 0.5 ? IVORY : GOLD_L;
            dot.style.boxShadow = `0 0 ${g.toFixed(0)}px ${(s.spread + flare * 2).toFixed(1)}px rgba(227,199,122,${(0.45 + flare * 0.4).toFixed(2)})`;
          } else {
            dot.style.background = isActiveNode ? IVORY : col.base;
            dot.style.boxShadow = `0 0 ${isActiveNode ? s.glow + 4 : s.glow}px ${s.spread}px ${col.glow}0.5)`;
          }
        }
      }

      // ---- label pass (Part 2) ----
      // Persistent labels only for the label budget (deepest concepts), the
      // active node's tooltip always first. Before painting, each label's
      // bounding box is checked against those already painted — on overlap it
      // is skipped, never stacked or shrunk. Boxes are anchored inward so no
      // label ever clips the canvas edge.
      {
        const EDGE = 6;
        const LABEL_H = 18;
        const placed: { x: number; y: number; w: number; h: number }[] = [];
        const order = activeRef.current >= 0 && !labelOrder.includes(activeRef.current)
          ? [activeRef.current, ...labelOrder]
          : [...labelOrder].sort((a, b) => (a === activeRef.current ? -1 : b === activeRef.current ? 1 : 0));
        for (let i = 0; i < nodes.length; i++) {
          const lab = labelRefs.current[i];
          if (lab && !order.includes(i)) lab.style.opacity = '0';
        }
        for (const i of order) {
          const lab = labelRefs.current[i]; if (!lab) continue;
          const isActiveNode = activeRef.current === i;
          const z2 = proj[i].z;
          if (!isActiveNode && z2 <= 0.08) { lab.style.opacity = '0'; continue; }
          const wLab = labelW.current[i] || lab.offsetWidth || 60;
          const natural = proj[i].sx - wLab / 2;              // centered under the star
          const yLab = proj[i].sy + sz[i].dot / 2 + 4;
          const xLab = Math.max(EDGE, Math.min(w - EDGE - wLab, natural)); // anchor inward
          if (yLab + LABEL_H > h - EDGE) { lab.style.opacity = '0'; continue; }
          const box = { x: xLab, y: yLab, w: wLab, h: LABEL_H };
          const collides = placed.some(b =>
            !(box.x + box.w < b.x || b.x + b.w < box.x || box.y + box.h < b.y || b.y + b.h < box.y));
          if (collides && !isActiveNode) { lab.style.opacity = '0'; continue; }
          placed.push(box);
          lab.style.transform = `translateX(${(xLab - natural).toFixed(1)}px)`;
          const depth = (z2 + 1) / 2;
          lab.style.opacity = isActiveNode ? '1' : String(0.45 + depth * 0.55);
        }
      }

      const aIdx = activeRef.current;
      for (let e = 0; e < edgePairs.length; e++) {
        const ln = lineRefs.current[e]; if (!ln) continue;
        const [a, b] = edgePairs[e]; const pa = proj[a], pb = proj[b];
        ln.setAttribute('x1', pa.sx.toFixed(1)); ln.setAttribute('y1', pa.sy.toFixed(1));
        ln.setAttribute('x2', pb.sx.toFixed(1)); ln.setAttribute('y2', pb.sy.toFixed(1));
        const lit = aIdx >= 0 && (a === aIdx || b === aIdx);
        const fresh = freshSet.has(e);
        const depth = ((pa.z + pb.z) / 2 + 1) / 2;
        // Edges recede behind stars: thin and faint, never competing.
        ln.setAttribute('stroke', lit || fresh ? 'rgb(227,199,122)' : 'rgb(201,168,76)');
        ln.setAttribute('stroke-opacity', String(lit ? 0.6 : (0.10 + depth * 0.16) * (fresh ? 1.5 : 1)));
        ln.setAttribute('stroke-width', lit ? '1' : fresh ? '0.8' : '0.55');

        // A spark travelling a -> b, like a synapse firing. Fresh edges (a new
        // synthesis just connected these concepts) fire a brighter, larger spark.
        const cir = pulseRefs.current[e];
        if (cir) {
          if (reduceMotion) { cir.style.opacity = '0'; }
          else {
            const speed = 0.00015 + (e % 5) * 0.00002;
            const frac = (now * speed + (e * 137 % 100) / 100) % 1;
            const px = pa.sx + (pb.sx - pa.sx) * frac;
            const py = pa.sy + (pb.sy - pa.sy) * frac;
            const env = Math.sin(frac * Math.PI);          // fade at both ends
            const base = (lit ? 0.85 : 0.28 + depth * 0.3) * env;
            cir.setAttribute('cx', px.toFixed(1));
            cir.setAttribute('cy', py.toFixed(1));
            cir.setAttribute('r', (fresh ? 1.8 : 1.1).toFixed(1));
            cir.setAttribute('fill', fresh || lit ? 'rgb(244,234,213)' : 'rgb(227,199,122)');
            cir.style.opacity = (fresh ? Math.min(1, base + 0.3) : base).toFixed(2);
          }
        }
      }

      // Learned edges: the Hebbian graph made visible. Weight → thickness and
      // brightness — a connection the corpus has EARNED through teaching
      // outcomes reads heavier than the ambient co-occurrence lattice.
      for (let g = 0; g < learnedIdx.length; g++) {
        const ln = learnedRefs.current[g]; if (!ln) continue;
        const [a, b, wgt] = learnedIdx[g]; const pa = proj[a], pb = proj[b];
        ln.setAttribute('x1', pa.sx.toFixed(1)); ln.setAttribute('y1', pa.sy.toFixed(1));
        ln.setAttribute('x2', pb.sx.toFixed(1)); ln.setAttribute('y2', pb.sy.toFixed(1));
        const lit = aIdx >= 0 && (a === aIdx || b === aIdx);
        const depth = ((pa.z + pb.z) / 2 + 1) / 2;
        const w01 = Math.max(0, Math.min(1, wgt));
        ln.setAttribute('stroke', lit ? 'rgb(244,234,213)' : 'rgb(227,199,122)');
        ln.setAttribute('stroke-opacity', (lit ? 0.7 : (0.16 + depth * 0.18) * (0.5 + w01 * 0.5)).toFixed(2));
        ln.setAttribute('stroke-width', (0.5 + w01 * 1.8).toFixed(2));
      }

      // Tension edges: taut amber lines between the two poles of each
      // unresolved approved tension, with a slow strain oscillation (~9s).
      for (let t = 0; t < tensionIdx.length; t++) {
        const ln = tensionRefs.current[t]; if (!ln) continue;
        const [a, b] = tensionIdx[t]; const pa = proj[a], pb = proj[b];
        ln.setAttribute('x1', pa.sx.toFixed(1)); ln.setAttribute('y1', pa.sy.toFixed(1));
        ln.setAttribute('x2', pb.sx.toFixed(1)); ln.setAttribute('y2', pb.sy.toFixed(1));
        const depth = ((pa.z + pb.z) / 2 + 1) / 2;
        const strain = reduceMotion ? 0 : Math.sin(now * 0.0007 + t * 1.9);
        ln.setAttribute('stroke-opacity', ((0.2 + depth * 0.14) + strain * 0.08).toFixed(2));
        ln.setAttribute('stroke-width', (0.8 + (strain + 1) * 0.15).toFixed(2));
      }
    };

    const frame = (ts: number) => {
      const dragging = pointers.current.size > 0;
      const idle = ts - lastInteract.current > 2400;
      if (!dragging) {
        rot.current.x += vel.current.x; rot.current.y += vel.current.y;
        vel.current.x *= 0.92; vel.current.y *= 0.92;
        if (Math.abs(vel.current.y) < 0.0005 && Math.abs(vel.current.x) < 0.0005 && idle) rot.current.y += 0.0015;
      }
      rot.current.x = Math.max(-1.15, Math.min(1.15, rot.current.x));
      project();
      raf = requestAnimationFrame(frame);
    };

    project();                              // correct first paint, rAF or not
    raf = requestAnimationFrame(frame);

    const onDown = (e: PointerEvent) => {
      (e.target as Element).setPointerCapture?.(e.pointerId);
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      dragDist.current = 0; vel.current = { x: 0, y: 0 }; lastInteract.current = performance.now();
      if (pointers.current.size === 2) {
        const [p1, p2] = [...pointers.current.values()];
        pinch.current = { dist: Math.hypot(p1.x - p2.x, p1.y - p2.y), zoom: zoom.current };
      }
    };
    const onMove = (e: PointerEvent) => {
      const prev = pointers.current.get(e.pointerId); if (!prev) return;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      lastInteract.current = performance.now();
      if (pointers.current.size >= 2 && pinch.current) {
        const [p1, p2] = [...pointers.current.values()];
        const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
        zoom.current = Math.max(0.5, Math.min(3.4, pinch.current.zoom * d / pinch.current.dist));
        dragDist.current += 20;
        project();
        return;
      }
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y, k = 0.006;
      rot.current.y += dx * k; rot.current.x += dy * k;
      rot.current.x = Math.max(-1.15, Math.min(1.15, rot.current.x));
      vel.current = { x: dy * k, y: dx * k };
      dragDist.current += Math.abs(dx) + Math.abs(dy);
      project();
    };
    const onUp = (e: PointerEvent) => {
      pointers.current.delete(e.pointerId);
      if (pointers.current.size < 2) pinch.current = null;
      lastInteract.current = performance.now();
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom.current = Math.max(0.5, Math.min(3.4, zoom.current * (1 - e.deltaY * 0.0012)));
      lastInteract.current = performance.now();
      project();
    };

    wrap.addEventListener('pointerdown', onDown);
    wrap.addEventListener('pointermove', onMove);
    wrap.addEventListener('pointerup', onUp);
    wrap.addEventListener('pointercancel', onUp);
    wrap.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      cancelAnimationFrame(raf);
      wrap.removeEventListener('pointerdown', onDown);
      wrap.removeEventListener('pointermove', onMove);
      wrap.removeEventListener('pointerup', onUp);
      wrap.removeEventListener('pointercancel', onUp);
      wrap.removeEventListener('wheel', onWheel);
    };
  }, [nodes, edgePairs, freshSet, pRange, breathScale, tensionIdx, eraDepth, labelOrder]);

  // Live retrieval glow. Preferred path: an SSE stream straight from the
  // Railway backend — every real retrieval broadcasts, and the matching star
  // flares gold for ~2s. If the stream never opens (old backend, blocked
  // origin, flaky proxy) it degrades to the original 3s pulse polling.
  useEffect(() => {
    let since = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    let es: EventSource | null = null;
    let polling = false;

    const flare = (names: unknown[]) => {
      const now = performance.now();
      for (const name of names) {
        const i = nameToIndex.get(String(name).toLowerCase());
        if (i != null) flareStart.current[i] = now;
      }
    };

    const poll = async () => {
      try {
        const res = await fetch(`/api/library/observatory/pulse?since=${since}`);
        if (res.ok) {
          const json = await res.json();
          if (typeof json.now === 'number') since = json.now;
          flare(json.concepts ?? []);
        }
      } catch { /* sky stays calm on a failed poll */ }
      timer = undefined;
      if (!cancelled && polling && !document.hidden) timer = setTimeout(poll, 3000);
    };
    const startPolling = () => {
      if (polling || cancelled) return;
      polling = true;
      if (!document.hidden) poll();
    };
    const onVis = () => { if (!document.hidden && polling && !timer && !cancelled) poll(); };
    document.addEventListener('visibilitychange', onVis);

    try {
      es = new EventSource(`${API_BASE}/api/observatory/live`);
      let opened = false;
      es.onopen = () => { opened = true; };
      es.onmessage = ev => {
        try {
          const j = JSON.parse(ev.data);
          if (Array.isArray(j.concepts)) flare(j.concepts);
        } catch { /* malformed frame — ignore */ }
      };
      es.onerror = () => {
        // Never connected: this backend/origin cannot stream — fall back to
        // polling for the session. Connected before: EventSource reconnects
        // by itself; leave it alone.
        if (!opened && es) { es.close(); es = null; startPolling(); }
      };
    } catch {
      startPolling();
    }

    return () => {
      cancelled = true;
      polling = false;
      if (timer) clearTimeout(timer);
      if (es) es.close();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [nameToIndex]);

  return (
    <div ref={wrapRef} className="lib-sky3d" style={{ position: 'absolute', inset: 0, zIndex: 1, cursor: 'grab', touchAction: 'none' }}>
      <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', overflow: 'visible' }}>
        {edgePairs.map((_, e) => <line key={e} ref={el => { lineRefs.current[e] = el; }} stroke="rgb(201,168,76)" strokeOpacity={0.2} strokeWidth={0.55} />)}
        {learnedIdx.map((_, g) => <line key={`g${g}`} ref={el => { learnedRefs.current[g] = el; }} stroke="rgb(227,199,122)" strokeOpacity={0.25} strokeWidth={0.7} />)}
        {edgePairs.map((_, e) => <circle key={`p${e}`} ref={el => { pulseRefs.current[e] = el; }} r={1.1} fill="rgb(227,199,122)" style={{ opacity: 0 }} />)}
        {tensionIdx.map((_, t) => <line key={`t${t}`} ref={el => { tensionRefs.current[t] = el; }} stroke="rgb(217,144,74)" strokeOpacity={0.25} strokeWidth={0.9} />)}
      </svg>
      {nodes.map((n, i) => {
        const s = sizeFor(n.c.passages || 0, pRange.min, pRange.max);
        const col = TRADITION_STYLE[n.c.tradition ?? 'stoic'] || TRADITION_STYLE.stoic;
        const isActive = activeId === n.c.id;
        return (
          <button key={n.c.id} ref={el => { nodeRefs.current[i] = el; }}
            onClick={() => { if (dragDist.current < 6) onPick(n.c.id); }}
            className="lib-star3d"
            style={{ position: 'absolute', left: 0, top: 0, transform: 'translate(-50%,-50%)', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: 6, willChange: 'transform, opacity' }}>
            {birthIds?.has(n.c.id) && (
              /* nebula birth: a new voice condenses into its star over ~6s */
              <span className="lib-nebula" style={{ position: 'absolute', left: '50%', top: 6 + s.dot / 2, width: 64, height: 64, marginLeft: -32, marginTop: -32, borderRadius: '50%', pointerEvents: 'none' }} />
            )}
            <span ref={el => { dotRefs.current[i] = el; }} style={{ width: s.dot, height: s.dot, borderRadius: '50%', background: isActive ? IVORY : col.base, boxShadow: `0 0 ${isActive ? s.glow + 4 : s.glow}px ${s.spread}px ${col.glow}0.5)`, willChange: 'transform' }} />
            {/* Label typography: the body sans, small, muted warm white — the
                serif belongs to headings and the greeting. The active node's
                label renders as a tooltip chip anchored to its star. */}
            <span ref={el => { labelRefs.current[i] = el; }} className="lib-star-label" style={{
              fontFamily: SANS, fontSize: s.label, fontWeight: 500, letterSpacing: '0.02em',
              color: isActive ? '#0a1020' : 'rgba(244,234,213,0.72)',
              background: isActive ? 'rgba(227,199,122,0.95)' : 'none',
              borderRadius: isActive ? 7 : 0, padding: isActive ? '3px 9px' : 0,
              whiteSpace: 'nowrap', opacity: 0,
              textShadow: isActive ? 'none' : '0 1px 8px rgba(0,0,0,0.85)',
              willChange: 'transform, opacity' }}>{cap(n.c.name)}</span>
          </button>
        );
      })}
    </div>
  );
}

function Observatory({ go, onDebate, openWork }: { go: (r: Room) => void; onDebate: (concept: string) => void; openWork: (a: string, w: string, t: string) => void }) {
  const [data, setData] = useState<ObsData | null>(null);
  // Which Observatory piece's link was just copied, for the button's
  // momentary "copied" state.
  const [copiedShare, setCopiedShare] = useState<string | null>(null);
  const copyShare = useCallback(async (kind: ShareKind, id: string) => {
    try {
      await navigator.clipboard.writeText(shareUrl(kind, id));
      setCopiedShare(`${kind}:${id}`);
      setTimeout(() => setCopiedShare(null), 1800);
    } catch { /* clipboard unavailable — nothing to do */ }
  }, []);
  const [obsState, setObsState] = useState<ObsState | null>(null);
  const [greeting, setGreeting] = useState<{ line: string; plaque: string } | null>(null);
  const [inquiries, setInquiries] = useState<OpenInquiry[]>([]);
  const [tensions, setTensions] = useState<OpenTension[]>([]);
  const [dreams, setDreams] = useState<OpenDream[]>([]);
  const [convergences, setConvergences] = useState<OpenConvergence[]>([]);
  // The redesigned pane scans as a filterable feed; the long reading lives in a
  // modal. `feedFilter` narrows the unified feed to one kind; `activeConv` opens
  // the convergence detail overlay (conclusion, entailment, novelty, pursuit,
  // breakpoint) so a verbose convergence never has to live inline.
  const [feedFilter, setFeedFilter] = useState<'all' | 'inquiry' | 'tension' | 'conclude' | 'imagines' | 'world'>('all');
  const [activeConv, setActiveConv] = useState<OpenConvergence | null>(null);
  // Every other feed kind reads in an overlay too. Inquiries, tensions and the
  // world response used to be inert cards with their line clamped to three
  // rows, so the reasoning behind them was simply unreachable; `detail` opens
  // the whole thing.
  const [detail, setDetail] = useState<FeedDetail | null>(null);
  const [dreamInfoOpen, setDreamInfoOpen] = useState(false);
  // The dream ledger: every approved+visible dream, full text, fetched once
  // on first open. `dreamView` drives the overlay — a single dream (tapped
  // from the sidebar) or the whole ledger.
  const [ledger, setLedger] = useState<FullDream[] | null>(null);
  const [ledgerNote, setLedgerNote] = useState<string | null>(null);
  const [dreamView, setDreamView] = useState<{ mode: 'one'; id: string } | { mode: 'all' } | null>(null);
  const openDreams = useCallback(async (view: { mode: 'one'; id: string } | { mode: 'all' }) => {
    setDreamView(view);
    if (ledger) return;
    try {
      const res = await fetch('/api/observatory/dreams?all=1');
      const json = await res.json();
      if (res.ok && Array.isArray(json.dreams)) setLedger(json.dreams);
      else setLedgerNote('The ledger could not be opened just now.');
    } catch {
      setLedgerNote('The ledger could not be opened just now.');
    }
  }, [ledger]);
  useEffect(() => {
    if (!dreamView) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setDreamView(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dreamView]);
  useEffect(() => {
    if (!activeConv) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setActiveConv(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeConv]);
  useEffect(() => {
    if (!detail) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setDetail(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detail]);
  const [world, setWorld] = useState<WorldResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  // On a phone the dossier rides up from the bottom as a sheet instead of
  // taking a side column; tapping a star opens it.
  const [dossierOpen, setDossierOpen] = useState(false);

  // ---- circadian rhythm ----
  // A slow clock tick (30s) re-derives the sky state from UTC against the
  // corpus's real choreography: dreaming (Sun 23:30–Mon 03:00), waking
  // (Mon 03:00–06:30, brightening at each agent boundary), awake otherwise.
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const sky = useMemo(
    () => skyStateFor(new Date(nowTick), obsState?.agentPulse?.schedule),
    [nowTick, obsState],
  );
  // A brief ripple crosses the canvas at each agent-window boundary while the
  // corpus wakes — keyed so the animation replays exactly once per boundary.
  const [rippleKey, setRippleKey] = useState(0);
  const lastStep = useRef(0);
  useEffect(() => {
    if (sky.mode === 'waking' && sky.wakeStep !== lastStep.current) setRippleKey(k => k + 1);
    lastStep.current = sky.mode === 'waking' ? sky.wakeStep : 0;
  }, [sky.mode, sky.wakeStep]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/library/observatory');
        const json = await res.json();
        if (!cancelled && res.ok) setData(json);
      } catch {
        /* empty sky handled below */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    // The living-sky state: real corpus depth, retrieval activity, agent
    // pulse, births. Every visual it drives degrades to stillness if the
    // fetch fails — the sky renders on the base payload alone.
    (async () => {
      try {
        const res = await fetch('/api/observatory/state');
        const json = await res.json();
        if (!cancelled && res.ok && json && json.corpus) setObsState(json);
      } catch {
        /* the sky breathes at baseline without it */
      }
    })();
    // The Observatory's voice: one or two present-tense sentences composed
    // daily from live state, always ending in the plaque line. Silence on
    // failure — the sky needs no caption to stand.
    (async () => {
      try {
        const res = await fetch('/api/observatory/greeting');
        const json = await res.json();
        if (!cancelled && res.ok && typeof json.plaque === 'string') {
          setGreeting({ line: json.line || '', plaque: json.plaque });
        }
      } catch {
        /* the sky stays quiet */
      }
    })();
    // The Inquiry Agent's approved open questions ride alongside the sky data;
    // a failed fetch just leaves the section empty.
    (async () => {
      try {
        const res = await fetch('/api/observatory/inquiries');
        const json = await res.json();
        if (!cancelled && res.ok && Array.isArray(json.inquiries)) setInquiries(json.inquiries);
      } catch {
        /* no open inquiries surfaced */
      }
    })();
    // The Tension Agent's approved contradictions ride alongside too; a failed
    // fetch just leaves the section empty.
    (async () => {
      try {
        const res = await fetch('/api/observatory/tensions');
        const json = await res.json();
        if (!cancelled && res.ok && Array.isArray(json.tensions)) setTensions(json.tensions);
      } catch {
        /* no open tensions surfaced */
      }
    })();
    // The Dreaming Agent's approved conjecture — "The Corpus Imagines"; a
    // failed fetch just leaves the section empty.
    (async () => {
      try {
        const res = await fetch('/api/observatory/dreams');
        const json = await res.json();
        if (!cancelled && res.ok && Array.isArray(json.dreams)) setDreams(json.dreams);
      } catch {
        /* the corpus keeps its dreams to itself */
      }
    })();
    // The Convergence Agent's approved + starred conclusions — "The Corpus
    // Concludes"; a failed fetch just leaves the section empty.
    (async () => {
      try {
        const res = await fetch('/api/observatory/convergences');
        const json = await res.json();
        if (!cancelled && res.ok && Array.isArray(json.convergences)) setConvergences(json.convergences);
      } catch {
        /* no convergences surfaced */
      }
    })();
    // The World Agent's response to the outside world, when Kyle has approved it
    // for the Observatory; a failed fetch just leaves the section empty.
    (async () => {
      try {
        const res = await fetch('/api/observatory/world');
        const json = await res.json();
        if (!cancelled && res.ok && json.world) setWorld(json.world);
      } catch {
        /* no world response surfaced */
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Enrich each concept with its tradition (from its real voices) and its
  // 7-day retrieval count (from retrieval_events, via the state API) — the
  // two causes behind color and breathing rate.
  const concepts = useMemo(() => {
    const base = data?.concepts ?? [];
    const week = obsState?.recentActivity?.week ?? {};
    return base.map(c => ({
      ...c,
      tradition: traditionFor(c.voices),
      weekRetrievals: week[c.name] ?? 0,
    }));
  }, [data, obsState]);
  const active = concepts.find(c => c.id === activeId) || null;

  // ---- event grammar mappings ----
  // A tension pole ({author, concept}) or a birth ({author}) lands on the
  // nearest matching star: exact/substring concept-name match first, else the
  // first concept the author's voice touches. No match = layer skipped, silently.
  const nodeFor = useCallback((author: string | null, conceptStr: string | null, excludeId?: string | null): string | null => {
    const ok = (c: ObsConcept) => c.id !== excludeId;
    const cs = (conceptStr || '').toLowerCase().trim();
    if (cs) {
      const exact = concepts.find(c => ok(c) && c.name.toLowerCase() === cs);
      if (exact) return exact.id;
      const part = concepts.find(c => ok(c) && (c.name.toLowerCase().includes(cs) || cs.includes(c.name.toLowerCase())));
      if (part) return part.id;
    }
    const a = (author || '').toLowerCase().trim();
    if (a) {
      const byVoice = concepts.find(c => ok(c) && c.voices.some(v => v.toLowerCase() === a));
      if (byVoice) return byVoice.id;
    }
    return null;
  }, [concepts]);

  // Unresolved approved tensions whose two poles both resolve to (distinct)
  // stars — rendered by Sky3D as taut amber edges.
  const tensionPairs = useMemo(() => {
    const out: [string, string][] = [];
    for (const t of obsState?.tensions ?? []) {
      const a = nodeFor(t.poleA.author, t.poleA.concept);
      // The second pole must land on a different star — a tension needs two
      // ends. Excluding pole A's star finds the author's next-nearest concept.
      const b = nodeFor(t.poleB.author, t.poleB.concept, a);
      if (a && b && a !== b) out.push([a, b]);
    }
    return out;
  }, [obsState, nodeFor]);

  // Authors/works first ingested in the last 48h: their star condenses out of
  // a nebula on load, with a quiet caption naming the new light.
  const births = useMemo(() => {
    const ids = new Set<string>();
    const labels: string[] = [];
    for (const b of obsState?.births ?? []) {
      const id = nodeFor(b.author, null);
      if (id) {
        ids.add(id);
        if (!labels.includes(b.author)) labels.push(b.author);
      }
    }
    return { ids, labels: labels.slice(0, 3) };
  }, [obsState, nodeFor]);

  // Aurora: plays once on load over THE CORPUS IMAGINES, only when a dream
  // was actually starred in the last 7 days (and the section is present).
  const auroraOn = (obsState?.dreams?.length ?? 0) > 0;

  // Chronology depth axis: only when author_chronology exists server-side.
  // Null keeps the flat layout with zero visual difference.
  const eraDepth = useMemo(() => eraDepthMap(concepts, obsState?.chronology), [concepts, obsState]);

  // ---- touch a star: one passage, attributed ----
  type Passage = { text: string; author: string | null; work: string | null; title: string | null; section: string | null };
  // `answer` is the star's own short statement of what the thinkers hold,
  // composed over several retrieved passages; `p` is the one quotation that
  // grounds it. The answer is null when the server could only trim a chunk.
  const [passage, setPassage] = useState<{ loading: boolean; concept: string; answer: string | null; p: Passage | null; note: string | null } | null>(null);
  const touchStar = useCallback(async (conceptName: string) => {
    setPassage({ loading: true, concept: conceptName, answer: null, p: null, note: null });
    try {
      const res = await fetch('/api/observatory/passage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ concept: conceptName }),
      });
      const json = await res.json();
      if (res.ok && json.passage) {
        setPassage({ loading: false, concept: conceptName, answer: typeof json.answer === 'string' && json.answer.trim() ? json.answer.trim() : null, p: json.passage, note: null });
      } else {
        setPassage({ loading: false, concept: conceptName, answer: null, p: null, note: json.message || json.error || 'The star could not be read just now.' });
      }
    } catch {
      setPassage({ loading: false, concept: conceptName, answer: null, p: null, note: 'The star could not be read just now.' });
    }
  }, []);
  useEffect(() => {
    if (!passage) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPassage(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [passage]);

  return (
    <main className="lib-obs-room" style={{ height: '100%', display: 'flex', minHeight: 0 }}>
      <section style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {/* header — a solid-background section stacked ABOVE the canvas in
            document flow; the sky never renders behind this copy */}
        <div className="lib-obs-header" style={{ flexShrink: 0, padding: '18px 28px 16px', background: 'rgba(8,13,28,0.96)', borderBottom: '1px solid rgba(201,168,76,0.16)' }}>
          <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: '0.3em', textTransform: 'uppercase', color: GOLD, marginBottom: 8 }}>The Observatory</div>
          <h1 style={{ fontFamily: SERIF, fontWeight: 500, fontSize: 30, lineHeight: 1.08, color: IVORY, margin: '0 0 6px', maxWidth: 560 }}>A sky of what the corpus is working through</h1>
          {greeting && (
            <div style={{ margin: '10px 0 10px' }}>
              {greeting.line && (
                <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 16.5, lineHeight: 1.5, color: GOLD_L, margin: '0 0 6px', maxWidth: 560 }}>{greeting.line}</p>
              )}
              <div style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.14em', color: GOLD, opacity: 0.85 }}>{greeting.plaque}</div>
            </div>
          )}
          <p className="lib-obs-instr-desktop" style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 15, lineHeight: 1.45, color: MUTED, margin: 0, maxWidth: 560 }}>Each star is a concept many thinkers touched; lines are where they share voices. Drag to turn it, scroll or pinch to zoom — then tap a star.</p>
          <p className="lib-obs-instr-mobile" style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 14, lineHeight: 1.45, color: MUTED, margin: 0 }}>Drag to turn, pinch to zoom, tap a star.</p>
          {sky.caption && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 10 }}>
              <span style={{ width: 5, height: 5, borderRadius: '50%', background: GOLD, animation: 'lib-pulse-dot 2.6s ease-in-out infinite' }} />
              <span style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.16em', color: MUTED }}>{sky.caption}</span>
            </div>
          )}
        </div>

        {/* sky — the canvas carries a barely-perceptible ~9s heartbeat */}
        <div className="lib-heartbeat lib-obs-canvas" style={{ flex: 1, position: 'relative', minHeight: 0, overflow: 'hidden', background: 'radial-gradient(ellipse 70% 70% at 40% 40%, rgba(20,30,62,0.5), transparent 70%)' }}>
          {/* circadian dim: dreaming sits ~20% darker; waking brightens stepwise */}
          <div style={{ position: 'absolute', inset: 0, opacity: sky.dim, transition: 'opacity 2.5s ease' }}>
          {loading && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: SERIF, fontStyle: 'italic', fontSize: 18, color: MUTED }}>Charting the sky…</div>}
          {!loading && concepts.length === 0 && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: SERIF, fontStyle: 'italic', fontSize: 18, color: MUTED }}>The sky is empty for now.</div>}

          {!loading && concepts.length > 0 && (
            <Sky3D concepts={concepts} edges={data?.edges ?? []} freshEdges={data?.freshEdges ?? []} learnedEdges={data?.learnedEdges ?? []} activeId={activeId} onPick={id => { setActiveId(id); setDossierOpen(true); }} breathScale={sky.breathScale} tensionPairs={tensionPairs} birthIds={births.ids} eraDepth={eraDepth} />
          )}

          {/* comets: one per open inquiry from the last 7 days, once per session */}
          <Comets inquiries={obsState?.inquiries ?? []} />

          {/* nebula caption: name the new light, quietly, then let it fade */}
          {births.labels.length > 0 && (
            <div className="lib-birth-caption" style={{ position: 'absolute', left: 26, bottom: 20, zIndex: 3, pointerEvents: 'none' }}>
              {births.labels.map(a => (
                <div key={a} style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.16em', color: GOLD_L, marginTop: 4 }}>new light: {a}</div>
              ))}
            </div>
          )}

          {/* dreaming: faint motes drift while the corpus dreams */}
          {sky.mode === 'dreaming' && (
            <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 2 }}>
              {DREAM_MOTES.map((m, i) => (
                <span key={i} style={{ position: 'absolute', left: m.l, top: m.t, width: m.s, height: m.s, borderRadius: '50%',
                  background: 'rgba(201,168,76,0.22)', animation: `${m.a} ${m.d}s ease-in-out infinite` }} />
              ))}
            </div>
          )}
          </div>

          {/* waking: one brief ripple per agent-window boundary */}
          {rippleKey > 0 && (
            <div key={rippleKey} className="lib-obs-ripple" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 2 }} />
          )}
        </div>

        {/* mobile-only: the dossier CTA sits in flow BELOW the capped canvas,
            always reachable without fighting the sky for the viewport */}
        <button onClick={() => setDossierOpen(true)} className="lib-obs-toggle lib-mobile-only" style={{ flexShrink: 0, alignSelf: 'center', margin: '12px auto 14px', cursor: 'pointer', alignItems: 'center', gap: 8, background: 'rgba(12,20,40,0.92)', border: '1px solid rgba(201,168,76,0.35)', borderRadius: 999, padding: '10px 18px', fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: GOLD, boxShadow: '0 6px 20px rgba(0,0,0,0.5)' }}>✶ What the corpus is thinking</button>
      </section>

      {dossierOpen && <div className="lib-drawer-scrim" onClick={() => setDossierOpen(false)} />}

      {/* dossier / recent */}
      <aside className={`lib-obs-dossier${dossierOpen ? ' open' : ''}`} style={{ width: 354, flexShrink: 0, borderLeft: '1px solid rgba(201,168,76,0.16)', background: 'linear-gradient(180deg,rgba(12,20,40,0.72),rgba(8,14,30,0.78))', overflowY: 'auto' }}>
        <button onClick={() => setDossierOpen(false)} className="lib-mobile-only" aria-label="Close" style={{ cursor: 'pointer', width: '100%', alignItems: 'center', justifyContent: 'center', gap: 7, padding: '10px 0 4px', fontFamily: MONO, fontSize: 9, letterSpacing: '0.16em', textTransform: 'uppercase', color: MUTED }}>↓ Close</button>
        {!active ? (
          <div className="lib-fade" style={{ padding: '20px 18px 24px' }}>
            <div style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.22em', textTransform: 'uppercase', color: GOLD, marginBottom: 4 }}>What the corpus is working through</div>
            <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 13.5, color: MUTED, margin: '0 0 10px' }}>Filter by kind, then open one to read it in full.</p>
            {/* The same pieces as a journal: every one, laid out to read, with comments. */}
            <Link href="/observatory" style={{ display: 'block', textDecoration: 'none', border: '1px solid rgba(201,168,76,0.3)', borderRadius: 10, padding: '10px 12px', margin: '0 0 14px', background: 'rgba(201,168,76,0.06)' }}>
              <span style={{ display: 'block', fontFamily: MONO, fontSize: 9, letterSpacing: '0.18em', textTransform: 'uppercase', color: GOLD }}>Read the journal →</span>
              <span style={{ display: 'block', fontFamily: SERIF, fontStyle: 'italic', fontSize: 13, color: MUTED, marginTop: 3 }}>Every piece, laid out to read, open to comment.</span>
            </Link>

            {(() => {
              type Feed = { kind: 'inquiry' | 'tension' | 'conclude' | 'imagines' | 'world'; key: string; dot: string; tag: string; line: string; meta: string; onClick?: () => void; cta?: string; pills?: { text: string; hot?: boolean }[] };
              const items: Feed[] = [];
              // Convergences lead — new, and the highest-value thing in the pane.
              for (const c of convergences) items.push({
                kind: 'conclude', key: 'c' + c.id, dot: CONV_COLOR,
                tag: c.starred ? 'The corpus concludes · starred' : 'The corpus concludes',
                line: c.title, meta: `${c.authors.length} voices · spread ${typeof c.spread === 'number' ? c.spread.toFixed(2) : '—'}`,
                onClick: () => setActiveConv(c), cta: 'Read the reasoning →',
                pills: [...(c.entailment ? [{ text: c.entailment, hot: true }] : []), ...(c.novelty ? [{ text: c.novelty.replace('_', ' ') }] : [])],
              });
              for (const q of inquiries) items.push({
                kind: 'inquiry', key: 'i' + q.id, dot: GOLD, tag: 'Open inquiry', line: q.question,
                meta: `Pursued across ${q.authorCount} author${q.authorCount === 1 ? '' : 's'}${q.confidence ? ` · ${q.confidence}` : ''}`,
                onClick: () => setDetail({ kind: 'inquiry', inquiry: q }), cta: 'Read the pursuit →',
              });
              for (const t of tensions) items.push({
                kind: 'tension', key: 't' + t.id, dot: '#d97a6a', tag: 'Open tension',
                line: t.title, meta: [t.firstSentence, (t.authors || []).join(' · ')].filter(Boolean).join(' — '),
                onClick: () => setDetail({ kind: 'tension', tension: t }), cta: 'Read the tension →',
              });
              for (const d of dreams) items.push({
                kind: 'imagines', key: 'd' + d.id, dot: '#9a7ad9', tag: 'The corpus imagines',
                line: d.content || d.title || d.firstLine || 'A thought',
                meta: d.seedAuthors.length ? `Dreamed from: ${d.seedAuthors.join(' · ')}` : '',
                onClick: () => openDreams({ mode: 'one', id: d.id }), cta: 'Read this thought →',
              });
              if (world) items.push({
                kind: 'world', key: 'w', dot: '#d99a6a', tag: 'The corpus is responding to',
                line: world.dominantSignal, meta: (world.authors || []).slice(0, 3).join(' · '),
                onClick: () => setDetail({ kind: 'world', world }), cta: 'Read the response →',
              });

              if (items.length === 0) {
                return <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 15, color: MUTED, margin: 0 }}>The sky is quiet. Nothing surfaced for review yet.</p>;
              }

              const KIND_LABEL: Record<string, string> = { inquiry: 'Inquiries', tension: 'Tensions', conclude: 'Concludes', imagines: 'Imagines', world: 'World' };
              const KIND_DOT: Record<string, string> = { inquiry: GOLD, tension: '#d97a6a', conclude: CONV_COLOR, imagines: '#9a7ad9', world: '#d99a6a' };
              const order = ['conclude', 'inquiry', 'tension', 'imagines', 'world'];
              const present = order.filter(k => items.some(i => i.kind === k));
              const shown = items.filter(i => feedFilter === 'all' || i.kind === feedFilter);
              const auroraShown = auroraOn && (feedFilter === 'all' || feedFilter === 'imagines') && dreams.length > 0;

              return (
                <>
                  {/* filter chips — only kinds that have something to show */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                    {(['all', ...present]).map(k => {
                      const on = feedFilter === k;
                      const dot = k === 'all' ? GOLD : KIND_DOT[k];
                      return (
                        <button key={k} onClick={() => setFeedFilter(k as typeof feedFilter)} aria-pressed={on}
                          style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: MONO, fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase', color: on ? IVORY : MUTED, background: on ? 'rgba(201,168,76,0.09)' : 'rgba(255,255,255,0.02)', border: `1px solid ${on ? 'rgba(201,168,76,0.45)' : 'rgba(201,168,76,0.1)'}`, borderRadius: 999, padding: '5px 10px', transition: 'all .16s ease' }}>
                          <span style={{ width: 6, height: 6, borderRadius: '50%', background: dot, boxShadow: on ? `0 0 7px 1px ${dot}` : 'none' }} />
                          {k === 'all' ? 'All' : KIND_LABEL[k]}
                        </button>
                      );
                    })}
                  </div>

                  {/* unified compact feed — the pane scans, the modal reads */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, position: 'relative' }}>
                    {auroraShown && <div className="lib-aurora" style={{ position: 'absolute', inset: -10, borderRadius: 14, pointerEvents: 'none' }} />}
                    {shown.map(it => {
                      const Tag = (it.onClick ? 'button' : 'div') as 'button';
                      return (
                        <Tag key={it.key} onClick={it.onClick} style={{ textAlign: 'left', width: '100%', font: 'inherit', color: 'inherit', cursor: it.onClick ? 'pointer' : 'default', background: 'rgba(255,255,255,0.015)', border: '1px solid rgba(201,168,76,0.1)', borderLeft: `3px solid ${it.dot}`, borderRadius: 10, padding: '11px 13px' }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontFamily: MONO, fontSize: 8, letterSpacing: '0.16em', textTransform: 'uppercase', color: GOLD }}>
                            <span style={{ width: 5, height: 5, borderRadius: '50%', background: it.dot }} />{it.tag}
                          </span>
                          <p style={{ fontFamily: SERIF, fontSize: 15.5, lineHeight: 1.32, color: IVORY, margin: '6px 0 0', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{it.line}</p>
                          {it.pills && it.pills.length > 0 && (
                            <span style={{ display: 'flex', gap: 5, marginTop: 7, flexWrap: 'wrap' }}>
                              {it.pills.map((p, pi) => (
                                <span key={pi} style={{ fontFamily: MONO, fontSize: 8, letterSpacing: '0.1em', textTransform: 'uppercase', padding: '2px 7px', borderRadius: 999, border: `1px solid ${p.hot ? 'rgba(90,176,201,0.4)' : 'rgba(201,168,76,0.12)'}`, color: p.hot ? CONV_COLOR : MUTED }}>{p.text}</span>
                              ))}
                            </span>
                          )}
                          {it.meta && <span style={{ display: 'block', fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.08em', textTransform: 'uppercase', color: MUTED, marginTop: 6 }}>{it.meta}</span>}
                          {it.cta && <span style={{ display: 'block', fontFamily: MONO, fontSize: 8, letterSpacing: '0.14em', textTransform: 'uppercase', color: GOLD, marginTop: 7 }}>{it.cta}</span>}
                        </Tag>
                      );
                    })}
                    {shown.length === 0 && <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 14, color: MUTED, margin: '4px 0' }}>Nothing of this kind right now.</p>}
                  </div>

                  {/* the dream ledger stays one tap away when dreams are in view */}
                  {dreams.length > 0 && (feedFilter === 'all' || feedFilter === 'imagines') && (
                    <button onClick={() => openDreams({ mode: 'all' })} className="lib-discuss" style={{ width: '100%', marginTop: 12, background: 'rgba(154,122,217,0.08)', border: '1px solid rgba(201,168,76,0.3)', borderRadius: 11, padding: 11, cursor: 'pointer', fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: GOLD }}>Open the dream ledger →</button>
                  )}

                  {/* pulse: lightweight signals folded in, shown only under All */}
                  {feedFilter === 'all' && data?.recent && (data.recent.mostAsked.length + data.recent.newIngests.length + data.recent.gaps.length) > 0 && (
                    <div style={{ marginTop: 18, borderTop: '1px solid rgba(201,168,76,0.1)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 11 }}>
                      <div style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.2em', textTransform: 'uppercase', color: MUTED }}>Also stirring</div>
                      {data.recent.mostAsked.slice(0, 2).map((t, i) => <RecentCard key={`pm${i}`} tag="Most-asked this week" dot={GOLD} text={cap(t)} />)}
                      {data.recent.newIngests.slice(0, 2).map((t, i) => <RecentCard key={`pn${i}`} tag="New synthesis ingested" dot="#7a9a6a" text={t.title} />)}
                      {data.recent.gaps.slice(0, 2).map((t, i) => <RecentCard key={`pg${i}`} tag="Coverage the corpus wants" dot="#6a8ad9" text={t} />)}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        ) : (
          <div className="lib-fade" style={{ padding: '26px 24px' }}>
            <button onClick={() => setActiveId(null)} className="lib-back" style={{ cursor: 'pointer', fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: MUTED, marginBottom: 18 }}>← All the corpus is thinking</button>
            <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.2em', textTransform: 'uppercase', color: GOLD, marginBottom: 8 }}>A concept across the corpus</div>
            <h2 style={{ fontFamily: SERIF, fontWeight: 500, fontSize: 27, lineHeight: 1.08, color: IVORY, margin: '0 0 14px' }}>{cap(active.name)}</h2>

            <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.18em', textTransform: 'uppercase', color: MUTED, marginBottom: 10 }}>Voices that touch it · {active.voices.length}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 22 }}>
              {active.voices.map(v => (
                <span key={v} style={{ fontFamily: SERIF, fontSize: 15, color: IVORY, background: 'rgba(201,168,76,0.07)', border: '1px solid rgba(201,168,76,0.24)', borderRadius: 999, padding: '5px 13px' }}>{v}</span>
              ))}
            </div>

            {active.synthesis?.divergence && (
              <div style={{ background: 'rgba(255,80,80,0.04)', border: '1px solid rgba(201,168,76,0.2)', borderRadius: 12, padding: '16px 17px', marginBottom: 16 }}>
                <div style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.18em', textTransform: 'uppercase', color: GOLD, marginBottom: 8 }}>Where the thinkers diverge</div>
                <p style={{ fontFamily: SERIF, fontSize: 16, lineHeight: 1.55, color: TEXT, margin: 0 }}>{active.synthesis.divergence}</p>
              </div>
            )}
            {active.synthesis?.excerpt ? (
              <div style={{ background: 'rgba(201,168,76,0.05)', border: '1px solid rgba(201,168,76,0.2)', borderRadius: 12, padding: '16px 17px', marginBottom: 22 }}>
                <div style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.18em', textTransform: 'uppercase', color: GOLD, marginBottom: 8 }}>From the corpus synthesis {active.synthesis.status === 'pending_review' ? '· forming' : ''}</div>
                <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 16.5, lineHeight: 1.55, color: IVORY, margin: 0 }}>{active.synthesis.excerpt}</p>
              </div>
            ) : (
              <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 15, lineHeight: 1.5, color: MUTED, margin: '0 0 22px' }}>The corpus has gathered passages here but has not yet written across them. Stage a debate and watch the voices contend.</p>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <button onClick={() => touchStar(active.name)} className="lib-discuss" style={{ background: 'rgba(201,168,76,0.14)', border: '1px solid rgba(201,168,76,0.4)', borderRadius: 11, padding: 12, cursor: 'pointer', fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: GOLD_L }}>✶ Touch the star, ask what it holds</button>
              <button onClick={() => onDebate(active.name)} className="lib-discuss" style={{ background: 'rgba(201,168,76,0.1)', border: '1px solid rgba(201,168,76,0.3)', borderRadius: 11, padding: 12, cursor: 'pointer', fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: GOLD }}>Stage a debate on this →</button>
              <button onClick={() => go('reading')} className="lib-related" style={{ background: 'none', border: '1px solid rgba(201,168,76,0.2)', borderRadius: 11, padding: 12, cursor: 'pointer', fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: MUTED }}>Read the sources →</button>
            </div>
          </div>
        )}
      </aside>

      {/* touch-a-star modal: one passage, attributed, then back to the sky */}
      {passage && (
        <div onClick={() => setPassage(null)} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(4,8,18,0.7)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={e => e.stopPropagation()} className="lib-fade" style={{ maxWidth: 560, width: '100%', maxHeight: '80vh', overflowY: 'auto', background: 'linear-gradient(170deg,rgba(18,27,54,0.97),rgba(10,16,34,0.97))', border: '1px solid rgba(201,168,76,0.35)', borderRadius: 16, padding: '26px 28px', boxShadow: '0 18px 60px rgba(0,0,0,0.6)' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
              <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.22em', textTransform: 'uppercase', color: GOLD }}>The star answers</div>
              <button onClick={() => setPassage(null)} aria-label="Close" style={{ cursor: 'pointer', fontFamily: MONO, fontSize: 10, color: MUTED }}>esc ✕</button>
            </div>
            {passage.loading && <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 17, color: MUTED, margin: 0 }}>Reading the star for “{cap(passage.concept)}”…</p>}
            {!passage.loading && passage.p && (
              <>
                <div style={{ fontFamily: SERIF, fontWeight: 500, fontSize: 22, lineHeight: 1.15, color: IVORY, marginBottom: passage.answer ? 12 : 16 }}>{cap(passage.concept)}</div>
                {passage.answer && (
                  <p style={{ fontFamily: SERIF, fontSize: 17.5, lineHeight: 1.6, color: IVORY, margin: '0 0 20px' }}>{passage.answer}</p>
                )}
                {/* The one quotation the answer rests on: whole sentences,
                    verbatim, verified server-side against the stored chunk. */}
                <div style={{ borderLeft: '2px solid rgba(201,168,76,0.45)', padding: '2px 0 2px 16px', marginBottom: 20 }}>
                  <div style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.18em', textTransform: 'uppercase', color: GOLD, marginBottom: 8 }}>{passage.answer ? 'In their own words' : 'From the corpus'}</div>
                  <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 16.5, lineHeight: 1.6, color: IVORY, margin: '0 0 10px' }}>“{passage.p.text}”</p>
                  <div style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.12em', textTransform: 'uppercase', color: GOLD }}>
                    {[passage.p.author, passage.p.work, passage.p.section].filter(Boolean).join(' · ')}
                  </div>
                </div>
                {/* Stay in the Library: open the work this passage came from
                    in the reading room. Only when the chunk lost its
                    attribution do we fall back to the shelves. */}
                <button
                  onClick={() => {
                    const p = passage.p!;
                    setPassage(null);
                    if (p.author && p.work) openWork(p.author, p.work, p.title || p.work);
                    else go('reading');
                  }}
                  className="lib-discuss"
                  style={{ display: 'block', width: '100%', textAlign: 'center', cursor: 'pointer', background: 'rgba(201,168,76,0.12)', border: '1px solid rgba(201,168,76,0.35)', borderRadius: 11, padding: 12, fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: GOLD }}
                >
                  {passage.p.work ? `Read ${passage.p.title || passage.p.work} in full →` : 'Read the sources in full →'}
                </button>
              </>
            )}
            {!passage.loading && !passage.p && (
              <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 16, lineHeight: 1.5, color: MUTED, margin: 0 }}>{passage.note}</p>
            )}
          </div>
        </div>
      )}

      {/* dream overlay: one thought, or the whole ledger — full text either
          way. The framing line is load-bearing: these are thoughts FROM the
          corpus, reviewed by a human, never the words of any historical
          thinker. */}
      {dreamView && (
        <div onClick={() => setDreamView(null)} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(4,8,18,0.7)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={e => e.stopPropagation()} className="lib-fade" style={{ maxWidth: 640, width: '100%', maxHeight: '85vh', overflowY: 'auto', background: 'linear-gradient(170deg,rgba(18,27,54,0.97),rgba(10,16,34,0.97))', border: '1px solid rgba(154,122,217,0.4)', borderRadius: 16, padding: '26px 28px', boxShadow: '0 18px 60px rgba(0,0,0,0.6)' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#9a7ad9', boxShadow: '0 0 8px 1px rgba(154,122,217,0.7)' }} />
                <span style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.22em', textTransform: 'uppercase', color: GOLD }}>
                  {dreamView.mode === 'all' ? 'The dream ledger' : 'A thought from the corpus'}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {dreamView.mode === 'one' && <button onClick={() => copyShare('dream', dreamView.id)} aria-label="Copy share link" style={{ cursor: 'pointer', background: 'none', border: '1px solid rgba(201,168,76,0.3)', borderRadius: 999, padding: '4px 10px', fontFamily: MONO, fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase', color: copiedShare === `${'dream'}:${dreamView.id}` ? GOLD : MUTED }}>{copiedShare === `${'dream'}:${dreamView.id}` ? 'Link copied' : 'Share'}</button>}
                <button onClick={() => setDreamView(null)} aria-label="Close" style={{ cursor: 'pointer', fontFamily: MONO, fontSize: 10, color: MUTED }}>esc ✕</button>
              </div>
            </div>
            <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 13.5, lineHeight: 1.5, color: MUTED, margin: '0 0 20px', borderBottom: '1px solid rgba(201,168,76,0.16)', paddingBottom: 14 }}>
              These are thoughts from the corpus itself — conjecture it composed from its sources, reviewed by a human before appearing here. They are not source texts, and never the words of any historical thinker.
            </p>
            {!ledger && !ledgerNote && (
              <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 16, color: MUTED, margin: 0 }}>Opening the ledger…</p>
            )}
            {ledgerNote && (
              <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 16, color: MUTED, margin: 0 }}>{ledgerNote}</p>
            )}
            {ledger && (dreamView.mode === 'one' ? ledger.filter(d => d.id === dreamView.id) : ledger).map(d => (
              <div key={d.id} style={{ marginBottom: 26 }}>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                  <span style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.18em', textTransform: 'uppercase', color: '#9a7ad9' }}>{DREAM_TYPE_LABEL[d.dreamType] || d.dreamType}</span>
                  {d.starred && <span style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: GOLD_L }}>✶ starred in review</span>}
                  {d.dreamWeek && <span style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.1em', color: MUTED }}>{d.dreamWeek}</span>}
                </div>
                {d.title && <div style={{ fontFamily: SERIF, fontSize: 21, lineHeight: 1.2, color: IVORY, marginBottom: 8 }}>{d.title}</div>}
                {d.content && <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 17.5, lineHeight: 1.62, color: IVORY, margin: '0 0 10px', whiteSpace: 'pre-wrap' }}>{d.content}</p>}
                {d.seedSummary && (
                  <p style={{ fontFamily: SERIF, fontSize: 13.5, lineHeight: 1.5, color: MUTED, margin: '0 0 6px' }}>{d.seedSummary}</p>
                )}
                {d.seedAuthors.length > 0 && (
                  <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.1em', textTransform: 'uppercase', color: MUTED }}>
                    Dreamed from: {d.seedAuthors.join(' · ')}
                  </div>
                )}
              </div>
            ))}
            {ledger && dreamView.mode === 'one' && ledger.length > 1 && (
              <button onClick={() => setDreamView({ mode: 'all' })} className="lib-discuss" style={{ width: '100%', background: 'rgba(154,122,217,0.08)', border: '1px solid rgba(201,168,76,0.3)', borderRadius: 11, padding: 12, cursor: 'pointer', fontFamily: MONO, fontSize: 9.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: GOLD }}>Open the whole ledger →</button>
            )}
          </div>
        </div>
      )}

      {/* convergence detail: the reasoning the pane only teased — conclusion,
          entailment, novelty, the pursuit, and the breakpoint. The framing line
          is load-bearing: this is a conclusion the corpus ASSEMBLED from
          far-apart passages, reviewed by a human, never a passage it holds. */}
      {activeConv && (
        <div onClick={() => setActiveConv(null)} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(4,8,18,0.72)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={e => e.stopPropagation()} className="lib-fade" style={{ maxWidth: 620, width: '100%', maxHeight: '85vh', overflowY: 'auto', background: 'linear-gradient(170deg,rgba(18,27,54,0.98),rgba(10,16,34,0.98))', border: '1px solid rgba(90,176,201,0.4)', borderRadius: 16, padding: '26px 28px', boxShadow: '0 18px 60px rgba(0,0,0,0.6)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: CONV_COLOR, boxShadow: `0 0 8px 1px ${CONV_COLOR}` }} />
                <span style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.22em', textTransform: 'uppercase', color: CONV_COLOR }}>
                  {activeConv.starred ? 'The corpus concludes · starred' : 'The corpus concludes'}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button onClick={() => copyShare('convergence', activeConv.id)} aria-label="Copy share link" style={{ cursor: 'pointer', background: 'none', border: '1px solid rgba(201,168,76,0.3)', borderRadius: 999, padding: '4px 10px', fontFamily: MONO, fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase', color: copiedShare === `${'convergence'}:${activeConv.id}` ? GOLD : MUTED }}>{copiedShare === `${'convergence'}:${activeConv.id}` ? 'Link copied' : 'Share'}</button>
                <button onClick={() => setActiveConv(null)} aria-label="Close" style={{ cursor: 'pointer', background: 'none', border: 'none', fontFamily: MONO, fontSize: 10, color: MUTED }}>esc ✕</button>
              </div>
            </div>

            {activeConv.title && <h3 style={{ fontFamily: SERIF, fontWeight: 500, fontSize: 25, lineHeight: 1.12, color: IVORY, margin: '0 0 8px' }}>{activeConv.title}</h3>}
            <p style={{ fontFamily: SERIF, fontSize: 18, lineHeight: 1.55, color: IVORY, margin: '0 0 16px' }}>{activeConv.conclusion}</p>

            <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 12.5, lineHeight: 1.5, color: MUTED, margin: '0 0 16px', border: '1px solid rgba(201,168,76,0.16)', borderRadius: 8, padding: '9px 11px' }}>
              A conclusion the corpus assembled from passages that sit far apart in it, reviewed by a human before appearing here. It is not a source text, and not the claim of any single thinker.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 18 }}>
              {activeConv.entailment && <span style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.1em', textTransform: 'uppercase', padding: '3px 9px', borderRadius: 999, border: '1px solid rgba(90,176,201,0.4)', color: CONV_COLOR }}>entailment · {activeConv.entailment}</span>}
              {activeConv.novelty && <span style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.1em', textTransform: 'uppercase', padding: '3px 9px', borderRadius: 999, border: '1px solid rgba(201,168,76,0.2)', color: MUTED }}>novelty · {activeConv.novelty.replace('_', ' ')}</span>}
              <span style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.1em', textTransform: 'uppercase', padding: '3px 9px', borderRadius: 999, border: '1px solid rgba(201,168,76,0.2)', color: MUTED }}>{activeConv.authors.length} voices{activeConv.traditions.length ? ` · ${activeConv.traditions.length} traditions` : ''}{typeof activeConv.spread === 'number' ? ` · spread ${activeConv.spread.toFixed(2)}` : ''}</span>
            </div>

            {activeConv.breakpoint && (
              <>
                <div style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.18em', textTransform: 'uppercase', color: GOLD, margin: '0 0 6px' }}>The breakpoint · remove this and it collapses</div>
                <div style={{ background: 'rgba(90,176,201,0.06)', border: '1px solid rgba(90,176,201,0.22)', borderRadius: 10, padding: '12px 14px', marginBottom: 18, fontFamily: SERIF, fontStyle: 'italic', fontSize: 14.5, lineHeight: 1.5, color: TEXT }}>{activeConv.breakpoint}</div>
              </>
            )}

            {activeConv.pursuit && (
              <>
                <div style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.18em', textTransform: 'uppercase', color: GOLD, margin: '0 0 6px' }}>The pursuit</div>
                <p style={{ fontFamily: SERIF, fontSize: 15.5, lineHeight: 1.62, color: TEXT, margin: '0 0 18px', whiteSpace: 'pre-wrap' }}>{activeConv.pursuit}</p>
              </>
            )}

            {activeConv.authors.length > 0 && (
              <>
                <div style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.18em', textTransform: 'uppercase', color: GOLD, margin: '0 0 8px' }}>Assembled from</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {activeConv.authors.map(a => (
                    <span key={a} style={{ fontFamily: SERIF, fontSize: 13.5, color: IVORY, background: 'rgba(201,168,76,0.07)', border: '1px solid rgba(201,168,76,0.24)', borderRadius: 999, padding: '3px 11px' }}>{a}</span>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* inquiry / tension / world detail: the reading the pane only teased.
          Each card in the feed clamps to three lines so the pane scans; this
          overlay is where the whole thing is actually readable. */}
      {detail && (
        <div onClick={() => setDetail(null)} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(4,8,18,0.72)', backdropFilter: 'blur(3px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={e => e.stopPropagation()} className="lib-fade" style={{ maxWidth: 620, width: '100%', maxHeight: '85vh', overflowY: 'auto', background: 'linear-gradient(170deg,rgba(18,27,54,0.98),rgba(10,16,34,0.98))', border: `1px solid ${DETAIL_ACCENT[detail.kind]}66`, borderRadius: 16, padding: '26px 28px', boxShadow: '0 18px 60px rgba(0,0,0,0.6)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: DETAIL_ACCENT[detail.kind], boxShadow: `0 0 8px 1px ${DETAIL_ACCENT[detail.kind]}` }} />
                <span style={{ fontFamily: MONO, fontSize: 9, letterSpacing: '0.22em', textTransform: 'uppercase', color: DETAIL_ACCENT[detail.kind] }}>{DETAIL_TAG[detail.kind]}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button onClick={() => copyShare(detail.kind, detail.kind === 'inquiry' ? detail.inquiry.id : detail.kind === 'tension' ? detail.tension.id : detail.world.id)} aria-label="Copy share link" style={{ cursor: 'pointer', background: 'none', border: '1px solid rgba(201,168,76,0.3)', borderRadius: 999, padding: '4px 10px', fontFamily: MONO, fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase', color: copiedShare === `${detail.kind}:${detail.kind === 'inquiry' ? detail.inquiry.id : detail.kind === 'tension' ? detail.tension.id : detail.world.id}` ? GOLD : MUTED }}>{copiedShare === `${detail.kind}:${detail.kind === 'inquiry' ? detail.inquiry.id : detail.kind === 'tension' ? detail.tension.id : detail.world.id}` ? 'Link copied' : 'Share'}</button>
                <button onClick={() => setDetail(null)} aria-label="Close" style={{ cursor: 'pointer', background: 'none', border: 'none', fontFamily: MONO, fontSize: 10, color: MUTED }}>esc ✕</button>
              </div>
            </div>

            {detail.kind === 'tension' && (() => {
              const t = detail.tension;
              const positions = t.positions ?? [];
              const body = t.statement || t.firstSentence;
              return (
                <>
                  <h3 style={{ fontFamily: SERIF, fontWeight: 500, fontSize: 25, lineHeight: 1.12, color: IVORY, margin: '0 0 12px' }}>{t.title}</h3>
                  {body && <p style={{ fontFamily: SERIF, fontSize: 17.5, lineHeight: 1.6, color: IVORY, margin: '0 0 16px', whiteSpace: 'pre-wrap' }}>{body}</p>}

                  <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 12.5, lineHeight: 1.5, color: MUTED, margin: '0 0 16px', border: '1px solid rgba(201,168,76,0.16)', borderRadius: 8, padding: '9px 11px' }}>
                    A contradiction the corpus holds open — two thinkers who cannot both be right, read together and left unreconciled. The corpus does not resolve genuine tensions; it shows you where the fault line runs.
                  </p>

                  {(t.tensionType || t.isResolvable || (t.authors || []).length > 0) && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 18 }}>
                      {t.tensionType && <span style={DETAIL_PILL}>{TENSION_TYPE_LABEL[t.tensionType] || t.tensionType.replace(/_/g, ' ')}</span>}
                      {t.isResolvable && <span style={DETAIL_PILL}>{RESOLVABLE_LABEL[t.isResolvable] || t.isResolvable.replace(/_/g, ' ')}</span>}
                      {(t.authors || []).length > 0 && <span style={DETAIL_PILL}>{t.authors.join(' vs ')}</span>}
                    </div>
                  )}

                  {positions.map((p, pi) => (
                    <div key={pi} style={{ borderLeft: '3px solid rgba(217,122,106,0.5)', paddingLeft: 13, marginBottom: 16 }}>
                      <div style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.18em', textTransform: 'uppercase', color: GOLD, marginBottom: 6 }}>
                        {[p.author, p.work].filter(Boolean).join(' · ') || `Position ${pi + 1}`}
                      </div>
                      {p.summary && <p style={{ fontFamily: SERIF, fontSize: 15.5, lineHeight: 1.6, color: TEXT, margin: 0, whiteSpace: 'pre-wrap' }}>{p.summary}</p>}
                    </div>
                  ))}

                  {t.resolutionNote && (
                    <>
                      <div style={DETAIL_LABEL}>Why the conflict may be apparent</div>
                      <p style={{ fontFamily: SERIF, fontSize: 15.5, lineHeight: 1.6, color: TEXT, margin: '0 0 18px', whiteSpace: 'pre-wrap' }}>{t.resolutionNote}</p>
                    </>
                  )}

                  {t.livedStakes && (
                    <>
                      <div style={DETAIL_LABEL}>What it costs to live with</div>
                      <p style={{ fontFamily: SERIF, fontSize: 15.5, lineHeight: 1.62, color: TEXT, margin: '0 0 6px', whiteSpace: 'pre-wrap' }}>{t.livedStakes}</p>
                    </>
                  )}

                  {!t.statement && positions.length === 0 && (
                    <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 14.5, color: MUTED, margin: 0 }}>The full statement of this tension could not be read just now.</p>
                  )}
                </>
              );
            })()}

            {detail.kind === 'inquiry' && (() => {
              const q = detail.inquiry;
              return (
                <>
                  <h3 style={{ fontFamily: SERIF, fontWeight: 500, fontSize: 25, lineHeight: 1.18, color: IVORY, margin: '0 0 12px' }}>{q.question}</h3>

                  <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 12.5, lineHeight: 1.5, color: MUTED, margin: '0 0 16px', border: '1px solid rgba(201,168,76,0.16)', borderRadius: 8, padding: '9px 11px' }}>
                    A question the corpus raises but does not answer. The pursuit below is the corpus following its own question — conjecture it composed from its sources, reviewed by a human before appearing here. It is not a source text.
                  </p>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 18 }}>
                    {q.confidence && <span style={DETAIL_PILL}>{q.confidence}</span>}
                    <span style={DETAIL_PILL}>pursued across {q.authorCount} author{q.authorCount === 1 ? '' : 's'}</span>
                  </div>

                  {q.origin && (
                    <>
                      <div style={DETAIL_LABEL}>Where the question came from</div>
                      <p style={{ fontFamily: SERIF, fontSize: 15.5, lineHeight: 1.6, color: TEXT, margin: '0 0 18px', whiteSpace: 'pre-wrap' }}>{q.origin}</p>
                    </>
                  )}

                  {q.pursuit && (
                    <>
                      <div style={DETAIL_LABEL}>The pursuit</div>
                      <p style={{ fontFamily: SERIF, fontSize: 15.5, lineHeight: 1.62, color: TEXT, margin: '0 0 18px', whiteSpace: 'pre-wrap' }}>{q.pursuit}</p>
                    </>
                  )}

                  {q.whereCorpusRunsOut && (
                    <>
                      <div style={DETAIL_LABEL}>Where the corpus runs out</div>
                      <div style={{ background: 'rgba(201,168,76,0.05)', border: '1px solid rgba(201,168,76,0.2)', borderRadius: 10, padding: '12px 14px', marginBottom: 18, fontFamily: SERIF, fontStyle: 'italic', fontSize: 14.5, lineHeight: 1.55, color: TEXT, whiteSpace: 'pre-wrap' }}>{q.whereCorpusRunsOut}</div>
                    </>
                  )}

                  {(q.authors || []).length > 0 && (
                    <>
                      <div style={DETAIL_LABEL}>Seeded from</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {(q.authors || []).map(a => (
                          <span key={a} style={{ fontFamily: SERIF, fontSize: 13.5, color: IVORY, background: 'rgba(201,168,76,0.07)', border: '1px solid rgba(201,168,76,0.24)', borderRadius: 999, padding: '3px 11px' }}>{a}</span>
                        ))}
                      </div>
                    </>
                  )}

                  {!q.pursuit && !q.whereCorpusRunsOut && (
                    <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 14.5, color: MUTED, margin: 0 }}>The pursuit behind this question could not be read just now.</p>
                  )}
                </>
              );
            })()}

            {detail.kind === 'world' && (() => {
              const w = detail.world;
              return (
                <>
                  <h3 style={{ fontFamily: SERIF, fontWeight: 500, fontSize: 25, lineHeight: 1.18, color: IVORY, margin: '0 0 12px' }}>{w.dominantSignal}</h3>

                  <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 12.5, lineHeight: 1.5, color: MUTED, margin: '0 0 16px', border: '1px solid rgba(201,168,76,0.16)', borderRadius: 8, padding: '9px 11px' }}>
                    Once a week the corpus reads the outside world, takes the signal that matters most philosophically, and answers it from its own sources. The response below is the corpus speaking, reviewed by a human — not the words of any historical thinker.
                  </p>

                  {w.week && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 18 }}><span style={DETAIL_PILL}>week of {w.week}</span></div>}

                  {w.response && (
                    <>
                      <div style={DETAIL_LABEL}>What the corpus has to say</div>
                      <p style={{ fontFamily: SERIF, fontSize: 15.5, lineHeight: 1.62, color: TEXT, margin: '0 0 18px', whiteSpace: 'pre-wrap' }}>{w.response}</p>
                    </>
                  )}

                  {w.tension && (
                    <>
                      <div style={DETAIL_LABEL}>Where the world and the corpus pull apart</div>
                      <div style={{ background: 'rgba(217,154,106,0.06)', border: '1px solid rgba(217,154,106,0.28)', borderRadius: 10, padding: '12px 14px', marginBottom: 18, fontFamily: SERIF, fontStyle: 'italic', fontSize: 14.5, lineHeight: 1.55, color: TEXT, whiteSpace: 'pre-wrap' }}>{w.tension}</div>
                    </>
                  )}

                  {(w.signals || []).length > 0 && (
                    <>
                      <div style={DETAIL_LABEL}>Also in view this week</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 18 }}>
                        {(w.signals || []).map((sig, si) => (
                          <div key={si} style={{ borderLeft: '3px solid rgba(217,154,106,0.4)', paddingLeft: 11 }}>
                            <div style={{ fontFamily: SERIF, fontSize: 14.5, lineHeight: 1.45, color: IVORY }}>{sig.signal}</div>
                            {sig.category && <div style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.1em', textTransform: 'uppercase', color: MUTED, marginTop: 3 }}>{sig.category.replace(/_/g, ' ')}</div>}
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  {(w.authors || []).length > 0 && (
                    <>
                      <div style={DETAIL_LABEL}>Answered from</div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {(w.authors || []).map(a => (
                          <span key={a} style={{ fontFamily: SERIF, fontSize: 13.5, color: IVORY, background: 'rgba(201,168,76,0.07)', border: '1px solid rgba(201,168,76,0.24)', borderRadius: 999, padding: '3px 11px' }}>{a}</span>
                        ))}
                      </div>
                    </>
                  )}

                  {!w.response && !w.tension && (
                    <p style={{ fontFamily: SERIF, fontStyle: 'italic', fontSize: 14.5, color: MUTED, margin: 0 }}>The corpus&rsquo;s response could not be read just now.</p>
                  )}
                </>
              );
            })()}
          </div>
        </div>
      )}
    </main>
  );
}

// A comet crosses the canvas for each inquiry the corpus opened in the last
// 7 days, settling toward the sidebar where the OPEN INQUIRY cards live.
// Once per page session per inquiry (sessionStorage-guarded), max 3, staggered.
function Comets({ inquiries }: { inquiries: { id: string; created_at: string }[] }) {
  const [show, setShow] = useState<string[]>([]);
  useEffect(() => {
    if (!inquiries || inquiries.length === 0) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
    const due = inquiries
      .filter(i => i.created_at && new Date(i.created_at).getTime() > weekAgo)
      .filter(i => { try { return !sessionStorage.getItem(`lib-comet-${i.id}`); } catch { return true; } })
      .slice(0, 3);
    if (due.length === 0) return;
    for (const i of due) { try { sessionStorage.setItem(`lib-comet-${i.id}`, '1'); } catch { /* private mode */ } }
    setShow(due.map(i => i.id));
  }, [inquiries]);
  if (show.length === 0) return null;
  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 2, overflow: 'hidden' }}>
      {show.map((id, i) => (
        <span key={id} className="lib-comet" style={{
          ['--y0' as string]: `${12 + i * 9}%`,
          ['--y1' as string]: `${26 + i * 11}%`,
          animationDelay: `${0.8 + i * 2.6}s`,
        }} />
      ))}
    </div>
  );
}

function RecentCard({ tag, dot, text }: { tag: string; dot: string; text: string }) {
  return (
    <div style={{ background: 'rgba(201,168,76,0.04)', border: '1px solid rgba(201,168,76,0.16)', borderRadius: 12, padding: '16px 17px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 9 }}>
        <span style={{ width: 5, height: 5, borderRadius: '50%', background: dot }} />
        <span style={{ fontFamily: MONO, fontSize: 8.5, letterSpacing: '0.16em', textTransform: 'uppercase', color: GOLD }}>{tag}</span>
      </div>
      <p style={{ fontFamily: SERIF, fontSize: 16, lineHeight: 1.5, color: TEXT, margin: 0 }}>{text}</p>
    </div>
  );
}

/* ========================= ambient motes + CSS ========================= */
// Motes that drift only while the corpus dreams (Sun 23:30–Mon 03:00 UTC) —
// they are caused by the dreaming window, not decoration.
const DREAM_MOTES = [
  { l: '16%', t: '30%', s: 2, a: 'lib-drift-a', d: 34 },
  { l: '38%', t: '58%', s: 3, a: 'lib-drift-b', d: 40 },
  { l: '58%', t: '24%', s: 2, a: 'lib-drift-c', d: 37 },
  { l: '74%', t: '66%', s: 2, a: 'lib-drift-a', d: 42 },
  { l: '30%', t: '78%', s: 2, a: 'lib-drift-b', d: 38 },
  { l: '84%', t: '40%', s: 3, a: 'lib-drift-c', d: 36 },
];

const MOTES = [
  { l: '12%', t: '22%', s: 2, c: 'rgba(244,234,213,0.5)', a: 'lib-drift-a', d: 22, delay: 0 },
  { l: '28%', t: '64%', s: 3, c: 'rgba(201,168,76,0.45)', a: 'lib-drift-b', d: 28, delay: 0 },
  { l: '44%', t: '18%', s: 2, c: 'rgba(244,234,213,0.35)', a: 'lib-drift-c', d: 25, delay: 0 },
  { l: '62%', t: '74%', s: 2, c: 'rgba(244,234,213,0.4)', a: 'lib-drift-a', d: 30, delay: 2 },
  { l: '78%', t: '30%', s: 3, c: 'rgba(201,168,76,0.4)', a: 'lib-drift-b', d: 24, delay: 1 },
  { l: '88%', t: '58%', s: 2, c: 'rgba(244,234,213,0.3)', a: 'lib-drift-c', d: 27, delay: 3 },
  { l: '18%', t: '84%', s: 2, c: 'rgba(201,168,76,0.4)', a: 'lib-drift-a', d: 26, delay: 4 },
  { l: '54%', t: '46%', s: 2, c: 'rgba(244,234,213,0.35)', a: 'lib-drift-b', d: 32, delay: 2 },
  { l: '70%', t: '12%', s: 2, c: 'rgba(244,234,213,0.3)', a: 'lib-drift-a', d: 31, delay: 3 },
];

const LIB_CSS = `
@keyframes lib-drift-a { 0%{transform:translate(0,0)} 50%{transform:translate(26px,-34px)} 100%{transform:translate(0,0)} }
@keyframes lib-drift-b { 0%{transform:translate(0,0)} 50%{transform:translate(-30px,-20px)} 100%{transform:translate(0,0)} }
@keyframes lib-drift-c { 0%{transform:translate(0,0)} 50%{transform:translate(18px,28px)} 100%{transform:translate(0,0)} }
@keyframes lib-flicker { 0%,100%{opacity:1;box-shadow:0 0 14px 1px rgba(201,168,76,0.7)} 45%{opacity:0.78} 70%{opacity:1;box-shadow:0 0 18px 2px rgba(201,168,76,0.85)} }
@keyframes lib-marquee { 0%{transform:translateX(0)} 100%{transform:translateX(-50%)} }
@keyframes lib-pulse-dot { 0%,100%{opacity:1;box-shadow:0 0 0 0 rgba(201,168,76,0.5)} 50%{opacity:0.55;box-shadow:0 0 0 5px rgba(201,168,76,0)} }
@keyframes lib-star-pulse { 0%,100%{opacity:0.55;transform:scale(1)} 50%{opacity:1;transform:scale(1.18)} }
@keyframes lib-fade-in { 0%{transform:translateY(10px) scale(0.98);opacity:0} 100%{transform:translateY(0) scale(1);opacity:1} }
@keyframes lib-dots { 0%,60%,100%{opacity:0.2;transform:scale(0.8)} 30%{opacity:1;transform:scale(1)} }
@keyframes lib-surface { 0%{transform:translateY(14px);opacity:0} 100%{transform:translateY(0);opacity:1} }
.lib-fade > * { animation: lib-surface 0.6s cubic-bezier(.2,.8,.2,1) both; }
button { background: none; border: none; font: inherit; }
.lib-nav-btn:hover { color: #c9a84c !important; }
.lib-doorway:hover { border-color: #c9a84c !important; transform: translateY(-4px); transition: border-color .35s, transform .35s; }
.lib-card { transition: border-color .3s, transform .3s; }
.lib-card:hover { border-color: #c9a84c !important; transform: translateY(-3px); }
.lib-master:hover { border-color: rgba(201,168,76,0.4) !important; }
.lib-related:hover, .lib-readnext:hover { border-color: #c9a84c !important; background: rgba(201,168,76,0.1) !important; }
.lib-suggest:hover { background: rgba(201,168,76,0.13) !important; border-color: rgba(201,168,76,0.5) !important; color: #f4ead5 !important; }
.lib-debate-q:hover { background: rgba(201,168,76,0.12) !important; border-color: rgba(201,168,76,0.5) !important; }
.lib-discuss:hover { background: rgba(201,168,76,0.18) !important; }
.lib-back:hover { color: #c9a84c !important; }
.lib-sendbtn:hover { background: #e3c77a !important; }
.lib-page-btn:hover:not(:disabled) { background: rgba(201,168,76,0.16) !important; }
.lib-reset:hover span:nth-child(3) { color: #c9a84c; }

/* ---- responsive: phones & small tablets ---- */
.lib-mobile-only { display: none; }
.lib-drawer-scrim { display: none; }
/* observatory instruction line: one short sentence on phones */
.lib-obs-instr-mobile { display: none; }
@media (max-width: 760px) {
  .lib-mobile-only { display: flex !important; }

  /* topbar stacks: logo row over a centered nav row; live status hidden */
  .lib-topbar { flex-direction: column !important; height: auto !important; gap: 8px !important; padding: 10px 14px !important; align-items: stretch !important; }
  .lib-topbar .lib-reset { justify-content: center; }
  .lib-logo-sub { display: none !important; }
  .lib-nav { width: 100%; justify-content: center !important; flex-wrap: wrap; gap: 2px !important; }
  .lib-nav .lib-nav-btn { padding: 11px 8px !important; font-size: 10px !important; letter-spacing: 0.1em !important; }
  .lib-status { display: none !important; }

  /* atrium */
  .lib-atrium-pad { padding: 36px 18px 22px !important; }
  .lib-doorways { grid-template-columns: 1fr !important; gap: 14px !important; }

  /* reading room: reader stacks, related column flows below the text */
  .lib-reading-pad { padding: 30px 18px 50px !important; }
  .lib-reader-grid { grid-template-columns: 1fr !important; padding: 22px 18px 50px !important; gap: 24px !important; }
  .lib-reader-aside { position: static !important; }

  /* shared drawer backdrop */
  .lib-drawer-scrim { display: block; position: fixed; inset: 0; z-index: 39; background: rgba(4,8,18,0.62); backdrop-filter: blur(2px); }

  /* symposium: masters rail slides in from the left */
  .lib-masters-rail { position: fixed !important; top: 0; left: 0; bottom: 0; z-index: 40 !important; width: 82% !important; max-width: 290px !important; transform: translateX(-100%); transition: transform .3s ease; box-shadow: 0 0 40px rgba(0,0,0,0.6); }
  .lib-masters-rail.open { transform: translateX(0); }

  /* observatory: the room scrolls as a page; header stacks above a capped
     canvas (~60vh) so the dossier CTA below stays reachable */
  .lib-obs-room { display: block !important; overflow-y: auto !important; }
  .lib-obs-header { padding: 14px 16px 12px !important; }
  .lib-obs-header h1 { font-size: 22px !important; }
  .lib-obs-canvas { flex: none !important; height: 60vh !important; }
  .lib-obs-instr-desktop { display: none !important; }
  .lib-obs-instr-mobile { display: block !important; }

  /* observatory: dossier rises from the bottom as a sheet */
  .lib-obs-dossier { position: fixed !important; left: 0; right: 0; bottom: 0; width: auto !important; max-height: 80vh; z-index: 40 !important; border-left: none !important; border-top: 1px solid rgba(201,168,76,0.3) !important; border-radius: 18px 18px 0 0; transform: translateY(100%); transition: transform .3s ease; box-shadow: 0 -12px 44px rgba(0,0,0,0.6); }
  .lib-obs-dossier.open { transform: translateY(0); }

}
.lib-sky3d:active { cursor: grabbing; }
.lib-star3d:hover .lib-star-label { color: #f4ead5 !important; }

/* ---- circadian rhythm ---- */
/* Whole-canvas heartbeat: ~9s, barely perceptible by design — if it can be
   consciously noticed it is too strong. */
@keyframes lib-heartbeat-k { 0%,100% { filter: brightness(1); } 50% { filter: brightness(1.025); } }
.lib-heartbeat { animation: lib-heartbeat-k 9s ease-in-out infinite; }
/* Waking ripple: one soft radial wash per agent-window boundary. */
@keyframes lib-ripple-k {
  0% { opacity: 0; transform: scale(0.2); }
  30% { opacity: 0.5; }
  100% { opacity: 0; transform: scale(1.6); }
}
.lib-obs-ripple {
  background: radial-gradient(ellipse 60% 60% at 50% 50%, rgba(201,168,76,0.10), transparent 70%);
  animation: lib-ripple-k 2.2s ease-out both;
}
/* ---- event grammar ---- */
/* Comet: crosses the sky and settles toward the sidebar. One per fresh open
   inquiry, staggered, once per session. */
@keyframes lib-comet-k {
  0% { left: -4%; top: var(--y0, 14%); opacity: 0; }
  8% { opacity: 0.95; }
  82% { opacity: 0.75; }
  100% { left: 95%; top: var(--y1, 30%); opacity: 0; }
}
.lib-comet {
  position: absolute; width: 3px; height: 3px; border-radius: 50%;
  background: #f4ead5; box-shadow: 0 0 10px 2px rgba(227,199,122,0.9);
  animation: lib-comet-k 4.4s ease-in-out both;
}
.lib-comet::before {
  content: ''; position: absolute; right: 2px; top: 1px; width: 92px; height: 1.5px;
  background: linear-gradient(90deg, transparent, rgba(227,199,122,0.75));
  transform-origin: right center; transform: rotate(6deg);
}
/* Nebula birth: a newly-ingested voice condenses into its star over ~6s. */
@keyframes lib-nebula-k {
  0% { opacity: 0; transform: scale(2.8); filter: blur(16px); }
  25% { opacity: 0.55; }
  100% { opacity: 0; transform: scale(0.5); filter: blur(2px); }
}
.lib-nebula {
  background: radial-gradient(circle, rgba(227,199,122,0.5), rgba(122,148,201,0.28) 55%, transparent 78%);
  animation: lib-nebula-k 6s ease-out both;
}
/* Birth caption: fades in, holds quietly, lets go. */
@keyframes lib-birthcap-k { 0% { opacity: 0; } 6% { opacity: 0.85; } 82% { opacity: 0.85; } 100% { opacity: 0; } }
.lib-birth-caption { animation: lib-birthcap-k 16s ease both; }
/* Aurora: one brief wash over THE CORPUS IMAGINES when a dream was starred
   this week. */
@keyframes lib-aurora-k {
  0% { opacity: 0; transform: translateY(10px); }
  30% { opacity: 0.55; }
  100% { opacity: 0; transform: translateY(-8px); }
}
.lib-aurora {
  background: linear-gradient(115deg, rgba(122,201,168,0.18), rgba(154,122,217,0.20) 45%, rgba(201,168,76,0.14) 82%);
  filter: blur(7px);
  animation: lib-aurora-k 4.8s ease-out both;
}
@media (prefers-reduced-motion: reduce) {
  .lib-heartbeat { animation: none; }
  .lib-obs-ripple { display: none; }
  .lib-comet { display: none; }
  .lib-nebula { display: none; }
  .lib-aurora { display: none; }
}
`;
