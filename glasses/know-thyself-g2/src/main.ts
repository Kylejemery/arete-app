// Know Thyself for the Even Realities G2.
//
// Runs in the Even app's WebView on the phone. The phone holds the sign-in,
// buffers the microphone, calls the Arete API and keeps the sources; the
// lens shows a status line, a numbered cabinet choice, or a three-line
// answer.
//
// Ask:     hold (or tap) → speak → release (or tap) → "1 Aurelius / 2 Epictetus"
//          → pick → answer, or "The sources don't answer this."
// Listen:  double-tap → pick a counselor → the room is transcribed in
//          utterances; when the conversation touches something the
//          counselor's texts speak to, a short grounded line appears.
//          Saying a counselor's name ("Epictetus, ...") asks him directly.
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
import { addressedTo, isQuestion } from './address';
import { Recorder, Segmenter, type Speaker, type Utterance } from './audio';
import { ApiError, ask, chime, transcribe, type Citation, type CounselorSlug, type LensAnswer } from './api';
import { HOME_MENU_ID, Lens } from './lens';

type Counselor = { slug: CounselorSlug; label: string };
const COUNSELORS: Counselor[] = [
  { slug: 'marcus-aurelius', label: 'Aurelius' },
  { slug: 'epictetus', label: 'Epictetus' },
];
const bySlug = (s: CounselorSlug) => COUNSELORS.find(c => c.slug === s) ?? COUNSELORS[0];

const CHIME_GAP_MS = 45_000;      // unasked interruptions: at most one per 45 s
const CHIME_MIN_NEW_WORDS = 8;    // and only after the room has said something new
const CHIME_SHOW_MS = 20_000;
const TRANSCRIPT_WINDOW_MS = 150_000;
const ADDRESS_WAIT_MS = 10_000;   // "Epictetus." … then the question
const ADDRESS_MIN_WORDS = 3;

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
  | { kind: 'listening'; counselor: Counselor };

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
  mode = { kind: 'home' };
  await lens.home(!!token);
  if (note) setStatus(note);
}

/** Leave whatever is happening and go home: stops the mic, drops pending work. */
async function goHome(): Promise<void> {
  if (chimeTimer) clearTimeout(chimeTimer);
  chimeTimer = null;
  pendingAddress = null;
  if (mode.kind === 'listening') {
    segmenter.flush();
    transcript = [];
    $('consent').hidden = true;
  }
  if (mode.kind === 'recording') recorder.take();
  await mic(false);
  await toHome('Home.');
}

// ── ask ────────────────────────────────────────────────────────────────────

async function startRecording(): Promise<void> {
  if (!token) return;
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
    await lens.choice(question, COUNSELORS.map(c => c.label));
  } catch (err) {
    if (my === epoch) await toHome(explain(err));
  }
}

async function answerWith(question: string, c: Counselor): Promise<void> {
  const my = epoch;
  mode = { kind: 'busy' };
  await lens.status(`Consulting ${c.label}…`);
  try {
    const a = await ask(token!, question, c.slug);
    if (my !== epoch) return;
    mode = { kind: 'answer' };
    await lens.answer(a.lines, a.answered, question);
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
  await lens.listening(c.label);
  await mic(true);
  $('consent').hidden = false;
  setStatus(`Listening with ${c.label}. Say "${c.label}, …" to ask him directly. Transcripts stay on this phone and are not saved.`);
}

function backToListening(): void {
  if (chimeTimer) clearTimeout(chimeTimer);
  chimeTimer = setTimeout(() => {
    chimeTimer = null;
    if (mode.kind === 'listening') void lens.listening(mode.counselor.label, lastHeard);
  }, CHIME_SHOW_MS);
}

/** Redraw the listening screen with what was just heard, unless an answer is up. */
function showHeard(text: string): void {
  lastHeard = text;
  setStatus(`Heard: ${text}`);
  if (!chimeTimer && mode.kind === 'listening') void lens.listening(mode.counselor.label, text);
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

async function answerAddressed(question: string, c: Counselor): Promise<void> {
  if (mode.kind !== 'listening') return;
  const my = epoch;
  const label = mode.counselor.label;
  await lens.status(`Consulting ${c.label}…`);
  let a: LensAnswer;
  try {
    a = await ask(token!, question, c.slug);
  } catch (err) {
    setStatus(explain(err));
    if (my === epoch && mode.kind === 'listening') await lens.listening(label, lastHeard);
    return;
  }
  if (my !== epoch || mode.kind !== 'listening') return;
  lastChimeAt = Date.now();
  wordsSinceCheck = 0;
  await lens.chime(a.lines, question);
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
    const a = await chime(token!, text, c.slug);
    if (!a || my !== epoch || mode.kind !== 'listening') return;
    lastChimeAt = Date.now();
    await lens.chime(a.lines);
    logEntry(`Chimed in: “…${transcript[transcript.length - 1]?.text.slice(-90) ?? ''}”`, c.label, a);
    backToListening();
  } catch (err) {
    setStatus(explain(err));
  } finally {
    chimeInFlight = false;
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

  const t = eventTypeOf(e);
  if (t === undefined) return;
  if (t === OsEventTypeList.FOREGROUND_EXIT_EVENT || t === OsEventTypeList.SYSTEM_EXIT_EVENT || t === OsEventTypeList.ABNORMAL_EXIT_EVENT) {
    if (mode.kind === 'listening' || mode.kind === 'recording') await goHome();
    else await mic(false);
    return;
  }
  if (!token) return;

  // Double-tap is "home" everywhere except home itself, where it starts listening.
  if (t === OsEventTypeList.DOUBLE_CLICK_EVENT && mode.kind !== 'home') return goHome();

  switch (mode.kind) {
    case 'home':
      if (t === OsEventTypeList.LONG_PRESS_EVENT || t === OsEventTypeList.CLICK_EVENT) return startRecording();
      if (t === OsEventTypeList.DOUBLE_CLICK_EVENT) {
        mode = { kind: 'choosing', purpose: 'listen' };
        return lens.choice('Listen with which counselor?', COUNSELORS.map(c => c.label));
      }
      return;
    case 'answer':
      if (t === OsEventTypeList.CLICK_EVENT) return toHome();
      if (t === OsEventTypeList.LONG_PRESS_EVENT) return startRecording();
      return;
    case 'recording':
      if (t === OsEventTypeList.LONG_PRESS_RELEASE_EVENT || t === OsEventTypeList.CLICK_EVENT) return stopRecording();
      return;
    case 'choosing': {
      if (t !== OsEventTypeList.CLICK_EVENT || !e.listEvent) return;
      const i = e.listEvent.currentSelectItemIndex ?? 0;
      const c = COUNSELORS[i] ?? COUNSELORS[0];
      return mode.purpose === 'ask' ? answerWith(mode.question, c) : startListening(c);
    }
    case 'listening':
      if (t === OsEventTypeList.CLICK_EVENT) {
        if (chimeTimer) clearTimeout(chimeTimer);
        chimeTimer = null;
        return lens.listening(mode.counselor.label, lastHeard);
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

  if (bridge) bridge.onEvenHubEvent(ev => void onEvent(ev));
  await lens.home(!!token);
  setStatus(token ? 'Ready.' : 'Sign in to begin.');
}

void main();
