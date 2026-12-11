'use client';

// Share the quiz from its result screen. Only the public quiz link is ever
// shared; the person's answers never leave the browser. The line about the
// result (score, band, weakest discipline) is offered as text the person can
// edit before posting: the phone share sheet and X take it prefilled,
// LinkedIn takes a link only, so its button copies the line first.

import { useEffect, useState } from 'react';
import { DISCIPLINE_LABEL } from '@/lib/stoic-week/questions';
import type { Score } from '@/lib/stoic-week/scoring';

export const PUBLIC_URL = 'https://academy.pursuearete.com/stoic-week';
const TITLE = 'How Stoic is your week?';

export function shareLine(score: Score): string {
  const where = score.weakest
    ? `My weakest discipline is ${DISCIPLINE_LABEL[score.weakest].toLowerCase()}.`
    : 'I came out even across all three disciplines.';
  return `I took "${TITLE}" and scored ${score.overall}, ${score.band}. ${where} Eighteen everyday scenes, scored against Epictetus's three disciplines.`;
}

function linkedInHref(): string {
  return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(PUBLIC_URL)}`;
}

function xHref(text: string): string {
  return `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(PUBLIC_URL)}`;
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

const pill =
  'inline-flex items-center border border-academy-border bg-academy-card px-4 py-2 text-sm text-academy-text ' +
  'hover:border-academy-gold/60 hover:text-academy-gold transition-colors rounded-sm';

export default function ShareQuiz({ score, className = '' }: { score: Score; className?: string }) {
  const text = shareLine(score);
  const [canNative, setCanNative] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  // navigator.share exists on phones and some desktop browsers; checked after
  // mount so the server render and the first client render agree.
  useEffect(() => { setCanNative(typeof navigator !== 'undefined' && typeof navigator.share === 'function'); }, []);

  const flash = (msg: string) => {
    setNote(msg);
    window.setTimeout(() => setNote(null), 4000);
  };

  const nativeShare = async () => {
    try {
      await navigator.share({ title: TITLE, text, url: PUBLIC_URL });
    } catch { /* closed the share sheet */ }
  };

  // LinkedIn's share page takes only the link, so put the line on the
  // clipboard on the way out; the person pastes it above the link card. The
  // copy starts inside the click, before the new tab takes focus.
  const copyForLinkedIn = () => {
    copy(text).then((ok) => { if (ok) flash('Your line is copied. Paste it into the LinkedIn post above the link.'); });
  };

  const copyLink = async () => {
    if (await copy(PUBLIC_URL)) flash('Link copied.');
    else flash(`Copy this link: ${PUBLIC_URL}`);
  };

  return (
    <div className={`bg-academy-card border border-academy-border rounded-sm p-5 ${className}`}>
      <p className="text-academy-gold text-[11px] font-semibold uppercase tracking-[0.2em] mb-2">Share the quiz</p>
      <p className="text-sm text-academy-text/90 leading-relaxed mb-1">
        Send it to someone who would take it. Only the link is shared, never your answers.
      </p>
      <p className="text-sm text-academy-muted italic leading-relaxed mb-4">&ldquo;{text}&rdquo;</p>
      <div className="flex flex-wrap gap-3">
        {canNative && (
          <button onClick={nativeShare} className={pill}>Share</button>
        )}
        <a href={linkedInHref()} target="_blank" rel="noopener noreferrer" onClick={copyForLinkedIn} className={pill}>LinkedIn</a>
        <a href={xHref(text)} target="_blank" rel="noopener noreferrer" className={pill}>X</a>
        <button onClick={copyLink} className={pill}>Copy link</button>
      </div>
      <p className="text-xs text-academy-muted mt-3 min-h-[1rem]" aria-live="polite">{note ?? ''}</p>
    </div>
  );
}
