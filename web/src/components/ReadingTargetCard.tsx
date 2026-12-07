'use client';

import { useMemo, useState } from 'react';
import GlassCard from '@/components/GlassCard';
import {
  DEFAULT_TARGET, MAX_TARGET, computeTargetProgress, parseTargetAmount,
  progressLabel, streakLabel, type ReadingTarget, type ReadingTargetUnit,
} from '@/lib/readingTarget';

// Daily reading target on the web Focus page: progress today, the streak and
// the last seven days. The phone twin is components/ReadingTargetCard.tsx.
// Everything but the target itself is computed from the saved sessions.

interface Props {
  sessions: { id?: string | number | null; date?: string | null; pagesRead?: number | null; duration?: number | null }[];
  target: ReadingTarget | null;
  /** Saves the target (null clears it); resolves false when the save failed. */
  onSaveTarget: (target: ReadingTarget | null) => Promise<boolean>;
}

const mono = { fontFamily: 'var(--font-mono, monospace)' } as const;
const serif = { fontFamily: 'var(--font-serif, Georgia, serif)' } as const;

export default function ReadingTargetCard({ sessions, target, onSaveTarget }: Props) {
  const [editing, setEditing] = useState(false);
  const [unit, setUnit] = useState<ReadingTargetUnit>('pages');
  const [amountInput, setAmountInput] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const progress = useMemo(
    () => (target ? computeTargetProgress(sessions, target) : null),
    [sessions, target],
  );

  const openEditor = () => {
    const u = target?.unit ?? 'pages';
    setUnit(u);
    setAmountInput(String(target?.amount ?? DEFAULT_TARGET[u]));
    setError('');
    setEditing(true);
  };

  const pickUnit = (u: ReadingTargetUnit) => {
    setUnit(u);
    if (parseTargetAmount(amountInput, u) == null) setAmountInput(String(DEFAULT_TARGET[u]));
  };

  const save = async (next: ReadingTarget | null) => {
    setSaving(true);
    const ok = await onSaveTarget(next);
    setSaving(false);
    if (!ok) { setError('The target could not be saved. Try again in a moment.'); return; }
    setEditing(false);
  };

  const submit = () => {
    const amount = parseTargetAmount(amountInput, unit);
    if (amount == null) { setError(`Enter a whole number from 1 to ${MAX_TARGET[unit]}.`); return; }
    save({ unit, amount });
  };

  return (
    <GlassCard>
      <div className="p-4">
        <div className="flex items-baseline justify-between mb-3">
          <div className="text-[10px] tracking-[1.8px] uppercase" style={{ ...mono, color: '#c9a84c' }}>
            Daily Target
          </div>
          {!editing && (
            <button
              onClick={openEditor}
              className="text-[10px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
              style={{ ...mono, color: '#c9a84c' }}
            >
              {target ? 'Change' : 'Set a target'}
            </button>
          )}
        </div>

        {editing ? (
          <div className="flex flex-col gap-3">
            <p className="text-[13px] italic" style={{ ...serif, color: '#9aa0a6' }}>
              How much to read each day. Each day you meet it adds to your streak.
            </p>
            <div
              className="flex gap-1 p-1 rounded-xl"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}
            >
              {(['pages', 'minutes'] as const).map(u => (
                <button
                  key={u}
                  onClick={() => pickUnit(u)}
                  className="flex-1 py-2 rounded-lg text-[11px] tracking-[1px] uppercase transition-all"
                  style={unit === u
                    ? { ...mono, background: '#c9a84c', color: '#0f1724', fontWeight: 700 }
                    : { ...mono, color: '#9aa0a6' }}
                >
                  {u === 'pages' ? 'Pages' : 'Minutes'}
                </button>
              ))}
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] tracking-[1.4px] uppercase" style={{ ...mono, color: '#9aa0a6' }}>
                {unit === 'pages' ? 'Pages per day' : 'Minutes per day'}
              </span>
              <input
                className="px-3 py-2 rounded-xl text-[14px] outline-none"
                style={{
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(201,168,76,0.2)',
                  color: '#e6eef8',
                  fontFamily: 'var(--font-sans, system-ui)',
                }}
                type="number"
                min={1}
                max={MAX_TARGET[unit]}
                value={amountInput}
                onChange={e => setAmountInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && submit()}
                autoFocus
              />
            </label>
            {error && <p className="text-[11px]" style={{ ...mono, color: '#f87171' }}>{error}</p>}
            <div className="flex items-center gap-3">
              {target && (
                <button
                  onClick={() => save(null)}
                  disabled={saving}
                  className="text-[11px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                  style={{ ...mono, color: '#ff4444' }}
                >
                  Remove
                </button>
              )}
              <div className="flex-1" />
              <button
                onClick={() => setEditing(false)}
                className="text-[11px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                style={{ ...mono, color: '#9aa0a6' }}
              >
                Cancel
              </button>
              <button
                onClick={submit}
                disabled={saving}
                className="rounded-xl px-4 py-1.5 text-[11px] tracking-[1px] uppercase font-bold transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{ ...mono, background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724' }}
              >
                Save
              </button>
            </div>
          </div>
        ) : progress ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between">
              <span className="text-[22px] font-medium leading-none" style={{ ...serif, color: '#e3c77a' }}>
                {progressLabel(progress)}
              </span>
              <span className="text-[11px]" style={{ ...mono, color: '#9aa0a6' }}>
                {Math.round(progress.fraction * 100)}%
              </span>
            </div>
            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(201,168,76,0.13)' }}>
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${Math.round(progress.fraction * 100)}%`, background: '#c9a84c' }}
              />
            </div>
            <p
              className="text-[12px] tracking-[0.5px]"
              style={{ ...mono, color: progress.metToday ? '#c9a84c' : '#9aa0a6', fontWeight: progress.metToday ? 700 : 400 }}
            >
              {streakLabel(progress)}
            </p>
            <div className="flex justify-between">
              {progress.week.map(day => (
                <div key={day.key} className="flex flex-col items-center gap-1 flex-1">
                  <span
                    className="block w-3 h-3 rounded-full"
                    style={{
                      background: day.met ? '#c9a84c' : 'transparent',
                      border: `${day.isToday && !day.met ? 1.5 : 1}px solid ${day.met || day.isToday ? '#c9a84c' : 'rgba(201,168,76,0.27)'}`,
                    }}
                    title={day.key}
                  />
                  <span
                    className="text-[10px]"
                    style={{ ...mono, color: day.isToday ? '#c9a84c' : '#555', fontWeight: day.isToday ? 700 : 400 }}
                  >
                    {day.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-[13px] italic text-center" style={{ ...serif, color: '#9aa0a6' }}>
            Set pages or minutes a day, and keep the chain unbroken.
          </p>
        )}
      </div>
    </GlassCard>
  );
}
