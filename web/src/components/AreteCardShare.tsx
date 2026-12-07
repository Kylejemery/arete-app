'use client';

import { useEffect, useState } from 'react';
import type { CardSquare } from '@/lib/areteCard';
import { renderAreteCardImage } from '@/lib/areteCardImage';

const GOLD = '#c9a84c';
const MONO = 'var(--font-mono, monospace)';
const SERIF = 'var(--font-serif, Georgia, serif)';

/**
 * The share sheet for the Arete card: a preview of the image, a choice
 * between showing the goals or the squares only, and Download (always) and
 * Share (where the browser can share files, mostly phones). Nothing is
 * uploaded; the image is made in the browser.
 */
export default function AreteCardShare({
  squares,
  year,
  onClose,
}: {
  squares: CardSquare[];
  year: number;
  onClose: () => void;
}) {
  const [showGoals, setShowGoals] = useState(true);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canShare, setCanShare] = useState(false);

  const filename = `arete-card-${year}.png`;

  useEffect(() => {
    let cancelled = false;
    let made: string | null = null;
    setError(null);
    renderAreteCardImage(squares, year, { showGoals })
      .then(b => {
        if (cancelled) return;
        made = URL.createObjectURL(b);
        setBlob(b);
        setUrl(made);
        try {
          const file = new File([b], filename, { type: 'image/png' });
          setCanShare(typeof navigator !== 'undefined' && !!navigator.canShare?.({ files: [file] }));
        } catch {
          setCanShare(false);
        }
      })
      .catch(e => {
        console.error('arete card image error:', e);
        if (!cancelled) setError('Could not make the image. Try again.');
      });
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [squares, year, showGoals, filename]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const download = () => {
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const share = async () => {
    if (!blob) return;
    try {
      const file = new File([blob], filename, { type: 'image/png' });
      await navigator.share({ files: [file], title: `My ${year} Arete card` });
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') {
        console.error('arete card share error:', e);
        setError('Sharing did not work here. Download the image instead.');
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.7)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl p-4"
        style={{ background: '#16213e', border: '1px solid rgba(201,168,76,0.25)' }}
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Share your Arete card"
      >
        <div
          className="text-[10px] tracking-[1.8px] uppercase mb-3"
          style={{ fontFamily: MONO, color: GOLD }}
        >
          Share your {year} card
        </div>

        <div
          className="w-full rounded-xl overflow-hidden flex items-center justify-center"
          style={{ aspectRatio: '4 / 5', background: 'rgba(255,255,255,0.03)' }}
        >
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={`Your ${year} Arete card`} className="w-full h-full object-contain" />
          ) : (
            <span className="text-[11px] tracking-[1px] uppercase" style={{ fontFamily: MONO, color: '#9aa0a6' }}>
              {error ? '' : 'Making the image…'}
            </span>
          )}
        </div>

        <div
          className="inline-flex rounded-xl overflow-hidden mt-3"
          style={{ border: '1px solid rgba(201,168,76,0.35)' }}
        >
          {[
            { goals: true, label: 'Show goals' },
            { goals: false, label: 'Squares only' },
          ].map(opt => (
            <button
              key={opt.label}
              onClick={() => setShowGoals(opt.goals)}
              className="px-3 py-1.5 text-[10px] tracking-[1px] uppercase"
              style={{
                fontFamily: MONO,
                fontWeight: 700,
                background: showGoals === opt.goals ? GOLD : 'transparent',
                color: showGoals === opt.goals ? '#0f1724' : GOLD,
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="text-[12px] mt-2" style={{ fontFamily: SERIF, color: '#9aa0a6' }}>
          {showGoals
            ? 'The image shows your goals as written. Your name is not on it.'
            : 'The image shows which squares are done, without the goals.'}
        </p>

        {error && <p className="text-[12px] mt-2" style={{ color: '#f87171' }}>{error}</p>}

        <div className="flex items-center gap-2 mt-4">
          <button onClick={onClose} className="px-2 py-2 text-[13px]" style={{ color: '#888' }}>
            Close
          </button>
          <div className="flex-1" />
          <button
            onClick={download}
            disabled={!url}
            className="px-4 py-2 rounded-lg text-[13px] font-semibold disabled:opacity-40"
            style={canShare
              ? { color: GOLD, border: '1px solid rgba(201,168,76,0.5)' }
              : { background: GOLD, color: '#0f1724' }}
          >
            Download
          </button>
          {canShare && (
            <button
              onClick={share}
              disabled={!blob}
              className="px-4 py-2 rounded-lg text-[13px] font-semibold disabled:opacity-40"
              style={{ background: GOLD, color: '#0f1724' }}
            >
              Share
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
