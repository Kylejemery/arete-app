'use client';

import { useState, type MouseEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { BookNote } from '@/lib/bookNotes';
import { requestPassageQuestion, seedPassageIntoCabinet, withQuestion } from '@/lib/keptPassages';

const MONO = 'var(--font-mono, monospace)';
const SERIF = 'var(--font-serif, Georgia, serif)';

// Passage to keep: the Cabinet's one question on a kept quote. With a
// question, it shows the question and who asks it, and Answer in the Cabinet
// puts it into the Cabinet thread and opens the Cabinet with the cursor in
// the box. Without one, Ask the Cabinet makes it (one model call, stored on
// the note). Used on the Focus card, in the keep panel and on the book page.
// Mobile twin: components/PassageQuestionBlock.tsx.
export default function PassageQuestionBlock({
  note,
  onUpdated,
}: {
  note: BookNote;
  onUpdated?: (note: BookNote) => void;
}) {
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const ask = async (e: MouseEvent) => {
    e.stopPropagation();
    if (asking) return;
    setAsking(true);
    setFailed(null);
    const q = await requestPassageQuestion(note.id);
    setAsking(false);
    if (!q) {
      setFailed("The Cabinet couldn't ask just now. Try again in a moment.");
      return;
    }
    onUpdated?.(withQuestion(note, q));
  };

  const { opening, answer: openCabinet } = useAnswerInCabinet(note, () =>
    setFailed("The Cabinet couldn't open just now. Try again in a moment."),
  );
  const answer = (e: MouseEvent) => {
    e.stopPropagation();
    setFailed(null);
    void openCabinet();
  };

  const error = failed ? (
    <p className="text-[11px]" style={{ fontFamily: MONO, color: '#f87171' }}>{failed}</p>
  ) : null;

  if (!note.question) {
    return (
      <div className="mt-3 flex flex-col gap-2" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
        {asking ? (
          <p className="text-[13px] italic" style={{ fontFamily: SERIF, color: '#9aa0a6' }}>Your Cabinet is reading it…</p>
        ) : (
          <button
            onClick={ask}
            className="self-start rounded-full px-3 py-1.5 text-[10px] tracking-[1.2px] uppercase font-semibold transition-opacity hover:opacity-80"
            style={{ fontFamily: MONO, color: '#c9a84c', border: '1px solid rgba(201,168,76,0.5)' }}
          >
            Ask the Cabinet
          </button>
        )}
        {error}
      </div>
    );
  }

  return (
    <div className="mt-3 flex flex-col gap-2" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
      <p className="text-[14px] leading-relaxed" style={{ fontFamily: SERIF, color: '#e6eef8' }}>{note.question}</p>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[10px] tracking-[1.2px] uppercase" style={{ fontFamily: MONO, color: 'rgba(201,168,76,0.75)' }}>
          {note.question_counselor_name || 'Your Cabinet'}
        </span>
        <button
          onClick={answer}
          disabled={opening}
          className="px-4 py-2 rounded-full text-[10px] tracking-[1.4px] uppercase font-semibold disabled:opacity-60"
          style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724', fontFamily: MONO }}
        >
          {opening ? 'Opening…' : 'Answer in the Cabinet'}
        </button>
      </div>
      {error}
    </div>
  );
}

/** Answer in the Cabinet: puts the question into the Cabinet thread as the
 *  member who asked it, then opens the Cabinet with the cursor in the box.
 *  Shared by the block above and the board card below. */
function useAnswerInCabinet(note: BookNote, onFail: () => void) {
  const router = useRouter();
  const [opening, setOpening] = useState(false);
  const answer = async () => {
    if (opening) return;
    setOpening(true);
    const ok = await seedPassageIntoCabinet(note);
    if (!ok) {
      setOpening(false);
      onFail();
      return;
    }
    router.push('/cabinet?focus=1');
  };
  return { opening, answer };
}

/**
 * The Cabinet's question on a kept passage, sized for a card on the notes
 * board (components/BookBoard.tsx): the question in two lines, then who asks
 * it and Answer. The board card is a fixed size, so the whole question shows
 * on hover and in the book page's list view. The button is a real button, so
 * the board neither drags the card nor opens the note when it is pressed.
 */
export function BoardPassageQuestion({ note, linkCount = 0, linkTitles, above }: {
  note: BookNote;
  /** Connections from this note, shown as a count when the card has no room for their pills. */
  linkCount?: number;
  linkTitles?: string;
  /** A line at the foot of the card above who asks (All notes puts the book's name there). */
  above?: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const { opening, answer } = useAnswerInCabinet(note, () => setFailed(true));
  if (!note.question) return null;
  return (
    <>
      <p
        className="mt-1.5 text-[12px] leading-snug"
        style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', fontFamily: SERIF, color: '#e6eef8' }}
        title={note.question}
      >
        {note.question}
      </p>
      <div className="mt-auto" />
      {above}
      <div className="pt-1 flex items-center gap-2 min-w-0">
        <span
          className="flex-1 min-w-0 truncate text-[9px] tracking-[1.2px] uppercase"
          style={{ fontFamily: MONO, color: failed ? '#f87171' : 'rgba(201,168,76,0.75)' }}
        >
          {failed ? "Couldn't open. Try again." : note.question_counselor_name || 'Your Cabinet'}
        </span>
        {linkCount > 0 && (
          <span className="shrink-0 text-[10px]" style={{ fontFamily: MONO, color: '#c9a84c' }} title={linkTitles}>
            ↳ {linkCount}
          </span>
        )}
        <button
          onClick={e => { e.stopPropagation(); setFailed(false); void answer(); }}
          disabled={opening}
          className="shrink-0 px-2.5 py-1 rounded-full text-[9px] tracking-[1.2px] uppercase font-semibold disabled:opacity-60 transition-opacity hover:opacity-85"
          style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724', fontFamily: MONO }}
          title={`Answer ${note.question_counselor_name || 'your Cabinet'} in the Cabinet`}
        >
          {opening ? 'Opening…' : 'Answer'}
        </button>
      </div>
    </>
  );
}
