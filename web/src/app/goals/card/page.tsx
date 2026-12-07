'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import ChapterRule from '@/components/ChapterRule';
import AreteCardShare from '@/components/AreteCardShare';
import {
  ARETE_LETTERS,
  CARD_SIZE,
  CENTER,
  DEFAULT_CENTER_TEXT,
  MAX_GOAL_LENGTH,
  blankSquare,
  cardProgress,
  defaultCardYear,
  getCard,
  isMarked,
  saveSquare,
  squareLabel,
  type CardSquare,
} from '@/lib/areteCard';

/**
 * The Arete card: a year's goals on a 5 by 5 card with A R E T E across the
 * top, opened from the Goals page. Click a square to write a goal or mark it
 * done. The center starts free ("Live according to nature"); it can be
 * rewritten, or made a 25th goal. A full row, column or diagonal is an
 * "Arete!", and the whole card is the year's big win. The phone twin is
 * app/arete-card.tsx.
 */

const GOLD = '#c9a84c';
const MONO = 'var(--font-mono, monospace)';
const SERIF = 'var(--font-serif, Georgia, serif)';

function blankCard(): CardSquare[] {
  return Array.from({ length: CARD_SIZE * CARD_SIZE }, (_, i) => blankSquare(i));
}

function AreteCardPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [year, setYear] = useState<number>(() => {
    const y = Number(searchParams.get('year'));
    return Number.isInteger(y) && y > 2000 && y < 2100 ? y : defaultCardYear();
  });
  const [userId, setUserId] = useState<string | null>(null);
  const [squares, setSquares] = useState<CardSquare[]>(blankCard);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<CardSquare | null>(null);
  const [draft, setDraft] = useState('');
  const [draftFree, setDraftFree] = useState(false);
  const [cheer, setCheer] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const cheerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async (y: number) => {
    setLoading(true);
    setError(null);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace('/login'); return; }
      setUserId(user.id);
      setSquares(await getCard(user.id, y));
    } catch (e) {
      console.error('arete card load error:', e);
      setError('Could not load your card. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { load(year); }, [year, load]);
  useEffect(() => () => { if (cheerTimer.current) clearTimeout(cheerTimer.current); }, []);

  const progress = useMemo(() => cardProgress(squares), [squares]);

  const showCheer = (text: string) => {
    setCheer(text);
    if (cheerTimer.current) clearTimeout(cheerTimer.current);
    cheerTimer.current = setTimeout(() => setCheer(null), 3500);
  };

  // Save one square, optimistically, and cheer when it finishes a line or the card.
  const commit = async (next: CardSquare) => {
    if (!userId) return;
    const before = cardProgress(squares);
    const nextSquares = squares.map(s => (s.position === next.position ? next : s));
    const after = cardProgress(nextSquares);
    const prev = squares;
    setSquares(nextSquares);
    setError(null);
    if (after.full && !before.full) showCheer('Full card. A whole year of arete.');
    else if (after.lines.length > before.lines.length) showCheer('Arete!');
    try {
      await saveSquare(userId, year, next);
    } catch (e) {
      console.error('arete card save error:', e);
      setSquares(prev);
      setError('That change did not save. Try again.');
    }
  };

  const openSquare = (s: CardSquare) => {
    setEditing(s);
    setDraft(s.body);
    setDraftFree(s.is_free);
  };

  const closeEditor = () => {
    setEditing(null);
    setDraft('');
  };

  const saveEditor = (markDone?: boolean) => {
    if (!editing) return;
    const body = draft.trim();
    const isFree = editing.position === CENTER && draftFree;
    let completed_at = editing.completed_at;
    if (isFree) completed_at = null;
    else if (markDone === true) completed_at = completed_at ?? new Date().toISOString();
    else if (markDone === false) completed_at = null;
    if (!body) completed_at = null;
    const next: CardSquare = {
      position: editing.position,
      body: isFree && !body ? DEFAULT_CENTER_TEXT : body,
      is_free: isFree,
      completed_at,
    };
    closeEditor();
    void commit(next);
  };

  // Quick toggle from the grid: shift-click (or the check button) marks a written square.
  const toggleDone = (s: CardSquare) => {
    if (s.is_free || !s.body.trim()) { openSquare(s); return; }
    void commit({ ...s, completed_at: s.completed_at ? null : new Date().toISOString() });
  };

  useEffect(() => {
    if (!editing) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setEditing(null); setDraft(''); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing]);

  const editingIsCenter = editing?.position === CENTER;
  const editingDone = !!editing?.completed_at;

  return (
    <div className="min-h-screen pb-12">
      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="px-5 pt-3 pb-5 flex items-start justify-between gap-4 max-w-3xl">
        <div>
          <Link
            href="/goals"
            className="text-[10px] tracking-[1.8px] uppercase"
            style={{ fontFamily: MONO, color: '#9aa0a6' }}
          >
            ← Goals
          </Link>
          <div
            className="text-[10px] tracking-[1.8px] uppercase mt-3 mb-1"
            style={{ fontFamily: MONO, color: GOLD }}
          >
            {year} · The Arete card
          </div>
          <h1
            className="text-[32px] font-medium leading-none tracking-tight"
            style={{ fontFamily: SERIF, color: '#e6eef8' }}
          >
            A year of <em style={{ color: GOLD }}>excellence.</em>
          </h1>
          <p className="text-[14px] mt-3 max-w-xl" style={{ fontFamily: SERIF, color: '#9aa0a6' }}>
            Write a goal in each square and mark it when it is done. Five in a row, a column or a
            diagonal is an Arete. Fill the whole card for the year.
          </p>
        </div>
        <div className="flex items-center gap-3 pt-6 shrink-0">
          <button
            onClick={() => setYear(y => y - 1)}
            aria-label="Previous year"
            className="px-2 py-1 rounded-md hover:bg-white/5"
            style={{ color: '#9aa0a6' }}
          >
            ‹
          </button>
          <span className="text-[13px] tracking-[1px]" style={{ fontFamily: MONO, color: '#e6eef8' }}>
            {year}
          </span>
          <button
            onClick={() => setYear(y => y + 1)}
            aria-label="Next year"
            className="px-2 py-1 rounded-md hover:bg-white/5"
            style={{ color: '#9aa0a6' }}
          >
            ›
          </button>
          <button
            onClick={() => setSharing(true)}
            disabled={loading}
            className="ml-2 px-3 py-1.5 rounded-lg text-[10px] tracking-[1px] uppercase disabled:opacity-40"
            style={{ fontFamily: MONO, fontWeight: 700, color: GOLD, border: '1px solid rgba(201,168,76,0.5)' }}
          >
            Share
          </button>
        </div>
      </div>

      <ChapterRule className="mx-5" />

      <div className="px-4 max-w-3xl">
        {/* ── Progress ──────────────────────────────────────────── */}
        {!loading && (
          <div
            className="flex flex-wrap items-center gap-2 text-[11px] tracking-[1px] uppercase mb-3"
            style={{ fontFamily: MONO, color: '#9aa0a6' }}
          >
            <span>{progress.done} of {progress.goals} done</span>
            <span style={{ opacity: 0.4 }}>·</span>
            <span style={{ color: progress.lines.length > 0 ? GOLD : undefined }}>
              {progress.lines.length} {progress.lines.length === 1 ? 'Arete' : 'Aretes'}
            </span>
            {progress.written < progress.goals && (
              <>
                <span style={{ opacity: 0.4 }}>·</span>
                <span>{progress.goals - progress.written} to write</span>
              </>
            )}
          </div>
        )}

        {(cheer || progress.full) && (
          <div
            className="mb-4 rounded-xl px-4 py-3 text-center text-[18px] font-semibold"
            style={{
              fontFamily: SERIF,
              color: GOLD,
              background: 'rgba(201,168,76,0.12)',
              border: '1px solid rgba(201,168,76,0.5)',
            }}
          >
            {cheer ?? 'Full card. A whole year of arete.'}
          </div>
        )}

        {error && (
          <p className="mb-3 text-[13px]" style={{ color: '#f87171' }}>{error}</p>
        )}

        {/* ── The card ──────────────────────────────────────────── */}
        <div className="w-full max-w-[640px]">
          <div className="grid grid-cols-5 gap-2 mb-2">
            {ARETE_LETTERS.map((l, i) => (
              <div
                key={i}
                className="text-center text-[34px] font-semibold leading-none"
                style={{ fontFamily: SERIF, color: GOLD }}
              >
                {l}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-5 gap-2">
            {squares.map(s => {
              const marked = isMarked(s);
              const lined = progress.inLine.has(s.position);
              const empty = !s.body.trim();
              const done = marked && !s.is_free;
              return (
                <div key={s.position} className="relative aspect-square group">
                  <button
                    onClick={e => (e.shiftKey ? toggleDone(s) : openSquare(s))}
                    disabled={loading}
                    aria-label={`${squareLabel(s.position)}: ${empty ? 'empty' : s.body}${s.is_free ? ', free square' : done ? ', done' : ''}`}
                    className="absolute inset-0 rounded-xl p-2 flex flex-col items-center justify-center text-center transition-colors overflow-hidden"
                    style={{
                      background: done
                        ? GOLD
                        : s.is_free
                          ? 'rgba(201,168,76,0.12)'
                          : 'rgba(255,255,255,0.04)',
                      border: lined
                        ? '2px solid #f3d98b'
                        : `1px solid ${done || s.is_free ? 'rgba(201,168,76,0.6)' : 'rgba(201,168,76,0.15)'}`,
                      boxShadow: lined ? '0 0 10px rgba(243,217,139,0.25)' : 'none',
                    }}
                  >
                    {s.is_free && (
                      <span
                        className="text-[9px] tracking-[1.5px] uppercase mb-1"
                        style={{ fontFamily: MONO, color: GOLD, fontWeight: 700 }}
                      >
                        Free
                      </span>
                    )}
                    {empty ? (
                      <span className="text-[22px] leading-none" style={{ color: 'rgba(201,168,76,0.35)' }}>+</span>
                    ) : (
                      <span
                        className="text-[11px] sm:text-[13px] leading-snug line-clamp-4"
                        style={{
                          fontFamily: SERIF,
                          color: done ? '#0f1724' : '#e6eef8',
                          fontWeight: done ? 600 : 400,
                        }}
                      >
                        {s.body}
                      </span>
                    )}
                  </button>
                  {!s.is_free && !empty && (
                    <button
                      onClick={() => toggleDone(s)}
                      aria-label={done ? `Mark ${squareLabel(s.position)} not done` : `Mark ${squareLabel(s.position)} done`}
                      title={done ? 'Mark not done' : 'Mark done'}
                      className={`absolute top-1 right-1 w-5 h-5 rounded-full text-[11px] leading-none flex items-center justify-center transition-opacity ${done ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'}`}
                      style={{
                        background: done ? '#0f1724' : 'rgba(201,168,76,0.2)',
                        color: GOLD,
                        border: `1px solid ${GOLD}`,
                      }}
                    >
                      ✓
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <p
            className="text-[11px] tracking-[1px] uppercase mt-3 text-center"
            style={{ fontFamily: MONO, color: 'rgba(201,168,76,0.5)' }}
          >
            {loading ? 'Loading…' : 'Click a square to write a goal. Use the check to mark it done.'}
          </p>
        </div>
      </div>

      {sharing && (
        <AreteCardShare squares={squares} year={year} onClose={() => setSharing(false)} />
      )}

      {/* ── Square editor ──────────────────────────────────────── */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-5"
          style={{ background: 'rgba(0,0,0,0.6)' }}
          onClick={closeEditor}
        >
          <div
            className="w-full max-w-md rounded-2xl p-5"
            style={{ background: '#16213e', border: '1px solid rgba(201,168,76,0.25)' }}
            onClick={e => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`Square ${squareLabel(editing.position)}`}
          >
            <div
              className="text-[10px] tracking-[1.8px] uppercase mb-3"
              style={{ fontFamily: MONO, color: GOLD }}
            >
              {squareLabel(editing.position)}{editingIsCenter ? ' · Center' : ''}
            </div>

            {editingIsCenter && (
              <div
                className="inline-flex rounded-xl overflow-hidden mb-3"
                style={{ border: '1px solid rgba(201,168,76,0.35)' }}
              >
                {[
                  { free: true, label: 'Free square' },
                  { free: false, label: 'A 25th goal' },
                ].map(opt => (
                  <button
                    key={opt.label}
                    onClick={() => setDraftFree(opt.free)}
                    className="px-3 py-1.5 text-[10px] tracking-[1px] uppercase"
                    style={{
                      fontFamily: MONO,
                      fontWeight: 700,
                      background: draftFree === opt.free ? GOLD : 'transparent',
                      color: draftFree === opt.free ? '#0f1724' : GOLD,
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <textarea
              value={draft}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); saveEditor(); }
              }}
              placeholder={editingIsCenter && draftFree ? DEFAULT_CENTER_TEXT : 'A goal for the year'}
              maxLength={MAX_GOAL_LENGTH}
              autoFocus
              rows={4}
              className="w-full rounded-lg p-3 text-[15px] outline-none resize-none"
              style={{
                fontFamily: SERIF,
                color: '#e6eef8',
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.08)',
              }}
            />
            {editingIsCenter && draftFree && (
              <p className="text-[12px] mt-2" style={{ color: '#888' }}>
                The free square counts as marked from the start.
              </p>
            )}

            <div className="flex items-center gap-2 mt-4">
              <button onClick={closeEditor} className="px-2 py-2 text-[13px]" style={{ color: '#888' }}>
                Cancel
              </button>
              <div className="flex-1" />
              <button
                onClick={() => saveEditor()}
                className="px-4 py-2 rounded-lg text-[13px] font-semibold"
                style={{ color: GOLD, border: '1px solid rgba(201,168,76,0.5)' }}
              >
                Save
              </button>
              {!(editingIsCenter && draftFree) && (
                <button
                  onClick={() => saveEditor(!editingDone)}
                  disabled={!draft.trim()}
                  className="px-4 py-2 rounded-lg text-[13px] font-semibold disabled:opacity-40"
                  style={{ background: GOLD, color: '#0f1724' }}
                >
                  {editingDone ? 'Not done' : '✓ Done'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AreteCardRoute() {
  return (
    <Suspense fallback={null}>
      <AreteCardPage />
    </Suspense>
  );
}
