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

export interface Citation {
  n: number;
  author: string;
  work: string;
  section: string | null;
  text_type: string;
  source_url: string | null;
  excerpt: string;
}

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

export async function chime(
  token: string,
  transcript: string,
  counselor: CounselorSlug
): Promise<LensAnswer | null> {
  const out = await call<{ chime: boolean; lines?: string[]; citations?: Citation[] }>('/api/g2/chime', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript, counselor }),
  });
  return out.chime ? { answered: true, lines: out.lines || [], citations: out.citations || [] } : null;
}
