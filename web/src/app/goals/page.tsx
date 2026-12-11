'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { getUserSettings, getGoals, upsertGoal, updateGoal, completeGoal, deleteGoal } from '@/lib/db';
import type { Goal } from '@/lib/types';
import GlassCard from '@/components/GlassCard';
import ChapterRule from '@/components/ChapterRule';
import {
  MAX_GOAL_LENGTH,
  defaultCardYear,
  getCard,
  saveSquare,
  squareLabel,
  writtenGoals,
  type CardSquare,
} from '@/lib/areteCard';

/**
 * The Goals page lists two kinds of goal side by side: the reader's own goals
 * (the goals table: added here, on the phone, or from onboarding) and the
 * goals written on this year's Arete card (arete_card_squares). Both can be
 * added to, edited, marked done or undone, and removed from here. A card goal
 * stays on the card; editing it here edits the square. The phone twin is the
 * Goals tab in app/(tabs)/journal.tsx.
 */

const GOLD = '#c9a84c';
const MONO = 'var(--font-mono, monospace)';
const SERIF = 'var(--font-serif, Georgia, serif)';

const GOAL_CATEGORIES = ['GENERAL', 'PHYSICAL', 'BEHAVIORAL', 'HEALTH', 'FINANCIAL', 'MENTAL', 'CAREER', 'RELATIONSHIPS'] as const;

/** One row of the list: one of the reader's goals, or a goal on the card. */
type ListItem =
  | { kind: 'goal'; key: string; goal: Goal }
  | { kind: 'card'; key: string; square: CardSquare };

/** The goal form: a new goal (goal null) or one being edited. */
interface GoalForm {
  goal: Goal | null;
  title: string;
  description: string;
  targetDate: string;
  category: string;
}

const inputStyle = {
  fontFamily: SERIF,
  color: '#e6eef8',
  background: 'rgba(255,255,255,0.04)',
  border: '1px solid rgba(255,255,255,0.08)',
} as const;

const smallButton = {
  fontFamily: MONO,
  background: 'rgba(255,255,255,0.04)',
  border: '1px solid rgba(255,255,255,0.08)',
  color: '#9aa0a6',
} as const;

const goldButton = {
  fontFamily: MONO,
  background: 'rgba(201,168,76,0.12)',
  border: '1px solid rgba(201,168,76,0.3)',
  color: GOLD,
} as const;

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getMilestonePct(goal: Goal): number {
  if (!goal.target_date) return 0;
  const created = new Date(goal.created_at).getTime();
  const target = new Date(goal.target_date).getTime();
  const now = Date.now();
  const range = target - created;
  if (range <= 0) return 1;
  return Math.min(1, Math.max(0, (now - created) / range));
}

export default function GoalsPage() {
  const router = useRouter();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [cardSquares, setCardSquares] = useState<CardSquare[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'active' | 'completed'>('active');
  const [form, setForm] = useState<GoalForm | null>(null);
  const [cardEdit, setCardEdit] = useState<{ square: CardSquare; body: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cardYear = defaultCardYear();

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace('/login'); return; }
      const settings = await getUserSettings();
      if (!settings?.user_name) { router.replace('/setup'); return; }
      setUserId(user.id);
      const [data, card] = await Promise.all([
        getGoals(user.id),
        getCard(user.id, cardYear).catch(e => {
          console.error('getCard error:', e);
          return [] as CardSquare[];
        }),
      ]);
      setGoals(data);
      setCardSquares(card);
      setLoading(false);
    }
    load();
  }, [router, cardYear]);

  const handleComplete = async (id: string) => {
    try {
      await completeGoal(id);
      setGoals(prev => prev.map(g =>
        g.id === id ? { ...g, completed: true, completed_at: new Date().toISOString() } : g
      ));
    } catch (e) {
      console.error('completeGoal error:', e);
      setError('That goal did not save. Try again.');
    }
  };

  const handleReopen = async (id: string) => {
    try {
      const updated = await updateGoal(id, { completed: false, completed_at: null });
      setGoals(prev => prev.map(g => (g.id === id ? updated : g)));
    } catch (e) {
      console.error('updateGoal error:', e);
      setError('That goal did not save. Try again.');
    }
  };

  const openNewGoal = () => {
    setError(null);
    setForm({ goal: null, title: '', description: '', targetDate: '', category: 'GENERAL' });
  };

  const openEditGoal = (goal: Goal) => {
    setError(null);
    setForm({
      goal,
      title: goal.title,
      description: goal.description ?? '',
      targetDate: goal.target_date ?? '',
      category: (goal.category || 'GENERAL').toUpperCase(),
    });
  };

  const saveForm = async () => {
    if (!form || !userId || !form.title.trim()) return;
    setSaving(true);
    setError(null);
    try {
      const fields = {
        title: form.title.trim(),
        description: form.description.trim() || null,
        target_date: form.targetDate || null,
        category: form.category,
      };
      if (form.goal) {
        const updated = await updateGoal(form.goal.id, fields);
        setGoals(prev => prev.map(g => (g.id === updated.id ? updated : g)));
      } else {
        const created = await upsertGoal({
          user_id: userId,
          title: fields.title,
          description: fields.description ?? undefined,
          target_date: fields.target_date ?? undefined,
          category: fields.category,
          source: 'user',
          completed: false,
        });
        setGoals(prev => [...prev, created]);
        setActiveTab('active');
      }
      setForm(null);
    } catch (e) {
      console.error('save goal error:', e);
      setError('That goal did not save. Try again.');
    } finally {
      setSaving(false);
    }
  };

  // ── Goals on the Arete card ──────────────────────────────────────────
  // Saved straight to the card's square, so the card and this list agree.
  const saveCardSquare = async (next: CardSquare) => {
    if (!userId) return;
    const prev = cardSquares;
    setCardSquares(sq => sq.map(s => (s.position === next.position ? next : s)));
    try {
      await saveSquare(userId, cardYear, next);
    } catch (e) {
      console.error('saveSquare error:', e);
      setCardSquares(prev);
      setError('That change to your card did not save. Try again.');
    }
  };

  const toggleCardDone = (square: CardSquare) =>
    saveCardSquare({
      ...square,
      completed_at: square.completed_at ? null : new Date().toISOString(),
    });

  const saveCardEdit = async () => {
    if (!cardEdit) return;
    const body = cardEdit.body.trim();
    if (!body) return;
    setCardEdit(null);
    await saveCardSquare({ ...cardEdit.square, body });
  };

  const clearCardSquare = async (square: CardSquare) => {
    if (!confirm(`Take this goal off your ${cardYear} card? Square ${squareLabel(square.position)} will be blank again.`)) return;
    setCardEdit(null);
    await saveCardSquare({ ...square, body: '', completed_at: null });
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this goal? This cannot be undone.')) return;
    try {
      await deleteGoal(id);
      setGoals(prev => prev.filter(g => g.id !== id));
    } catch (e) {
      console.error('deleteGoal error:', e);
    }
  };

  const cardGoals = writtenGoals(cardSquares);
  const asItems = (done: boolean): ListItem[] => [
    ...goals
      .filter(g => !!g.completed === done)
      .map(g => ({ kind: 'goal' as const, key: g.id, goal: g })),
    ...cardGoals
      .filter(s => !!s.completed_at === done)
      .map(s => ({ kind: 'card' as const, key: `card-${s.position}`, square: s })),
  ];
  const activeItems = asItems(false);
  const completedItems = asItems(true);
  const displayed = activeTab === 'active' ? activeItems : completedItems;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <span
          className="text-[11px] tracking-[2px] uppercase"
          style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
        >
          Loading…
        </span>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-8">

      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="px-5 pt-3 pb-5">
        <div
          className="text-[10px] tracking-[1.8px] uppercase mb-1"
          style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
        >
          Chapter V · Telos
        </div>
        <h1
          className="text-[32px] font-medium leading-none tracking-tight"
          style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}
        >
          Your path to<br />
          <em style={{ color: '#c9a84c' }}>excellence.</em>
        </h1>
      </div>

      <ChapterRule className="mx-5" />

      {/* ── The year's Arete card ───────────────────────────────── */}
      <div className="px-4 pb-4 max-w-2xl">
        <Link
          href="/goals/card"
          className="flex items-center gap-4 rounded-xl p-4 transition-colors hover:bg-white/[0.06]"
          style={{ background: 'rgba(201,168,76,0.08)', border: '1px solid rgba(201,168,76,0.35)' }}
        >
          <span
            className="text-[12px] tracking-[2px] px-2 py-1.5 rounded-md"
            style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c', border: '1px solid rgba(201,168,76,0.5)', fontWeight: 700 }}
          >
            ARETE
          </span>
          <span className="flex-1">
            <span
              className="block text-[17px] font-medium"
              style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}
            >
              {cardYear} Arete card
            </span>
            <span className="block text-[12px] mt-0.5" style={{ color: '#9aa0a6' }}>
              25 goals for the year. Five in a line is an Arete.
            </span>
          </span>
          <span style={{ color: '#c9a84c' }}>›</span>
        </Link>
      </div>

      {/* ── Tab switcher + Add goal ─────────────────────────────── */}
      <div className="px-4 pb-5 max-w-2xl">
        <div className="flex items-center gap-3">
          <div
            className="flex flex-1 gap-1 p-1 rounded-xl"
            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}
          >
            {(['active', 'completed'] as const).map(t => (
              <button
                key={t}
                onClick={() => setActiveTab(t)}
                className="flex-1 py-2 rounded-lg text-[11px] tracking-[1px] uppercase transition-all"
                style={
                  activeTab === t
                    ? { background: GOLD, color: '#0f1724', fontFamily: MONO, fontWeight: 700 }
                    : { color: '#9aa0a6', fontFamily: MONO }
                }
              >
                {t} ({t === 'active' ? activeItems.length : completedItems.length})
              </button>
            ))}
          </div>
          <button
            onClick={openNewGoal}
            className="text-[11px] tracking-[1px] uppercase px-4 py-3 rounded-xl transition-all hover:opacity-90"
            style={{ fontFamily: MONO, fontWeight: 700, background: GOLD, color: '#0f1724' }}
          >
            + Add goal
          </button>
        </div>
        {error && (
          <p className="text-[12px] mt-3" style={{ color: '#f87171' }} role="alert">{error}</p>
        )}
      </div>

      {/* ── Goal list ───────────────────────────────────────────── */}
      <div className="px-4">
        {displayed.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="text-[48px] mb-4" style={{ opacity: 0.12 }}>🎯</div>
            <p
              className="text-[15px] italic"
              style={{ fontFamily: SERIF, color: '#9aa0a6' }}
            >
              {activeTab === 'active' ? 'No active goals.' : 'No completed goals yet.'}
            </p>
            <p
              className="text-[11px] tracking-[1px] uppercase mt-1"
              style={{ fontFamily: MONO, color: 'rgba(201,168,76,0.5)' }}
            >
              {activeTab === 'active'
                ? 'Add a goal here, or write one on your card.'
                : 'Complete a goal to see it here.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3 max-w-2xl">
            {displayed.map(item => item.kind === 'card'
              ? renderCardGoal(item.square)
              : renderGoal(item.goal))}
          </div>
        )}
      </div>

      {/* ── Add or edit a goal ──────────────────────────────────── */}
      {form && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-5"
          style={{ background: 'rgba(0,0,0,0.6)' }}
          onClick={() => setForm(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl p-5"
            style={{ background: '#16213e', border: '1px solid rgba(201,168,76,0.25)' }}
            onClick={e => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={form.goal ? 'Edit goal' : 'Add goal'}
          >
            <div className="text-[10px] tracking-[1.8px] uppercase mb-3" style={{ fontFamily: MONO, color: GOLD }}>
              {form.goal ? 'Edit goal' : 'Add goal'}
            </div>
            <input
              value={form.title}
              onChange={e => setForm({ ...form, title: e.target.value })}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); saveForm(); } }}
              placeholder="Title"
              autoFocus
              className="w-full rounded-lg p-3 text-[15px] outline-none mb-3"
              style={inputStyle}
            />
            <textarea
              value={form.description}
              onChange={e => setForm({ ...form, description: e.target.value })}
              placeholder="Description (optional)"
              rows={3}
              className="w-full rounded-lg p-3 text-[14px] outline-none resize-none mb-3"
              style={inputStyle}
            />
            <label className="block text-[10px] tracking-[1px] uppercase mb-1" style={{ fontFamily: MONO, color: '#9aa0a6' }}>
              Target date (optional)
            </label>
            <input
              type="date"
              value={form.targetDate}
              onChange={e => setForm({ ...form, targetDate: e.target.value })}
              className="w-full rounded-lg p-3 text-[14px] outline-none mb-3"
              style={{ ...inputStyle, colorScheme: 'dark' }}
            />
            <div className="text-[10px] tracking-[1px] uppercase mb-2" style={{ fontFamily: MONO, color: '#9aa0a6' }}>
              Category
            </div>
            <div className="flex flex-wrap gap-1.5 mb-4">
              {GOAL_CATEGORIES.map(cat => (
                <button
                  key={cat}
                  onClick={() => setForm({ ...form, category: cat })}
                  className="text-[10px] tracking-[1px] uppercase px-2 py-1 rounded-md"
                  style={{
                    fontFamily: MONO,
                    border: `1px solid ${form.category === cat ? 'rgba(201,168,76,0.8)' : 'rgba(255,255,255,0.1)'}`,
                    background: form.category === cat ? 'rgba(201,168,76,0.15)' : 'transparent',
                    color: form.category === cat ? GOLD : '#9aa0a6',
                  }}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => setForm(null)} className="px-2 py-2 text-[13px]" style={{ color: '#888' }}>
                Cancel
              </button>
              <div className="flex-1" />
              <button
                onClick={saveForm}
                disabled={!form.title.trim() || saving}
                className="px-4 py-2 rounded-lg text-[13px] font-semibold disabled:opacity-40"
                style={{ background: GOLD, color: '#0f1724' }}
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Edit a goal on the card ─────────────────────────────── */}
      {cardEdit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-5"
          style={{ background: 'rgba(0,0,0,0.6)' }}
          onClick={() => setCardEdit(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl p-5"
            style={{ background: '#16213e', border: '1px solid rgba(201,168,76,0.25)' }}
            onClick={e => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`Edit square ${squareLabel(cardEdit.square.position)}`}
          >
            <div className="text-[10px] tracking-[1.8px] uppercase mb-3" style={{ fontFamily: MONO, color: GOLD }}>
              {cardYear} card · {squareLabel(cardEdit.square.position)}
            </div>
            <textarea
              value={cardEdit.body}
              onChange={e => setCardEdit({ ...cardEdit, body: e.target.value })}
              onKeyDown={e => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); saveCardEdit(); }
              }}
              maxLength={MAX_GOAL_LENGTH}
              autoFocus
              rows={4}
              className="w-full rounded-lg p-3 text-[15px] outline-none resize-none"
              style={inputStyle}
            />
            <div className="flex items-center gap-2 mt-4">
              <button
                onClick={() => clearCardSquare(cardEdit.square)}
                className="px-2 py-2 text-[13px] hover:text-red-400"
                style={{ color: '#888' }}
              >
                Take off card
              </button>
              <div className="flex-1" />
              <button onClick={() => setCardEdit(null)} className="px-2 py-2 text-[13px]" style={{ color: '#888' }}>
                Cancel
              </button>
              <button
                onClick={saveCardEdit}
                disabled={!cardEdit.body.trim()}
                className="px-4 py-2 rounded-lg text-[13px] font-semibold disabled:opacity-40"
                style={{ background: GOLD, color: '#0f1724' }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  function renderCardGoal(square: CardSquare) {
    const done = !!square.completed_at;
    return (
      <GlassCard key={`card-${square.position}`} className={done ? 'opacity-70' : ''}>
        <div className="p-4">
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <Link
              href={`/goals/card?year=${cardYear}`}
              className="text-[10px] tracking-[1px] uppercase px-2 py-0.5 rounded-md hover:opacity-80"
              style={{
                fontFamily: MONO,
                background: 'rgba(201,168,76,0.1)',
                border: '1px solid rgba(201,168,76,0.35)',
                color: GOLD,
                fontWeight: 700,
              }}
            >
              {cardYear} card · {squareLabel(square.position)}
            </Link>
            {done && (
              <span
                className="text-[10px] tracking-[1px] uppercase px-2 py-0.5 rounded-md"
                style={{
                  fontFamily: MONO,
                  background: 'rgba(74,222,128,0.1)',
                  border: '1px solid rgba(74,222,128,0.25)',
                  color: '#4ade80',
                }}
              >
                ✓ Done
              </span>
            )}
          </div>
          <p
            className="text-[17px] font-medium leading-snug mb-1 whitespace-pre-wrap"
            style={{
              fontFamily: SERIF,
              color: done ? '#9aa0a6' : '#e6eef8',
              textDecoration: done ? 'line-through' : 'none',
              textDecorationColor: '#8a6f27',
            }}
          >
            {square.body}
          </p>
          {square.completed_at && (
            <div className="text-[10px] mb-2" style={{ fontFamily: MONO, color: '#4ade80' }}>
              Completed {formatDate(square.completed_at)}
            </div>
          )}
          <div className="flex gap-2 mt-3 flex-wrap">
            <button
              onClick={() => toggleCardDone(square)}
              className="text-[10px] tracking-[1px] uppercase px-3 py-1.5 rounded-lg transition-all hover:opacity-80"
              style={done ? smallButton : goldButton}
            >
              {done ? 'Mark not done' : 'Mark Complete'}
            </button>
            <button
              onClick={() => { setError(null); setCardEdit({ square, body: square.body }); }}
              className="text-[10px] tracking-[1px] uppercase px-3 py-1.5 rounded-lg transition-all hover:opacity-80"
              style={smallButton}
            >
              Edit
            </button>
          </div>
        </div>
      </GlassCard>
    );
  }

  function renderGoal(goal: Goal) {
    const pct = goal.completed ? 1 : getMilestonePct(goal);
    const milestones = [0.25, 0.5, 0.75, 1];
    return (
      <GlassCard key={goal.id} className={goal.completed ? 'opacity-70' : ''}>
        <div className="p-4">
          {/* Tags row */}
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            {goal.category && (
              <span
                className="text-[10px] tracking-[1px] uppercase px-2 py-0.5 rounded-md"
                style={{
                  fontFamily: 'var(--font-mono, monospace)',
                  background: 'rgba(201,168,76,0.1)',
                  border: '1px solid rgba(201,168,76,0.2)',
                  color: '#c9a84c',
                }}
              >
                {goal.category}
              </span>
            )}
            {goal.source === 'onboarding' && (
              <span
                className="text-[10px] tracking-[1px] uppercase px-2 py-0.5 rounded-md"
                style={{
                  fontFamily: 'var(--font-mono, monospace)',
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  color: '#9aa0a6',
                }}
              >
                Onboarding
              </span>
            )}
            {goal.completed && (
              <span
                className="text-[10px] tracking-[1px] uppercase px-2 py-0.5 rounded-md"
                style={{
                  fontFamily: 'var(--font-mono, monospace)',
                  background: 'rgba(74,222,128,0.1)',
                  border: '1px solid rgba(74,222,128,0.25)',
                  color: '#4ade80',
                }}
              >
                ✓ Done
              </span>
            )}
          </div>

          {/* Title */}
          <p
            className="text-[17px] font-medium leading-snug mb-1"
            style={{
              fontFamily: 'var(--font-serif, Georgia, serif)',
              color: goal.completed ? '#9aa0a6' : '#e6eef8',
              textDecoration: goal.completed ? 'line-through' : 'none',
              textDecorationColor: '#8a6f27',
            }}
          >
            {goal.title}
          </p>

          {goal.description && (
            <p
              className="text-[13px] leading-relaxed mb-2"
              style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#9aa0a6' }}
            >
              {goal.description}
            </p>
          )}

          {/* Progress track + milestones */}
          {goal.target_date && !goal.completed && (
            <div className="mb-3">
              <div
                className="relative h-[3px] rounded-sm mb-2"
                style={{ background: 'rgba(201,168,76,0.12)' }}
              >
                <div
                  className="absolute left-0 top-0 h-full rounded-sm transition-all duration-500"
                  style={{
                    width: `${pct * 100}%`,
                    background: 'linear-gradient(90deg, #8a6f27, #e3c77a)',
                    boxShadow: pct > 0 ? '0 0 6px rgba(201,168,76,0.4)' : 'none',
                  }}
                />
                {milestones.map(m => (
                  <div
                    key={m}
                    className="absolute top-1/2 -translate-y-1/2 w-2 h-2 rounded-full"
                    style={{
                      left: `calc(${m * 100}% - 4px)`,
                      background: pct >= m ? '#c9a84c' : 'rgba(201,168,76,0.2)',
                      border: `1px solid ${pct >= m ? '#c9a84c' : 'rgba(201,168,76,0.15)'}`,
                      boxShadow: pct >= m ? '0 0 6px rgba(201,168,76,0.5)' : 'none',
                    }}
                  />
                ))}
              </div>
              <div className="flex justify-between items-center">
                <span
                  className="text-[10px]"
                  style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
                >
                  Started {formatDate(goal.created_at)}
                </span>
                <span
                  className="text-[10px]"
                  style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
                >
                  Target {formatDate(goal.target_date)}
                </span>
              </div>
            </div>
          )}

          {!goal.target_date && (
            <div
              className="text-[10px] mb-2"
              style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
            >
              Added {formatDate(goal.created_at)}
            </div>
          )}

          {goal.completed_at && (
            <div
              className="text-[10px] mb-2"
              style={{ fontFamily: 'var(--font-mono, monospace)', color: '#4ade80' }}
            >
              Completed {formatDate(goal.completed_at)}
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2 mt-3 flex-wrap">
            {goal.completed ? (
              <button
                onClick={() => handleReopen(goal.id)}
                className="text-[10px] tracking-[1px] uppercase px-3 py-1.5 rounded-lg transition-all hover:opacity-80"
                style={smallButton}
              >
                Mark not done
              </button>
            ) : (
              <button
                onClick={() => handleComplete(goal.id)}
                className="text-[10px] tracking-[1px] uppercase px-3 py-1.5 rounded-lg transition-all hover:opacity-80"
                style={goldButton}
              >
                Mark Complete
              </button>
            )}
            <button
              onClick={() => openEditGoal(goal)}
              className="text-[10px] tracking-[1px] uppercase px-3 py-1.5 rounded-lg transition-all hover:opacity-80"
              style={smallButton}
            >
              Edit
            </button>
            <button
              onClick={() => handleDelete(goal.id)}
              className="text-[10px] tracking-[1px] uppercase px-3 py-1.5 rounded-lg transition-all hover:text-red-400"
              style={smallButton}
            >
              Delete
            </button>
          </div>
        </div>
      </GlassCard>
    );
  }
}
