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
} from '@/lib/db';
import { supabase } from '@/lib/supabase';
import { sendCheckInToCabinet } from '@/lib/claudeService';
import { logEvent } from '@/lib/events';
import { intentionQuestion } from '@/lib/intentionQuestion';
import { NEUTRAL_DEFAULTS_SINCE, NEUTRAL_MORNING_DEFAULTS } from '@/lib/checkinDefaults';

function defaultTasksFor(createdAt: string | null): Task[] {
  const t = createdAt ? Date.parse(createdAt) : NaN;
  if (Number.isFinite(t) && t < Date.parse(NEUTRAL_DEFAULTS_SINCE)) return LEGACY_DEFAULT_TASKS;
  return NEUTRAL_MORNING_DEFAULTS.map((d, i) => ({ id: `default-${i + 1}`, title: d.title, done: false }));
}
import GlassCard from '@/components/GlassCard';
import CounselorMarkdown from '@/components/CounselorMarkdown';
import CheckinPremiumCard from '@/components/CheckinPremiumCard';
import ChapterRule from '@/components/ChapterRule';

// The quote this page shows. Passed into the check-in prompt so the Cabinet is
// told about the affirmation the user actually saw (R4).
const MORNING_QUOTE_TEXT = 'When you arise in the morning, think of what a privilege it is to be alive — to think, to enjoy, to love.';
const MORNING_QUOTE = `${MORNING_QUOTE_TEXT} — Marcus Aurelius`;

interface Task {
  id: string;
  title: string;
  done: boolean;
}

// Accounts created before run B (Part B4) keep these; newer accounts get the
// neutral defaults in lib/checkinDefaults.ts.
const LEGACY_DEFAULT_TASKS: Task[] = [
  { id: 'default-1', title: 'Eat Breakfast', done: false },
  { id: 'default-2', title: 'Meditate',      done: false },
];

const DONE_STORAGE_KEY = 'arete_morning_done_ids';
// Pre-Sept-2026 builds kept the intention under this localStorage key, which
// never rolled over with the day. It now lives on today's check_ins row; the
// old key is cleared on load so the stale sentence stops reappearing.
const LEGACY_INTENTION_KEY = 'arete_morning_intention';
const INTENTION_SAVE_DEBOUNCE_MS = 600;

export default function MorningPage() {
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [usingDefaults, setUsingDefaults] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [showAddInput, setShowAddInput] = useState(false);
  const [intention, setIntention] = useState('');
  // Activation Part 5: the intention asked in the voice of today's
  // daily-question counselor, else the first member of the Cabinet.
  const [intentionAsk, setIntentionAsk] = useState(intentionQuestion(null));
  const [checkInResponse, setCheckInResponse] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [checkInDone, setCheckInDone] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // Used by the visibility-change effect to detect a date change while
  // the tab is in the background.
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const loadedDateRef = useRef('');
  const intentionSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingIntention = useRef<string | null>(null);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace('/login'); return; }
      const settings = await getUserSettings();
      if (!settings?.user_name) { router.replace('/setup'); return; }

      const [templates, checkin] = await Promise.all([
        getRoutineTemplates('morning'),
        getTodayCheckin(),
      ]);

      // Task state: prefer Supabase row (cross-platform sync), fall back to templates/defaults
      const dbTasks = checkin?.morning_tasks as Task[] | null;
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
          settings.morning_tasks?.length > 0
            ? (settings.morning_tasks as Task[]).map(t => ({ ...t, done: false }))
            : defaultTasksFor(user?.created_at ?? null);
        setTasks(fallback);
        setUsingDefaults(true);
      }

      if (checkin?.morning_done) setCheckInDone(true);
      if (checkin?.cabinet_morning_response)
        setCheckInResponse(checkin.cabinet_morning_response as string);

      // Today's intention comes from today's row, so it is blank on a new
      // day and shared with the mobile app.
      setIntention(((checkin?.intention as string | null) ?? '').toString());
      {
        const dq = (checkin?.daily_question_counselor as string | null | undefined) ?? null;
        const first = Array.isArray(settings.cabinet_members) && settings.cabinet_members.length > 0 ? settings.cabinet_members[0] : null;
        setIntentionAsk(intentionQuestion(dq || first));
      }
      if (typeof window !== 'undefined') {
        try { localStorage.removeItem(LEGACY_INTENTION_KEY); } catch { /* ignore */ }
      }

      // Record the calendar date this data was loaded for, so the
      // visibility-change effect can detect when the day has rolled over.
      loadedDateRef.current = new Date().toLocaleDateString('en-CA');
      setLoaded(true);
    }
    load();
  // refreshTrigger is intentionally included: incrementing it forces a
  // re-fetch when the visibility-change effect detects a new calendar day.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, refreshTrigger]);

  // Re-fetch when the user returns to this tab on a new calendar day
  // (handles the case where the app was left open overnight).
  useEffect(() => {
    function handleVisibility() {
      if (document.visibilityState !== 'visible') return;
      const today = new Date().toLocaleDateString('en-CA');
      if (loadedDateRef.current && today !== loadedDateRef.current) {
        setRefreshTrigger(n => n + 1);
      }
    }
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const persistDone = (updatedTasks: Task[]) => {
    if (typeof window !== 'undefined') {
      const doneIds = updatedTasks.filter(t => t.done).map(t => t.id);
      localStorage.setItem(DONE_STORAGE_KEY, JSON.stringify(doneIds));
    }
  };

  // R15: toggle saves run one after another on this chain. Two quick ticks
  // used to fire two upserts at once, and when the first landed last the row
  // read "1 of 2" while the page showed 2 of 2. The send handler waits on the
  // same chain, and the button is held while a save is pending.
  const taskSaveChain = useRef<Promise<void>>(Promise.resolve());
  const [pendingTaskSaves, setPendingTaskSaves] = useState(0);

  const toggleTask = (id: string) => {
    const updated = tasks.map(t => t.id === id ? { ...t, done: !t.done } : t);
    setTasks(updated);
    persistDone(updated);
    const allDone = updated.length > 0 && updated.every(t => t.done);
    setPendingTaskSaves(n => n + 1);
    taskSaveChain.current = taskSaveChain.current
      .then(async () => {
        await upsertTodayCheckin({ morning_tasks: updated, morning_done: allDone });
        if (allDone) await incrementStreak();
      })
      .catch(() => { /* upsertTodayCheckin logs its own errors */ })
      .finally(() => setPendingTaskSaves(n => n - 1));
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

    const template = await addRoutineTemplate('morning', title, undefined, tasks.length);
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

  // Also the Retry handler: nothing is saved to cabinet_morning_response
  // unless the Cabinet really answered, so the column stays null after a
  // failure and a second attempt is always possible.
  const handleCheckIn = async () => {
    setIsLoading(true);
    const isRetry = checkInDone;
    try {
      // R15: let every tick land first, then tell the Cabinet exactly what
      // the page shows rather than re-reading the row.
      await taskSaveChain.current;
      await flushIntention();
      const result = await sendCheckInToCabinet('morning', { affirmation: MORNING_QUOTE, tasks, intention });
      // The routine is complete either way; only a real reply is ever stored.
      await upsertTodayCheckin(
        result.ok ? { cabinet_morning_response: result.text, morning_done: true } : { morning_done: true }
      );
      await incrementStreak();
      setCheckInDone(true);
      if (result.ok) setCheckInResponse(result.text);
      if (!isRetry || result.ok) logEvent('checkin_completed', { kind: 'morning', cabinet_replied: result.ok, retry: isRetry });
      if (!result.ok) logEvent('checkin_cabinet_failed', { kind: 'morning', reason: result.reason, status: result.status });
    } catch {
      logEvent('checkin_cabinet_failed', { kind: 'morning', reason: 'exception' });
    } finally {
      setIsLoading(false);
    }
  };

  // Persist to today's check_ins row, debounced while typing and flushed on
  // blur so a sentence typed just before navigating away still lands.
  const flushIntention = async () => {
    if (intentionSaveTimer.current) {
      clearTimeout(intentionSaveTimer.current);
      intentionSaveTimer.current = null;
    }
    const value = pendingIntention.current;
    pendingIntention.current = null;
    if (value === null) return;
    await upsertTodayCheckin({ intention: value.trim() || null });
  };

  const saveIntention = (value: string) => {
    setIntention(value);
    pendingIntention.current = value;
    if (intentionSaveTimer.current) clearTimeout(intentionSaveTimer.current);
    intentionSaveTimer.current = setTimeout(() => { flushIntention(); }, INTENTION_SAVE_DEBOUNCE_MS);
  };

  // Flush a pending save when the page unmounts (navigating away mid-sentence).
  useEffect(() => () => { flushIntention(); }, []);

  const doneCount = tasks.filter(t => t.done).length;
  const totalCount = tasks.length;
  const pct = totalCount > 0 ? doneCount / totalCount : 0;

  if (!loaded) return null;

  return (
    <div className="min-h-screen pb-8">

      {/* ── Header ────────────────────────────────────────────────── */}
      <div className="px-5 pt-3 pb-5">
        <div
          className="text-[10px] tracking-[1.8px] uppercase mb-1"
          style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
        >
          Chapter I · Aurora
        </div>
        <h1
          className="text-[32px] font-medium leading-none tracking-tight"
          style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}
        >
          The morning<br />
          <em style={{ color: '#c9a84c' }}>before you.</em>
        </h1>
      </div>

      {/* ── Marcus Quote ──────────────────────────────────────────── */}
      <div className="px-5 pb-4">
        <div className="border-l border-arete-gold pl-4 py-1">
          <p
            className="italic text-[15px] opacity-90 leading-relaxed"
            style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}
          >
            &ldquo;{MORNING_QUOTE_TEXT}&rdquo;
          </p>
          <div
            className="text-[9.5px] tracking-[1.4px] uppercase mt-2"
            style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
          >
            Marcus Aurelius
          </div>
        </div>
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
        {/* Segmented track */}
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
            {/* Check circle */}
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

            {/* Remove — visible on hover (md+) or always on mobile */}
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

      <ChapterRule className="mx-5" />

      {/* ── Intention Card ────────────────────────────────────────── */}
      <div className="px-4 pt-1 pb-4">
        <GlassCard accent>
          <div className="p-4">
            <div className="flex items-center gap-2.5 mb-2.5">
              <span style={{ color: '#c9a84c', fontSize: 18 }}>✦</span>
              <span
                className="text-[10px] tracking-[1.6px] uppercase"
                style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
              >
                {intentionAsk.name} asks
              </span>
            </div>
            <p
              className="text-[16px] leading-relaxed mb-2"
              style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}
            >
              {intentionAsk.question}
            </p>
            <textarea
              className="w-full bg-transparent italic text-[17px] leading-relaxed resize-none outline-none min-h-[48px]"
              style={{
                fontFamily: 'var(--font-serif, Georgia, serif)',
                color: intention ? '#e6eef8' : '#9aa0a6',
              }}
              placeholder="One sentence is enough."
              value={intention}
              onChange={e => saveIntention(e.target.value)}
              onBlur={flushIntention}
              rows={2}
            />
          </div>
        </GlassCard>
      </div>

      <ChapterRule className="mx-5" />

      {/* ── Cabinet Check-in ──────────────────────────────────────── */}
      <div className="px-4 pb-4">
        {checkInDone ? (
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
                  Morning Complete
                </div>
                <div
                  className="text-[14px] mt-0.5"
                  style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#9aa0a6' }}
                >
                  {checkInResponse ? 'Your Cabinet has spoken.' : 'Your routine is recorded.'}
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
                  disabled={isLoading || pendingTaskSaves > 0}
                  className="text-[12px] font-semibold px-4 py-2 rounded-lg disabled:opacity-50 flex-shrink-0"
                  style={{ background: 'rgba(201,168,76,0.13)', border: '1px solid rgba(201,168,76,0.53)', color: '#c9a84c' }}
                >
                  Retry
                </button>
              </div>
            )}
            {/* R8: a reply that ends in a question wants an answer; otherwise a
                quiet pointer to tonight. Day one never ends by sending the
                user away. */}
            {checkInResponse && (
              <div className="px-4 pb-4">
                {checkInResponse.trim().endsWith('?') ? (
                  <button
                    onClick={() => { logEvent('checkin_continue_tapped', { kind: 'morning' }); router.push('/cabinet?focus=1'); }}
                    className="w-full rounded-xl px-4 py-3 text-[13px] font-semibold"
                    style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724' }}
                  >
                    Continue in the Cabinet
                  </button>
                ) : (
                  <p className="text-[13px] italic" style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#9aa0a6' }}>
                    Close the day with them tonight.
                  </p>
                )}
              </div>
            )}
          </GlassCard>
        ) : (
          <button
            onClick={handleCheckIn}
            disabled={isLoading || pendingTaskSaves > 0}
            className="w-full rounded-2xl px-4 py-4 flex justify-between items-center disabled:opacity-60 disabled:cursor-not-allowed transition-opacity hover:opacity-90"
            style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)' }}
          >
            <div>
              <div
                className="text-[9.5px] tracking-[1.6px] font-bold"
                style={{ fontFamily: 'var(--font-mono, monospace)', color: '#0f1724' }}
              >
                {isLoading ? 'SPEAKING…' : pendingTaskSaves > 0 ? 'SAVING…' : 'SEND TO CABINET'}
              </div>
              <div
                className="text-[18px] font-semibold mt-0.5"
                style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#0f1724' }}
              >
                {isLoading ? 'Your Cabinet speaks…' : pendingTaskSaves > 0 ? 'Saving…' : 'Begin with the Cabinet ☀️'}
              </div>
            </div>
            <span className="text-xl font-bold" style={{ color: '#0f1724' }}>→</span>
          </button>
        )}
      </div>

      {/* ── Cabinet Response ──────────────────────────────────────── */}
      {checkInResponse && (
        <div className="px-4 pb-4">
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
          <CheckinPremiumCard kind="morning" />
        </div>
      )}

    </div>
  );
}
