// The Arete API, called from the phone. The glasses never talk to it.

export type CounselorSlug = 'marcus-aurelius' | 'epictetus' | 'library';

// ── the Library (public, read-only; no token) ──────────────────────────────

export interface ShelfBook {
  id: string;
  author: string;
  work: string;
  title: string;
  era?: string;
  tradition?: string;
  passages: number;
}

export interface BookPage {
  author: string;
  work: string;
  title: string;
  page: number;
  totalPages: number;
  body: string;
}

// ── the second brain (docs/second-brain.md) ────────────────────────────────

export interface Memory {
  id: string;
  kind: 'insight' | 'decision' | 'commitment' | 'question' | 'person' | 'fact' | 'feeling';
  text: string;
  quote: string;
  occurred_at: string;
  importance: number;
  sensitive: boolean;
  people: string[];
  due_at: string | null;
  status: 'open' | 'done' | null;
}

export async function startBrainSession(token: string, counselor: string): Promise<string> {
  const out = await call<{ id: string }>('/api/brain/sessions', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ counselor }),
  });
  return out.id;
}

export async function endBrainSession(token: string, id: string): Promise<void> {
  await call(`/api/brain/sessions/${encodeURIComponent(id)}/end`, token, { method: 'POST' });
}

/** Only ever the wearer's own words; the caller filters by speaker. */
export async function sendMyWords(token: string, sessionId: string, utterances: { text: string; spoken_at: string }[]): Promise<number> {
  const out = await call<{ stored: number }>('/api/brain/utterances', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ session_id: sessionId, utterances }),
  });
  return out.stored;
}

export async function listMemories(token: string, before?: string): Promise<Memory[]> {
  const q = new URLSearchParams({ limit: '50' });
  if (before) q.set('before', before);
  const out = await call<{ memories: Memory[] }>(`/api/brain/memories?${q}`, token, { method: 'GET' });
  return out.memories;
}

export async function brainStatus(token: string): Promise<{ memories: number; pending_utterances: number }> {
  return call('/api/brain/status', token, { method: 'GET' });
}

export async function deleteMemory(token: string, id: string): Promise<void> {
  await call(`/api/brain/memories/${encodeURIComponent(id)}`, token, { method: 'DELETE' });
}

export async function deleteSpan(token: string, from: Date, to: Date): Promise<void> {
  const q = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });
  await call(`/api/brain/memories?${q}`, token, { method: 'DELETE' });
}

export async function deleteEverything(token: string): Promise<void> {
  await call('/api/brain/all', token, { method: 'DELETE' });
}

export async function shelf(): Promise<ShelfBook[]> {
  const res = await fetch(`${BASE}/api/library/texts`);
  if (!res.ok) throw new ApiError(res.status, 'shelf_failed');
  const data = await res.json();
  return (data.texts || []) as ShelfBook[];
}

export async function bookPage(author: string, work: string, page: number): Promise<BookPage> {
  const q = new URLSearchParams({ author, work, page: String(page) });
  const res = await fetch(`${BASE}/api/library/text?${q}`);
  if (!res.ok) throw new ApiError(res.status, 'page_failed');
  return (await res.json()) as BookPage;
}

/** A passage of the corpus. */
export interface CorpusCitation {
  type?: undefined;
  n: number;
  author: string;
  work: string;
  section: string | null;
  text_type: string;
  source_url: string | null;
  excerpt: string;
}

/** Something from the wearer's own second brain: a memory, or their recent words. */
export interface RecallCitation {
  type: 'memory' | 'words';
  kind: string | null;
  text: string;
  quote: string;
  at: string;
}

export type Citation = CorpusCitation | RecallCitation;

export interface LensAnswer {
  /** false: the sources don't answer, and the lines say so. */
  answered: boolean;
  lines: string[];
  citations: Citation[];
}

const BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? '';

export class ApiError extends Error {
  constructor(public status: number, public code: string) {
    super(`${status} ${code}`);
  }
}

async function call<T>(path: string, token: string, init: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body.error || 'request_failed');
  return body as T;
}

export async function transcribe(token: string, pcm: Uint8Array): Promise<string> {
  const out = await call<{ text: string }>('/api/g2/transcribe', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: new Blob([pcm as BlobPart]),
  });
  return out.text || '';
}

export async function ask(token: string, question: string, counselor: CounselorSlug): Promise<LensAnswer> {
  const out = await call<LensAnswer>('/api/g2/ask', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, counselor }),
  });
  return { answered: !!out.answered, lines: out.lines || [], citations: out.citations || [] };
}

/** memory: the wearer keeps a second brain, so a chime-in may connect their (non-private) memories. */
export async function chime(
  token: string,
  transcript: string,
  counselor: CounselorSlug,
  memory = false
): Promise<LensAnswer | null> {
  const out = await call<{ chime: boolean; lines?: string[]; citations?: Citation[] }>('/api/g2/chime', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript, counselor, memory }),
  });
  return out.chime ? { answered: true, lines: out.lines || [], citations: out.citations || [] } : null;
}

/** Ask the wearer's own memory; answered only from their memories and recent words. */
export async function askMemory(token: string, question: string): Promise<LensAnswer> {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const out = await call<LensAnswer>('/api/brain/ask', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, tz }),
  });
  return { answered: !!out.answered, lines: out.lines || [], citations: out.citations || [] };
}
