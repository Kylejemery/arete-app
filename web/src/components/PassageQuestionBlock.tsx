'use client';

import { useState, type MouseEvent } from 'react';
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
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [opening, setOpening] = useState(false);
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

  const answer = async (e: MouseEvent) => {
    e.stopPropagation();
    if (opening) return;
    setOpening(true);
    const ok = await seedPassageIntoCabinet(note);
    if (!ok) {
      setOpening(false);
      setFailed("The Cabinet couldn't open just now. Try again in a moment.");
      return;
    }
    router.push('/cabinet?focus=1');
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
