// Know Thyself for the Even Realities G2.
//
// Runs in the Even app's WebView on the phone. The phone holds the sign-in,
// buffers the microphone, calls the Arete API and keeps the sources; the
// lens shows a status line, a numbered choice, an answer a page at a time,
// or a page of a Library book.
//
// Ask:     hold (or tap) → speak → release (or tap) → "1 Aurelius / 2 Epictetus
//          / 3 Library" → pick → answer (tap for more), or "The sources don't
//          answer this."
// Listen:  double-tap → pick → the room is transcribed in utterances; any
//          question is answered at the pause, a name ("Epictetus, ...") asks
//          him directly, and otherwise a short grounded line appears when the
//          conversation touches what the texts speak to.
// Read:    pick any book from the Library on the phone, or "Continue
//          reading" in the glasses menu; tap for the next page, hold for the
//          previous one. Your place is remembered.
// Home:    double-tap from any screen but home, or Home in the glasses menu.

import {
  AudioInputSource,
  AudioSpeakerRole,
  type EvenAppBridge,
  type EvenHubEvent,
  OsEventTypeList,
  waitForEvenAppBridge,
} from '@evenrealities/even_hub_sdk';
import { createClient, type SupportedStorage } from '@supabase/supabase-js';
import { addressedTo, isQuestion, memoryQuestion } from './address';
import { Recorder, Segmenter, type Speaker, type Utterance } from './audio';
import {
  ApiError,
  ask,
  askMemory,
  bookPage,
  brainStatus,
  chime,
  deleteEverything,
  deleteMemory,
  deleteSpan,
  endBrainSession,
  listMemories,
  sendMyWords,
  startBrainSession,
  shelf,
  transcribe,
  type Citation,
  type CounselorSlug,
  type LensAnswer,
  type Memory,
  type ShelfBook,
} from './api';
import {
  ANSWER_ROWS,
  CONTINUE_READING_MENU_ID,
  HOME_MENU_ID,
  Lens,
  READ_ROWS,
  answerRows,
  bookRows,
  pageCount,
  pageOf,
} from './lens';

type Counselor = { slug: CounselorSlug; label: string };
const COUNSELORS: Counselor[] = [
  { slug: 'marcus-aurelius', label: 'Aurelius' },
  { slug: 'epictetus', label: 'Epictetus' },
  { slug: 'library', label: 'Library' },
];
const bySlug = (s: CounselorSlug) => COUNSELORS.find(c => c.slug === s) ?? COUNSELORS[0];

// Second brain, phase 2: ask mode offers the wearer's own memory as a fourth
// choice. It is not a counselor and never appears in the listen-mode list.
const MEMORY_CHOICE = { label: 'Memory' } as const;
const ASK_CHOICES = [...COUNSELORS.map(c => c.label), MEMORY_CHOICE.label];

const CHIME_GAP_MS = 45_000;      // unasked interruptions: at most one per 45 s
const CHIME_MIN_NEW_WORDS = 8;    // and only after the room has said something new
const CHIME_SHOW_MS = 20_000;     // an answer page stays up this long in listen mode
const TRANSCRIPT_WINDOW_MS = 150_000;
const ADDRESS_WAIT_MS = 10_000;   // "Epictetus." … then the question
const ADDRESS_MIN_WORDS = 3;
const READING_KEY = 'g2.reading';
const BRAIN_KEY = 'g2.brain';
const BRAIN_FLUSH_MS = 60_000;    // send the wearer's words about once a minute
const BRAIN_FLUSH_AT = 12;        // or sooner, once this many utterances wait
const SHELF_SHOWN = 40;

// ── bridge & storage ───────────────────────────────────────────────────────

async function getBridge(): Promise<EvenAppBridge | null> {
  // In a desktop browser there is no host; the phone UI still works there.
  return Promise.race([
    waitForEvenAppBridge().catch(() => null),
    new Promise<null>(r => setTimeout(() => r(null), 3000)),
  ]);
}

function storageFor(bridge: EvenAppBridge | null): SupportedStorage {
  if (!bridge) return window.localStorage;
  return {
    getItem: async k => (await bridge.getLocalStorage(k)) || null,
    setItem: async (k, v) => { await bridge.setLocalStorage(k, v); },
    removeItem: async k => { await bridge.setLocalStorage(k, ''); },
  };
}

// ── state ──────────────────────────────────────────────────────────────────

type Mode =
  | { kind: 'home' }
  | { kind: 'recording' }
  | { kind: 'busy' }
  | { kind: 'choosing'; purpose: 'ask'; question: string }
  | { kind: 'choosing'; purpose: 'listen' }
  | { kind: 'answer' }
  | { kind: 'listening'; counselor: Counselor }
  | { kind: 'reading' };

let mode: Mode = { kind: 'home' };
let bridge: EvenAppBridge | null = null;
let lens: Lens;
let token: string | null = null;
let micOn = false;

// Bumped every time the wearer goes home. An answer that arrives for an
// older epoch is dropped, so going home always sticks.
let epoch = 0;

const recorder = new Recorder(30);
let segmenter = new Segmenter();
let transcript: { at: number; speaker: Speaker; text: string }[] = [];
let wordsSinceCheck = 0;
let lastChimeAt = 0;
let chimeInFlight = false;
let chimeTimer: ReturnType<typeof setTimeout> | null = null;
let utteranceQueue: Promise<void> = Promise.resolve();
let pendingAddress: { counselor: Counselor; until: number } | null = null;
let lastHeard = '';

// Second brain (docs/second-brain.md). When on, listen mode is Brain mode:
// the wearer's own utterances (speaker role 'self' only) are kept as a
// session and turned into memories on the server. Nobody else's words are
// ever sent.
let brainOn = false;
let brainSession: string | null = null;
let brainBuffer: { text: string; spoken_at: string }[] = [];
let brainTimer: ReturnType<typeof setInterval> | null = null;
let brainStats = { mine: 0, total: 0, stored: 0 };

/** The answer on the lens, paged ANSWER_ROWS rows at a time. */
let shown: { rows: string[]; page: number; question?: string; answered: boolean } | null = null;

/** The book open on the lens: one Library folio, paged READ_ROWS rows at a time. */
type Place = { author: string; work: string; title: string; folio: number; lensPage: number };
let reading: (Place & { folios: number; rows: string[] }) | null = null;

async function mic(on: boolean): Promise<void> {
  if (!bridge || micOn === on) return;
  micOn = on;
  await bridge.audioControl(on, AudioInputSource.Glasses);
}

// ── phone UI ───────────────────────────────────────────────────────────────

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function setStatus(s: string): void {
  $('state').textContent = s;
}

function logEntry(title: string, counselor: string | null, a: LensAnswer): void {
  const li = document.createElement('li');
  const h = document.createElement('div');
  h.className = 'q';
  h.textContent = title;
  const meta = document.createElement('div');
  meta.className = 'meta';
  meta.textContent = [counselor, new Date().toLocaleTimeString()].filter(Boolean).join(' · ');
  const lensText = document.createElement('pre');
  lensText.className = a.answered ? 'lens' : 'lens none';
  lensText.textContent = a.lines.join('\n');
  li.append(h, meta, lensText);
  if (a.citations.length) li.append(citationList(a.citations));
  $('log').prepend(li);
}

function citationList(cs: Citation[]): HTMLElement {
  const ol = document.createElement('ol');
  ol.className = 'cites';
  for (const c of cs) {
    const item = document.createElement('li');
    const where = document.createElement('div');
    where.className = 'where';
    if (c.type) {
      // From the wearer's own second brain, never the corpus.
      const when = new Date(c.at);
      where.textContent = `${c.type === 'memory' ? `Your memory${c.kind ? ` (${c.kind})` : ''}` : 'Your words'}, ${when.toLocaleDateString()} ${when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = 'you';
      where.append(' ', tag);
      const ex = document.createElement('blockquote');
      ex.textContent = c.type === 'memory' ? `${c.text} “${c.quote}”` : `“${c.quote}”`;
      item.append(where, ex);
      ol.append(item);
      continue;
    }
    const label = [c.author, c.work, c.section].filter(Boolean).join(', ');
    if (c.source_url) {
      const a = document.createElement('a');
      a.href = c.source_url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = label;
      where.append(a);
    } else {
      where.textContent = label;
    }
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = c.text_type === 'primary' ? 'primary' : 'secondary';
    where.append(' ', tag);
    const ex = document.createElement('blockquote');
    ex.textContent = `${c.excerpt}${c.excerpt.length >= 280 ? '…' : ''}`;
    item.append(where, ex);
    ol.append(item);
  }
  return ol;
}

function explain(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return 'Signed out. Sign in on your phone.';
    if (err.status === 429) return 'Daily limit reached.';
    if (err.code === 'transcription_unavailable') return 'Transcription is not set up on the server.';
  }
  return 'Could not reach Arete.';
}

// ── home ───────────────────────────────────────────────────────────────────

async function toHome(note?: string): Promise<void> {
  epoch++;
  shown = null;
  mode = { kind: 'home' };
  await lens.home(!!token);
  if (note) setStatus(note);
}

/** Stop whatever is running (mic, listen mode, pending answers) without drawing. */
async function stopActivity(): Promise<void> {
  epoch++;
  if (chimeTimer) clearTimeout(chimeTimer);
  chimeTimer = null;
  pendingAddress = null;
  shown = null;
  if (mode.kind === 'listening') {
    segmenter.flush();
    transcript = [];
    $('consent').hidden = true;
    await endBrain();
  }
  if (mode.kind === 'recording') recorder.take();
  await mic(false);
}

async function goHome(): Promise<void> {
  await stopActivity();
  await toHome('Home.');
}

// ── answers on the lens ────────────────────────────────────────────────────

function renderShown(): Promise<void> {
  const s = shown!;
  return lens.answer(pageOf(s.rows, s.page, ANSWER_ROWS), s.answered, s.question, s.page, pageCount(s.rows.length, ANSWER_ROWS));
}

function showAnswer(a: LensAnswer, question?: string): Promise<void> {
  shown = { rows: answerRows(a.lines), page: 0, question, answered: a.answered };
  return renderShown();
}

/** Turn to the next page of the answer on the lens; false when it was the last. */
function nextAnswerPage(): boolean {
  if (!shown || (shown.page + 1) * ANSWER_ROWS >= shown.rows.length) return false;
  shown.page++;
  void renderShown();
  return true;
}

// ── ask ────────────────────────────────────────────────────────────────────

async function startRecording(): Promise<void> {
  if (!token) return;
  shown = null;
  mode = { kind: 'recording' };
  recorder.take();
  await lens.recording();
  await mic(true);
  setStatus('Recording your question… (double-tap to cancel)');
}

async function stopRecording(): Promise<void> {
  if (mode.kind !== 'recording') return;
  const my = epoch;
  await mic(false);
  mode = { kind: 'busy' };
  const pcm = recorder.take();
  if (pcm.length < 16000) {          // under half a second
    await toHome('Too short. Hold, speak, release.');
    return;
  }
  await lens.status('Hearing…');
  try {
    const question = await transcribe(token!, pcm);
    if (my !== epoch) return;
    if (!question) {
      await toHome("Didn't catch that.");
      return;
    }
    mode = { kind: 'choosing', purpose: 'ask', question };
    setStatus(`Heard: ${question}`);
    await lens.choice(question, ASK_CHOICES);
  } catch (err) {
    if (my === epoch) await toHome(explain(err));
  }
}

/** Ask mode, choice "Memory": answered only from the wearer's own memories and recent words. */
async function answerFromMemory(question: string): Promise<void> {
  const my = epoch;
  mode = { kind: 'busy' };
  await lens.status('Searching your memory…');
  try {
    const a = await askMemory(token!, question);
    if (my !== epoch) return;
    mode = { kind: 'answer' };
    await showAnswer(a, question);
    logEntry(question, 'Your memory', a);
    setStatus(a.answered ? 'Answered from your memory.' : 'Nothing in your memory about that yet.');
  } catch (err) {
    if (my === epoch) await toHome(explain(err));
  }
}

async function answerWith(question: string, c: Counselor): Promise<void> {
  const my = epoch;
  mode = { kind: 'busy' };
  await lens.status(`Consulting ${c.label === 'Library' ? 'the Library' : c.label}…`);
  try {
    const a = await ask(token!, question, c.slug);
    if (my !== epoch) return;
    mode = { kind: 'answer' };
    await showAnswer(a, question);
    logEntry(question, c.label, a);
    setStatus(a.answered ? 'Answered from the sources.' : "The sources don't answer this.");
  } catch (err) {
    if (my === epoch) await toHome(explain(err));
  }
}

// ── listen ─────────────────────────────────────────────────────────────────

async function startListening(c: Counselor): Promise<void> {
  mode = { kind: 'listening', counselor: c };
  segmenter = new Segmenter();
  transcript = [];
  wordsSinceCheck = 0;
  lastChimeAt = 0;
  pendingAddress = null;
  lastHeard = '';
  shown = null;
  if (brainOn) await beginBrain(c);
  await lens.listening(listenLabel());
  await mic(true);
  $('consent').hidden = false;
  setStatus(`Listening with ${c.label}. Ask anything, then pause. Transcripts stay on this phone and are not saved.`);
}

/** Keep the answer up for a while, then return to the listening screen. */
function backToListening(): void {
  if (chimeTimer) clearTimeout(chimeTimer);
  chimeTimer = setTimeout(() => {
    chimeTimer = null;
    shown = null;
    if (mode.kind === 'listening') void lens.listening(listenLabel(), lastHeard);
  }, CHIME_SHOW_MS);
}

/** Redraw the listening screen with what was just heard, unless an answer is up. */
function showHeard(text: string): void {
  lastHeard = text;
  setStatus(`Heard: ${text}`);
  if (!chimeTimer && mode.kind === 'listening') void lens.listening(listenLabel(), text);
}

function onUtterance(u: Utterance): void {
  // Serialise: transcribe in order so the transcript keeps the room's order.
  utteranceQueue = utteranceQueue.then(async () => {
    if (mode.kind !== 'listening' || !token) return;
    const my = epoch;
    try {
      const text = await transcribe(token, u.pcm);
      if (!text || my !== epoch || mode.kind !== 'listening') return;
      const now = Date.now();
      keepIfMine(text, u.speaker, now);

      // A question about the wearer's own past goes to their memory.
      const mq = memoryQuestion(text);
      if (mq) {
        pendingAddress = null;
        await answerAddressed(mq, MEMORY_CHOICE);
        return;
      }

      // Spoken to by name: answer now, whatever the chime pacing says.
      const addr = addressedTo(text);
      if (addr) {
        const c = bySlug(addr.counselor);
        if (addr.rest.split(/\s+/).filter(Boolean).length >= ADDRESS_MIN_WORDS) {
          await answerAddressed(addr.rest, c);
        } else {
          pendingAddress = { counselor: c, until: now + ADDRESS_WAIT_MS };
          setStatus(`${c.label} is listening for your question…`);
        }
        return;
      }
      if (pendingAddress && now <= pendingAddress.until) {
        const c = pendingAddress.counselor;
        pendingAddress = null;
        await answerAddressed(text, c);
        return;
      }
      pendingAddress = null;

      // Any question gets an answer at the pause, name or not.
      if (isQuestion(text)) {
        await answerAddressed(text, mode.counselor);
        return;
      }

      showHeard(text);
      transcript.push({ at: now, speaker: u.speaker, text });
      transcript = transcript.filter(t => now - t.at <= TRANSCRIPT_WINDOW_MS);
      wordsSinceCheck += text.split(/\s+/).filter(Boolean).length;
      await maybeChime();
    } catch (err) {
      setStatus(explain(err));
    }
  });
}

async function answerAddressed(question: string, c: Counselor | typeof MEMORY_CHOICE): Promise<void> {
  if (mode.kind !== 'listening') return;
  const my = epoch;
  const label = listenLabel();
  const fromMemory = c === MEMORY_CHOICE;
  await lens.status(fromMemory ? 'Searching your memory…' : `Consulting ${c.label === 'Library' ? 'the Library' : c.label}…`);
  let a: LensAnswer;
  try {
    a = fromMemory ? await askMemory(token!, question) : await ask(token!, question, (c as Counselor).slug);
  } catch (err) {
    setStatus(explain(err));
    if (my === epoch && mode.kind === 'listening') await lens.listening(label, lastHeard);
    return;
  }
  if (my !== epoch || mode.kind !== 'listening') return;
  lastChimeAt = Date.now();
  wordsSinceCheck = 0;
  await showAnswer(a, question);
  logEntry(question, c.label, a);
  backToListening();
}

async function maybeChime(): Promise<void> {
  if (mode.kind !== 'listening' || chimeInFlight) return;
  if (Date.now() - lastChimeAt < CHIME_GAP_MS || wordsSinceCheck < CHIME_MIN_NEW_WORDS) return;
  const c = mode.counselor;
  const my = epoch;
  chimeInFlight = true;
  wordsSinceCheck = 0;
  try {
    const text = transcript
      .map(t => `[${t.speaker === 'me' ? 'me' : t.speaker === 'other' ? 'other' : 'speaker'}] ${t.text}`)
      .join('\n');
    const a = await chime(token!, text, c.slug, brainOn);
    if (!a || my !== epoch || mode.kind !== 'listening') return;
    lastChimeAt = Date.now();
    await showAnswer(a);
    logEntry(`Chimed in: “…${transcript[transcript.length - 1]?.text.slice(-90) ?? ''}”`, c.label, a);
    backToListening();
  } catch (err) {
    setStatus(explain(err));
  } finally {
    chimeInFlight = false;
  }
}

// ── second brain ───────────────────────────────────────────────────────────

function listenLabel(): string {
  const c = mode.kind === 'listening' ? mode.counselor.label : '';
  return brainOn ? `◉ brain on  ·  ${c}` : c;
}

async function beginBrain(c: Counselor): Promise<void> {
  if (!token || brainSession) return;
  try {
    brainSession = await startBrainSession(token, c.slug);
    brainBuffer = [];
    brainStats = { mine: 0, total: 0, stored: 0 };
    if (brainTimer) clearInterval(brainTimer);
    brainTimer = setInterval(() => void flushBrain(), BRAIN_FLUSH_MS);
    renderBrainStats();
  } catch (err) {
    setStatus(`Brain mode could not start: ${explain(err)}`);
  }
}

async function flushBrain(): Promise<void> {
  if (!token || !brainSession || !brainBuffer.length) return;
  const batch = brainBuffer;
  brainBuffer = [];
  try {
    brainStats.stored += await sendMyWords(token, brainSession, batch);
    renderBrainStats();
  } catch (err) {
    // Keep the words for the next try unless the session is gone.
    if (!(err instanceof ApiError && (err.status === 404 || err.status === 409))) brainBuffer = [...batch, ...brainBuffer].slice(-200);
    setStatus(`Could not save to your second brain: ${explain(err)}`);
  }
}

async function endBrain(): Promise<void> {
  if (brainTimer) clearInterval(brainTimer);
  brainTimer = null;
  if (!brainSession) return;
  await flushBrain();
  const id = brainSession;
  brainSession = null;
  if (token) await endBrainSession(token, id).catch(() => undefined);
  setTimeout(() => void loadMemories(), 15_000); // the last extraction runs after the session ends
}

/** Keep the wearer's own words; everything else stays on the phone, briefly. */
function keepIfMine(text: string, speaker: Speaker, at: number): void {
  if (!brainOn || !brainSession) return;
  brainStats.total++;
  if (speaker !== 'me') {
    renderBrainStats();
    return;
  }
  brainStats.mine++;
  brainBuffer.push({ text, spoken_at: new Date(at).toISOString() });
  renderBrainStats();
  if (brainBuffer.length >= BRAIN_FLUSH_AT) void flushBrain();
}

function renderBrainStats(): void {
  const el = $('brainstats');
  if (!brainOn) {
    el.textContent = 'Off. Your words are not kept.';
    return;
  }
  el.textContent = brainSession
    ? `On. This session: ${brainStats.mine} of ${brainStats.total} utterances heard as yours, ${brainStats.stored} saved.`
    : 'On. Starts the next time you listen (double-tap on the glasses).';
}

async function setBrain(on: boolean): Promise<void> {
  brainOn = on;
  try { window.localStorage.setItem(BRAIN_KEY, on ? '1' : '0'); } catch { /* private mode */ }
  if (bridge) await bridge.setLocalStorage(BRAIN_KEY, on ? '1' : '0');
  if (mode.kind === 'listening') {
    if (on) await beginBrain(mode.counselor);
    else await endBrain();
    await lens.listening(listenLabel(), lastHeard);
  }
  renderBrainStats();
}

const KIND_LABEL: Record<Memory['kind'], string> = {
  insight: 'insight', decision: 'decision', commitment: 'to do', question: 'question',
  person: 'person', fact: 'fact', feeling: 'feeling',
};

let memories: Memory[] = [];

function renderMemories(): void {
  const list = $('memories');
  list.replaceChildren();
  for (const m of memories) {
    const li = document.createElement('li');
    const head = document.createElement('div');
    head.className = 'meta';
    const when = new Date(m.occurred_at);
    head.textContent = `${KIND_LABEL[m.kind]}${m.sensitive ? ' · private' : ''} · ${when.toLocaleDateString()} ${when.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
    const text = document.createElement('div');
    text.className = 'q';
    text.textContent = m.text;
    const quote = document.createElement('blockquote');
    quote.textContent = `“${m.quote}”`;
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'small';
    del.textContent = 'Delete';
    del.addEventListener('click', async () => {
      if (!token) return;
      await deleteMemory(token, m.id);
      memories = memories.filter(x => x.id !== m.id);
      renderMemories();
    });
    li.append(head, text, quote, del);
    list.append(li);
  }
  $('memcount').textContent = memories.length ? '' : 'No memories yet. Turn on the second brain and talk with the glasses listening.';
}

async function loadMemories(): Promise<void> {
  if (!token) return;
  try {
    memories = await listMemories(token);
    renderMemories();
    const s = await brainStatus(token);
    $('memcount').textContent = `${s.memories} memor${s.memories === 1 ? 'y' : 'ies'}${s.pending_utterances ? `; ${s.pending_utterances} utterances waiting to be read` : ''}.`;
  } catch (err) {
    $('memcount').textContent = `Could not load memories: ${explain(err)}`;
  }
}

async function deleteToday(): Promise<void> {
  if (!token || !window.confirm('Delete everything kept today: memories and your words? This cannot be undone.')) return;
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  await deleteSpan(token, from, new Date(from.getTime() + 24 * 3600_000));
  await loadMemories();
}

async function deleteAllBrain(): Promise<void> {
  if (!token || !window.confirm('Delete every memory and every saved word, for good? This cannot be undone.')) return;
  await endBrain();
  await deleteEverything(token);
  await loadMemories();
}

// ── read ───────────────────────────────────────────────────────────────────

async function savePlace(p: Place): Promise<void> {
  const v = JSON.stringify(p);
  try { window.localStorage.setItem(READING_KEY, v); } catch { /* private mode */ }
  if (bridge) await bridge.setLocalStorage(READING_KEY, v);
}

async function loadPlace(): Promise<Place | null> {
  let raw: string | null = null;
  if (bridge) raw = (await bridge.getLocalStorage(READING_KEY)) || null;
  if (!raw) {
    try { raw = window.localStorage.getItem(READING_KEY); } catch { /* private mode */ }
  }
  try {
    const p = raw ? (JSON.parse(raw) as Place) : null;
    return p && p.author && p.work ? p : null;
  } catch {
    return null;
  }
}

/** Open a book at a folio (a Library page of about 30 passages) and a lens page within it. */
async function openBook(author: string, work: string, title: string, folio = 0, lensPage: number | 'last' = 0): Promise<void> {
  await stopActivity();
  const my = epoch;
  mode = { kind: 'busy' };
  await lens.status(`Opening ${title}…`);
  try {
    const p = await bookPage(author, work, folio);
    if (my !== epoch) return;
    const rows = bookRows(p.body || '');
    const pages = pageCount(rows.length, READ_ROWS);
    const at = lensPage === 'last' ? pages - 1 : Math.min(Math.max(0, lensPage), pages - 1);
    reading = { author, work, title: p.title || title, folio: p.page, folios: p.totalPages, rows, lensPage: at };
    mode = { kind: 'reading' };
    await renderReading();
  } catch {
    if (my === epoch) await toHome(`Could not open ${title}.`);
  }
}

function renderReading(): Promise<void> {
  const r = reading!;
  const pages = pageCount(r.rows.length, READ_ROWS);
  void savePlace({ author: r.author, work: r.work, title: r.title, folio: r.folio, lensPage: r.lensPage });
  setStatus(`Reading ${r.title} (${r.author}), folio ${r.folio + 1} of ${r.folios}, page ${r.lensPage + 1} of ${pages}.`);
  return lens.reading(r.title, pageOf(r.rows, r.lensPage, READ_ROWS), `${r.folio + 1}/${r.folios} · ${r.lensPage + 1}/${pages}`);
}

async function turnPage(delta: 1 | -1): Promise<void> {
  const r = reading;
  if (!r) return;
  const next = r.lensPage + delta;
  if (next >= 0 && next < pageCount(r.rows.length, READ_ROWS)) {
    r.lensPage = next;
    return renderReading();
  }
  if (delta > 0 && r.folio + 1 < r.folios) return openBook(r.author, r.work, r.title, r.folio + 1, 0);
  if (delta < 0 && r.folio > 0) return openBook(r.author, r.work, r.title, r.folio - 1, 'last');
  setStatus(delta > 0 ? `The end of ${r.title}.` : `The beginning of ${r.title}.`);
}

async function continueReading(): Promise<void> {
  const p = reading ?? (await loadPlace());
  if (!p) {
    await stopActivity();
    mode = { kind: 'answer' };
    await lens.status('Choose a book under Library on your phone.');
    setStatus('Choose a book under Library to read it on the glasses.');
    return;
  }
  await openBook(p.author, p.work, p.title, p.folio, p.lensPage);
}

let books: ShelfBook[] = [];

function renderShelf(): void {
  const q = $<HTMLInputElement>('libsearch').value.trim().toLowerCase();
  const list = $('shelf');
  list.replaceChildren();
  const hits = books.filter(b => !q || `${b.title} ${b.author} ${b.work}`.toLowerCase().includes(q));
  for (const b of hits.slice(0, SHELF_SHOWN)) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'book';
    const title = document.createElement('span');
    title.className = 'title';
    title.textContent = b.title;
    const who = document.createElement('span');
    who.className = 'meta';
    who.textContent = ` ${b.author}`;
    btn.append(title, who);
    btn.addEventListener('click', () => void openBook(b.author, b.work, b.title));
    li.append(btn);
    list.append(li);
  }
  $('shelfcount').textContent = hits.length > SHELF_SHOWN
    ? `${hits.length} books; showing ${SHELF_SHOWN}. Search to narrow.`
    : `${hits.length} book${hits.length === 1 ? '' : 's'}.`;
}

async function loadShelf(): Promise<void> {
  try {
    books = await shelf();
    renderShelf();
  } catch {
    $('shelfcount').textContent = 'The Library could not be reached.';
  }
}

// ── input ──────────────────────────────────────────────────────────────────

function eventTypeOf(e: EvenHubEvent): OsEventTypeList | undefined {
  const raw = e.listEvent?.eventType ?? e.textEvent?.eventType ?? e.sysEvent?.eventType;
  const t = OsEventTypeList.fromJson(raw);
  // Protobuf drops a zero enum, and CLICK_EVENT is 0: a list or text event
  // with no type is a click.
  if (t === undefined && (e.listEvent || e.textEvent)) return OsEventTypeList.CLICK_EVENT;
  return t;
}

function speakerOf(role: AudioSpeakerRole | undefined): Speaker {
  if (role === AudioSpeakerRole.Self) return 'me';
  if (role === AudioSpeakerRole.Other) return 'other';
  return 'unknown';
}

async function onEvent(e: EvenHubEvent): Promise<void> {
  if (e.audioEvent) {
    const frame = e.audioEvent.audioPcm;
    if (mode.kind === 'recording') recorder.push(frame);
    else if (mode.kind === 'listening') {
      const u = segmenter.push(frame, speakerOf(e.audioEvent.speakerRole));
      if (u) onUtterance(u);
    }
    return;
  }

  if (e.menuItemClickEvent?.itemID === HOME_MENU_ID) return goHome();
  if (e.menuItemClickEvent?.itemID === CONTINUE_READING_MENU_ID) return continueReading();

  const t = eventTypeOf(e);
  if (t === undefined) return;
  if (t === OsEventTypeList.FOREGROUND_EXIT_EVENT || t === OsEventTypeList.SYSTEM_EXIT_EVENT || t === OsEventTypeList.ABNORMAL_EXIT_EVENT) {
    // Brain mode is meant to run all day: leaving the foreground does not stop it.
    if (mode.kind === 'listening' && brainOn) return;
    if (mode.kind === 'listening' || mode.kind === 'recording') await goHome();
    else await mic(false);
    return;
  }

  // Double-tap is "home" everywhere except home itself, where it starts listening.
  if (t === OsEventTypeList.DOUBLE_CLICK_EVENT && mode.kind !== 'home') return goHome();

  // Reading needs no sign-in: the Library is public.
  if (mode.kind === 'reading') {
    if (t === OsEventTypeList.CLICK_EVENT || t === OsEventTypeList.SCROLL_BOTTOM_EVENT) return turnPage(1);
    if (t === OsEventTypeList.LONG_PRESS_EVENT || t === OsEventTypeList.SCROLL_TOP_EVENT) return turnPage(-1);
    return;
  }
  if (!token) return;

  switch (mode.kind) {
    case 'home':
      if (t === OsEventTypeList.LONG_PRESS_EVENT || t === OsEventTypeList.CLICK_EVENT) return startRecording();
      if (t === OsEventTypeList.DOUBLE_CLICK_EVENT) {
        mode = { kind: 'choosing', purpose: 'listen' };
        return lens.choice('Listen with which counselor?', COUNSELORS.map(c => c.label));
      }
      return;
    case 'answer':
      if (t === OsEventTypeList.CLICK_EVENT) {
        if (!nextAnswerPage()) return toHome();
        return;
      }
      if (t === OsEventTypeList.LONG_PRESS_EVENT) return startRecording();
      return;
    case 'recording':
      if (t === OsEventTypeList.LONG_PRESS_RELEASE_EVENT || t === OsEventTypeList.CLICK_EVENT) return stopRecording();
      return;
    case 'choosing': {
      if (t !== OsEventTypeList.CLICK_EVENT || !e.listEvent) return;
      const i = e.listEvent.currentSelectItemIndex ?? 0;
      if (mode.purpose === 'ask' && i === COUNSELORS.length) return answerFromMemory(mode.question);
      const c = COUNSELORS[i] ?? COUNSELORS[0];
      return mode.purpose === 'ask' ? answerWith(mode.question, c) : startListening(c);
    }
    case 'listening':
      if (t === OsEventTypeList.CLICK_EVENT) {
        // An answer is up: tap turns its page, and after the last page dismisses it.
        if (chimeTimer && nextAnswerPage()) {
          backToListening();
          return;
        }
        if (chimeTimer) clearTimeout(chimeTimer);
        chimeTimer = null;
        shown = null;
        return lens.listening(listenLabel(), lastHeard);
      }
      return;
    case 'busy':
      return;
  }
}

// ── boot ───────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  bridge = await getBridge();
  lens = new Lens(bridge);
  $('host').textContent = bridge ? 'Connected to the Even app.' : 'No Even app host: phone UI only.';

  const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
    auth: { storage: storageFor(bridge), persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });

  const render = (email: string | null) => {
    $('signin').hidden = !!email;
    $('signed').hidden = !email;
    $('who').textContent = email ?? '';
  };

  supabase.auth.onAuthStateChange((_evt, session) => {
    token = session?.access_token ?? null;
    render(session?.user?.email ?? null);
    if (mode.kind === 'home') void lens.home(!!token);
  });
  const { data } = await supabase.auth.getSession();
  token = data.session?.access_token ?? null;
  render(data.session?.user?.email ?? null);

  $<HTMLFormElement>('signin').addEventListener('submit', async ev => {
    ev.preventDefault();
    const email = $<HTMLInputElement>('email').value.trim();
    const password = $<HTMLInputElement>('password').value;
    setStatus('Signing in…');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    $<HTMLInputElement>('password').value = '';
    setStatus(error ? error.message : 'Signed in.');
  });
  $('signout').addEventListener('click', async () => {
    await goHome();
    await supabase.auth.signOut();
  });
  $('gohome').addEventListener('click', () => void goHome());
  $('continue').addEventListener('click', () => void continueReading());
  $<HTMLInputElement>('libsearch').addEventListener('input', renderShelf);

  if (bridge) bridge.onEvenHubEvent(ev => void onEvent(ev));
  await lens.home(!!token);
  setStatus(token ? 'Ready.' : 'Sign in to begin.');
  void loadShelf();

  let saved: string | null = null;
  if (bridge) saved = (await bridge.getLocalStorage(BRAIN_KEY)) || null;
  if (!saved) { try { saved = window.localStorage.getItem(BRAIN_KEY); } catch { /* private mode */ } }
  brainOn = saved === '1';
  const toggle = $<HTMLInputElement>('brainon');
  toggle.checked = brainOn;
  toggle.addEventListener('change', () => void setBrain(toggle.checked));
  $('memrefresh').addEventListener('click', () => void loadMemories());
  $('deltoday').addEventListener('click', () => void deleteToday());
  $('delall').addEventListener('click', () => void deleteAllBrain());
  renderBrainStats();
  void loadMemories();
}

void main();
