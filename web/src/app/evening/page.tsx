'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  getUserSettings,
  getTodayCheckin,
  upsertTodayCheckin,
  incrementStreak,
  getRoutineTemplates,
  addRoutineTemplate,
  deleteRoutineTemplate,
  createJournalEntry,
} from '@/lib/db';
import { supabase } from '@/lib/supabase';
import { sendCheckInToCabinet } from '@/lib/claudeService';
import { logEvent } from '@/lib/events';
import { primeTodaysFollowup } from '@/lib/yesterday';
import GlassCard from '@/components/GlassCard';
import CounselorMarkdown from '@/components/CounselorMarkdown';
import CheckinPremiumCard from '@/components/CheckinPremiumCard';
import ChapterRule from '@/components/ChapterRule';

interface Task {
  id: string;
  title: string;
  done: boolean;
}

const DEFAULT_TASKS: Task[] = [
  { id: 'default-1', title: 'Plan Tomorrow',     done: false },
  { id: 'default-2', title: 'Reflect on the Day', done: false },
];

const DONE_STORAGE_KEY = 'arete_evening_done_ids';

// The single daily Stoic journal prompt — one per weekday, matching the iOS
// evening tab verbatim so both platforms show the same question on a given day.
// Answering it persists to the check-in AND creates a journal entry, exactly as
// on iOS, so the reflection lands in the Journal tab.
const STOIC_JOURNAL_PROMPTS = [
  "What could you have done better today? What would Epictetus say?",
  "Did you act in line with your values today? Would Marcus Aurelius approve?",
  "What obstacles did you face and how did you respond? Were you the master of your reactions?",
  "What emotions controlled you today? How can you cultivate greater equanimity?",
  "What would Marcus Aurelius say about your day — did you act for the common good?",
  "Where did you waste time or energy today? How will you reclaim it tomorrow?",
  "What are you grateful for that you usually take for granted? As Epictetus taught, count your blessings.",
];

export default function EveningPage() {
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [usingDefaults, setUsingDefaults] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [showAddInput, setShowAddInput] = useState(false);
  const [stoicAnswer, setStoicAnswer] = useState('');
  const [stoicSaved, setStoicSaved] = useState(false);
  const [checkInResponse, setCheckInResponse] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [checkInDone, setCheckInDone] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // Guards the once-per-day journal write, so re-editing a saved answer updates
  // the check-in without spawning a second Journal entry (mirrors iOS).
  const stoicJournalCreated = useRef(false);

  // Same weekday indexing as iOS: getDay() is 0 (Sun) – 6 (Sat).
  const stoicPrompt = STOIC_JOURNAL_PROMPTS[new Date().getDay()];

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace('/login'); return; }
      const settings = await getUserSettings();
      if (!settings?.user_name) { router.replace('/setup'); return; }

      const [templates, checkin] = await Promise.all([
        getRoutineTemplates('evening'),
        getTodayCheckin(),
      ]);

      // Task state: prefer Supabase row, fall back to templates/defaults
      const dbTasks = checkin?.evening_tasks as Task[] | null;
      if (dbTasks && dbTasks.length > 0) {
        setTasks(dbTasks);
        setUsingDefaults(false);
      } else if (templates.length > 0) {
        setTasks(templates.map(t => ({
          id: t.id,
          title: t.emoji ? `${t.title} ${t.emoji}` : t.title,
          done: false,
        })));
        setUsingDefaults(false);
      } else {
        const fallback =
          settings.evening_tasks?.length > 0
            ? (settings.evening_tasks as Task[]).map(t => ({ ...t, done: false }))
            : DEFAULT_TASKS;
        setTasks(fallback);
        setUsingDefaults(true);
      }

      // The saved Stoic answer lives on the check-in row (same as iOS); if it
      // is present the reflection has already been journaled today.
      if (checkin?.stoic_answer) {
        setStoicAnswer(checkin.stoic_answer as string);
        setStoicSaved(true);
        stoicJournalCreated.current = true;
      }

      if (checkin?.evening_done) setCheckInDone(true);
      if (checkin?.cabinet_evening_response)
        setCheckInResponse(checkin.cabinet_evening_response as string);

      setLoaded(true);
    }
    load();
  }, [router]);

  const persistDone = (updatedTasks: Task[]) => {
    if (typeof window !== 'undefined') {
      const doneIds = updatedTasks.filter(t => t.done).map(t => t.id);
      localStorage.setItem(DONE_STORAGE_KEY, JSON.stringify(doneIds));
    }
  };

  // Persist the Stoic answer to today's check-in and, the first time it is
  // saved, drop it into the Journal — identical to the iOS evening tab.
  const saveStoic = async (text: string) => {
    if (!text.trim()) return;
    await upsertTodayCheckin({ stoic_answer: text });
    if (!stoicJournalCreated.current) {
      stoicJournalCreated.current = true;
      await createJournalEntry({
        type: 'reflection',
        content: text.trim(),
        source: 'evening_reflection',
        raw_input: stoicPrompt,
      });
    }
    setStoicSaved(true);
  };

  const toggleTask = async (id: string) => {
    const updated = tasks.map(t => t.id === id ? { ...t, done: !t.done } : t);
    setTasks(updated);
    persistDone(updated);
    const allDone = updated.length > 0 && updated.every(t => t.done);
    await upsertTodayCheckin({ evening_tasks: updated, evening_done: allDone });
    if (allDone) await incrementStreak();
  };

  const addTask = async () => {
    if (!newTaskTitle.trim()) return;
    const title = newTaskTitle.trim();
    setNewTaskTitle('');
    setShowAddInput(false);

    if (usingDefaults) {
      const newTask: Task = { id: Date.now().toString(), title, done: false };
      setTasks(prev => [...prev, newTask]);
      return;
    }

    const template = await addRoutineTemplate('evening', title, undefined, tasks.length);
    if (template) {
      setTasks(prev => [...prev, { id: template.id, title: template.title, done: false }]);
    }
  };

  const removeTask = async (id: string) => {
    setTasks(prev => prev.filter(t => t.id !== id));
    if (!usingDefaults) {
      await deleteRoutineTemplate(id);
    }
  };

  // Also the Retry handler: nothing is saved to cabinet_evening_response
  // unless the Cabinet really answered, so the column stays null after a
  // failure and a second attempt is always possible.
  const handleCheckIn = async () => {
    setIsLoading(true);
    const isRetry = checkInDone;
    try {
      const result = await sendCheckInToCabinet('evening');
      // The routine is complete either way; only a real reply is ever stored.
      await upsertTodayCheckin(
        result.ok ? { cabinet_evening_response: result.text, evening_done: true } : { evening_done: true }
      );
      await incrementStreak();
      setCheckInDone(true);
      if (result.ok) setCheckInResponse(result.text);
      // Tomorrow's Home card (R8): generate the follow-up now, off the path.
      primeTodaysFollowup();
      if (!isRetry || result.ok) logEvent('checkin_completed', { kind: 'evening', cabinet_replied: result.ok, retry: isRetry });
      if (!result.ok) logEvent('checkin_cabinet_failed', { kind: 'evening', reason: result.reason, status: result.status });
    } catch {
      logEvent('checkin_cabinet_failed', { kind: 'evening', reason: 'exception' });
    } finally {
      setIsLoading(false);
    }
  };

  const doneCount  = tasks.filter(t => t.done).length;
  const totalCount = tasks.length;
  const pct = totalCount > 0 ? doneCount / totalCount : 0;

  if (!loaded) return null;

  return (
    <div className="min-h-screen pb-8">

      {/* ── Header ────────────────────────────────────────────────── */}
      <div
        className="px-5 pt-3 pb-5"
        style={{ background: 'linear-gradient(180deg, #0a0a1e 0%, #07050f 100%)' }}
      >
        <div
          className="text-[10px] tracking-[1.8px] uppercase mb-1"
          style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
        >
          Chapter II · Vesper
        </div>
        <h1
          className="text-[32px] font-medium leading-none tracking-tight"
          style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}
        >
          The day,<br />
          <em style={{ color: '#c9a84c' }}>examined.</em>
        </h1>
        <p
          className="italic text-[13px] mt-3 opacity-70 leading-snug"
          style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#9aa0a6' }}
        >
          &ldquo;Let us prepare our minds as if we had come to the very end of life.&rdquo;
          <span
            className="not-italic block mt-1 text-[9px] tracking-[1.3px] uppercase"
            style={{ fontFamily: 'var(--font-mono, monospace)', color: 'rgba(201,168,76,0.6)', fontStyle: 'normal' }}
          >
            Seneca
          </span>
        </p>
      </div>

      {/* ── Progress Strip ────────────────────────────────────────── */}
      <div className="px-5 pb-3">
        <div className="flex justify-between items-baseline mb-2">
          <span
            className="text-[10.5px] tracking-[1.5px] uppercase"
            style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
          >
            Progress · {doneCount} of {totalCount}
          </span>
          <span
            className="italic text-[22px] font-medium"
            style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#c9a84c' }}
          >
            {Math.round(pct * 100)}
            <span className="text-[13px] opacity-70">%</span>
          </span>
        </div>
        <div className="flex gap-1">
          {tasks.map(task => (
            <div
              key={task.id}
              className="flex-1 h-[3px] rounded-sm transition-all duration-300"
              style={{
                background: task.done ? '#c9a84c' : 'rgba(201,168,76,0.12)',
                boxShadow: task.done ? '0 0 8px rgba(201,168,76,0.5)' : 'none',
              }}
            />
          ))}
        </div>
      </div>

      <ChapterRule />

      {/* ── Task List ─────────────────────────────────────────────── */}
      <div className="px-4 flex flex-col gap-2 pb-2">
        {tasks.map(task => (
          <div
            key={task.id}
            className="flex items-center gap-3 px-4 py-3.5 rounded-xl border transition-all duration-200 cursor-pointer group"
            style={{
              background: task.done ? 'rgba(201,168,76,0.04)' : 'rgba(20,27,52,0.5)',
              borderColor: task.done ? 'rgba(201,168,76,0.2)' : 'rgba(201,168,76,0.1)',
              opacity: task.done ? 0.65 : 1,
            }}
            onClick={() => toggleTask(task.id)}
          >
            <div
              className="w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 border transition-all"
              style={{
                borderColor: task.done ? '#c9a84c' : '#4a5070',
                background: task.done ? 'rgba(201,168,76,0.2)' : 'transparent',
              }}
            >
              {task.done && (
                <div
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ background: '#c9a84c', boxShadow: '0 0 8px #c9a84c' }}
                />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div
                className="text-[17px] font-medium"
                style={{
                  fontFamily: 'var(--font-serif, Georgia, serif)',
                  color: '#e6eef8',
                  textDecoration: task.done ? 'line-through' : 'none',
                  textDecorationColor: '#8a6f27',
                }}
              >
                {task.title}
              </div>
            </div>

            <button
              onClick={e => { e.stopPropagation(); removeTask(task.id); }}
              className="text-arete-muted hover:text-red-400 text-xs opacity-40 md:opacity-0 md:group-hover:opacity-60 transition-opacity flex-shrink-0"
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      {/* ── Add Task ──────────────────────────────────────────────── */}
      <div className="px-4 pt-2 pb-2">
        {showAddInput ? (
          <div className="flex gap-2">
            <input
              autoFocus
              className="flex-1 px-4 py-3 rounded-xl text-[15px] outline-none"
              style={{
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(201,168,76,0.25)',
                color: '#e6eef8',
                fontFamily: 'var(--font-serif, Georgia, serif)',
              }}
              placeholder="Name this discipline…"
              value={newTaskTitle}
              onChange={e => setNewTaskTitle(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') addTask(); if (e.key === 'Escape') { setShowAddInput(false); setNewTaskTitle(''); } }}
            />
            <button
              onClick={addTask}
              className="px-4 py-3 rounded-xl font-bold text-[#0f1724]"
              style={{ background: '#c9a84c' }}
            >
              +
            </button>
          </div>
        ) : (
          <button
            onClick={() => setShowAddInput(true)}
            className="w-full px-4 py-3.5 rounded-xl border border-dashed flex items-center gap-2.5 transition-opacity hover:opacity-80"
            style={{
              borderColor: 'rgba(255,255,255,0.08)',
              color: '#c9a84c',
              fontFamily: 'var(--font-sans, system-ui, sans-serif)',
              fontSize: 13,
              fontWeight: 500,
            }}
          >
            <span className="text-lg leading-none">+</span>
            Add a discipline
          </button>
        )}
      </div>

      <ChapterRule label="Reflection" className="mx-4" />

      {/* ── Stoic Journal ─────────────────────────────────────────── */}
      {/* One daily prompt; saving writes the check-in and a Journal entry,
          matching the iOS evening tab. */}
      <div className="px-4 pb-2">
        <div
          className="rounded-2xl border p-4"
          style={{ background: 'rgba(20,27,52,0.5)', borderColor: 'rgba(255,255,255,0.07)' }}
        >
          {/* Header */}
          <div className="flex gap-2.5 items-center mb-3">
            <div
              className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0"
              style={{
                background: 'rgba(201,168,76,0.12)',
                border: '1px solid rgba(201,168,76,0.3)',
                color: '#c9a84c',
              }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></svg>
            </div>
            <div
              className="text-[9.5px] tracking-[1.5px] uppercase"
              style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
            >
              Stoic Journal
            </div>
          </div>

          {/* Question */}
          <div
            className="italic text-[18px] leading-snug tracking-tight mb-3"
            style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}
          >
            &ldquo;{stoicPrompt}&rdquo;
          </div>

          {/* Saved state, or write + save */}
          {stoicSaved ? (
            <div
              className="px-3 py-2.5 rounded-lg"
              style={{ background: 'rgba(201,168,76,0.06)', border: '1px solid rgba(255,255,255,0.06)' }}
            >
              <div className="flex items-center gap-2 mb-1.5">
                <span
                  className="text-[9px] tracking-[1.4px] uppercase"
                  style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
                >
                  ✓ Saved to Journal
                </span>
                <button
                  onClick={() => setStoicSaved(false)}
                  className="ml-auto text-[11px] opacity-60 hover:opacity-100 transition-opacity"
                  style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
                >
                  Edit
                </button>
              </div>
              <p
                className="italic text-[14px] leading-relaxed whitespace-pre-wrap"
                style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}
              >
                &ldquo;{stoicAnswer}&rdquo;
              </p>
            </div>
          ) : (
            <>
              <textarea
                className="w-full rounded-lg px-3 py-2.5 text-[13px] outline-none resize-none min-h-[64px]"
                style={{
                  background: 'transparent',
                  border: '1px solid rgba(201,168,76,0.08)',
                  fontFamily: 'var(--font-sans, system-ui, sans-serif)',
                  color: '#e6eef8',
                }}
                placeholder="Begin to write…"
                value={stoicAnswer}
                onChange={e => setStoicAnswer(e.target.value)}
              />
              <button
                onClick={() => saveStoic(stoicAnswer)}
                disabled={!stoicAnswer.trim()}
                className="mt-2 px-4 py-2 rounded-lg text-[11px] tracking-[1.2px] uppercase font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
                style={{ background: '#c9a84c', color: '#0f1724', fontFamily: 'var(--font-mono, monospace)' }}
              >
                Save
              </button>
            </>
          )}
        </div>
      </div>

      <ChapterRule className="mx-4 mt-2" />

      {/* ── Seal the Day CTA ──────────────────────────────────────── */}
      <div className="px-4 pb-4">
        {checkInDone ? (
          <>
            <GlassCard>
              <div className="p-4 flex items-center gap-3">
                <div
                  className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{ background: 'rgba(201,168,76,0.2)', border: '1px solid #c9a84c' }}
                >
                  <span style={{ color: '#c9a84c' }}>✓</span>
                </div>
                <div>
                  <div
                    className="text-[10px] tracking-[1.6px] uppercase"
                    style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
                  >
                    Evening Complete
                  </div>
                  <div
                    className="text-[14px] mt-0.5"
                    style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#9aa0a6' }}
                  >
                    Day sealed. See you at sunrise.
                  </div>
                </div>
              </div>
              {/* Done, but no reply on the row: the call failed (now or on an
                  earlier visit). Say so and offer another attempt. */}
              {!checkInResponse && (
                <div className="px-4 pb-4 flex items-center justify-between gap-3">
                  <p className="text-[13px]" style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#9aa0a6' }}>
                    {isLoading ? 'Your Cabinet speaks…' : 'The Cabinet could not answer just now.'}
                  </p>
                  <button
                    onClick={handleCheckIn}
                    disabled={isLoading}
                    className="text-[12px] font-semibold px-4 py-2 rounded-lg disabled:opacity-50 flex-shrink-0"
                    style={{ background: 'rgba(201,168,76,0.13)', border: '1px solid rgba(201,168,76,0.53)', color: '#c9a84c' }}
                  >
                    Retry
                  </button>
                </div>
              )}
            </GlassCard>

            {checkInResponse && (
              <div className="mt-3">
                <GlassCard>
                  <div className="p-4">
                    <div
                      className="text-[10px] tracking-[1.6px] uppercase mb-3"
                      style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
                    >
                      Your Cabinet speaks
                    </div>
                    <div
                      className="flex flex-col gap-2">
                      <CounselorMarkdown text={checkInResponse} />
                    </div>
                  </div>
                </GlassCard>
                {/* Free members only: what Premium would add to this check-in. */}
                <CheckinPremiumCard kind="evening" />
              </div>
            )}
          </>
        ) : (
          <button
            onClick={handleCheckIn}
            disabled={isLoading}
            className="w-full rounded-2xl px-4 py-4 flex justify-between items-center disabled:opacity-60 disabled:cursor-not-allowed transition-opacity hover:opacity-90"
            style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)' }}
          >
            <div>
              <div
                className="text-[9.5px] tracking-[1.6px] font-bold"
                style={{ fontFamily: 'var(--font-mono, monospace)', color: '#0f1724' }}
              >
                {isLoading ? 'SPEAKING…' : 'SEAL THE DAY'}
              </div>
              <div
                className="text-[18px] font-semibold mt-0.5"
                style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#0f1724' }}
              >
                {isLoading ? 'Your Cabinet speaks…' : 'Close with the Cabinet'}
              </div>
            </div>
            <span className="text-xl font-bold" style={{ color: '#0f1724' }}>→</span>
          </button>
        )}
      </div>

    </div>
  );
}
