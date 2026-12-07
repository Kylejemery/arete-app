// Passage to keep (Focus), web side. Mirror of lib/keptPassages.ts in the mobile app.
//
// A kept passage is a quote note in book_notes. Right after it is kept, one
// member of the reader's Cabinet asks one question about it (one model call,
// on the server, stored on the note). "Answer in the Cabinet" puts that
// question, with the passage, into the Cabinet thread as that member's
// message, so the reader's reply lands under it.
import { supabase } from './supabase';
import { addBookNote, type BookNote } from './bookNotes';
import { appendMessages } from './threadService';
import { logEvent } from './events';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:3000';

export interface PassageQuestion {
  question: string;
  counselorId: string;
  counselorName: string;
  questionAt: string;
}

/** Keeps the passage as a quote note on the book. Null when the save failed. */
export async function keepPassage(
  book: { key: string; title: string; author: string | null },
  body: string,
  page: number | null,
): Promise<BookNote | null> {
  const saved = await addBookNote(book, { kind: 'quote', body: body.trim(), page });
  if (saved) logEvent('passage_kept', { has_page: page != null });
  return saved;
}

/**
 * Asks the Cabinet one question about a kept passage. The server returns the
 * stored question when the note already has one, so asking twice costs
 * nothing. Null when the question could not be made.
 */
export async function requestPassageQuestion(noteId: string): Promise<PassageQuestion | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return null;
    const res = await fetch(`${API_BASE_URL}/api/book-notes/${encodeURIComponent(noteId)}/question`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: '{}',
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (typeof data?.question !== 'string' || !data.question.trim()) return null;
    return data as PassageQuestion;
  } catch (e) {
    console.warn('[keptPassages] question request failed:', (e as Error)?.message);
    return null;
  }
}

/** The note with its question attached, for updating a list in place. */
export function withQuestion(note: BookNote, q: PassageQuestion): BookNote {
  return {
    ...note,
    question: q.question,
    question_counselor_id: q.counselorId,
    question_counselor_name: q.counselorName,
    question_at: q.questionAt,
  };
}

/** The newest quote note, the one Focus shows under Currently Reading. */
export function latestKeptPassage(notes: BookNote[]): BookNote | null {
  let best: BookNote | null = null;
  for (const n of notes) {
    if (n.kind !== 'quote' || !n.body?.trim()) continue;
    if (!best || n.created_at > best.created_at) best = n;
  }
  return best;
}

const PASSAGE_IN_CABINET_CHARS = 600;

/** The Cabinet message: where the passage is from, the passage, the question. */
export function passageCabinetMessage(note: BookNote, question: string): string {
  const body = note.body.trim();
  const passage = body.length > PASSAGE_IN_CABINET_CHARS
    ? `${body.slice(0, PASSAGE_IN_CABINET_CHARS).trimEnd()}…`
    : body;
  const where = `${note.book_title}${note.page != null ? `, page ${note.page}` : ''}`;
  return `You kept this from ${where}:\n\n"${passage}"\n\n${question}`;
}

// "Answer in the Cabinet": the question becomes the newest counselor message
// in the Cabinet thread, so the reply lands under it.
export async function seedPassageIntoCabinet(note: BookNote): Promise<boolean> {
  if (!note.question || !note.question_counselor_id) return false;
  logEvent('passage_question_answered', { counselor: note.question_counselor_id });
  try {
    await appendMessages('cabinet', [
      {
        role: 'assistant',
        content: passageCabinetMessage(note, note.question),
        timestamp: Date.now(),
        counselorId: note.question_counselor_id,
        counselorName: note.question_counselor_name ?? undefined,
      },
    ]);
    return true;
  } catch (e) {
    console.warn('[keptPassages] seed failed:', (e as Error)?.message);
    return false;
  }
}
