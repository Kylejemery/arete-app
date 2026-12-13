'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getUserSettings, getReadingData, saveReadingTarget, upsertReadingData } from '@/lib/db';
import { supabase } from '@/lib/supabase';
import { bookHref, bookKey, getAllBookNotes, getBookNoteCounts, type BookNote } from '@/lib/bookNotes';
import { newestFirst } from '@/lib/readingSessions';
import { readReadingTarget, type ReadingTarget } from '@/lib/readingTarget';
import ReadingTargetCard from '@/components/ReadingTargetCard';
import WeeklyRecapCard from '@/components/WeeklyRecapCard';
import KeepPassagePanel from '@/components/KeepPassagePanel';
import KeptPassageCard from '@/components/KeptPassageCard';
import { latestKeptPassage } from '@/lib/keptPassages';
import { isRecapDay } from '@/lib/weeklyRecap';
import {
  activeReadingSeconds, clearActiveReading, loadActiveReading, saveActiveReading,
} from '@/lib/activeReadingSession';
import { localDate } from '@/lib/yesterday';
import TimerOrbit from '@/components/TimerOrbit';
import GlassCard from '@/components/GlassCard';
import ChapterRule from '@/components/ChapterRule';
import {
  buildFocusLog, cleanSubject, formatFocusTime, startOfDay, subjectChoices,
  todayFocusSeconds, totalsBySubject, MAX_SUBJECT_LENGTH, READING_SUBJECT,
  type FocusSessionRow, type LogEntry,
} from '@/lib/focusLog';
import {
  MIN_LOGGED_SECONDS, addFocusSession, deleteFocusSession, getFocusSessions, updateFocusSession,
} from '@/lib/focusSessions';

interface Book {
  id: string;
  title: string;
  author: string;
  currentPage: number;
}

interface ReadingSession {
  id: string;
  bookId?: string; // set by the mobile app; web sessions match books by title
  bookTitle: string;
  bookAuthor?: string;
  startPage: number;
  endPage: number;
  pagesRead: number;
  duration: number;
  date: string;
  dateFormatted: string;
}

// Focus (pomodoro) lengths in minutes. Same key and shape as the mobile
// app's lib/focusDurations.ts, kept per browser in localStorage.
const FOCUS_DURATIONS_KEY = 'arete:focus_durations';
const MIN_FOCUS_MINUTES = 1;
const MAX_FOCUS_MINUTES = 180;
type FocusMode = 'work' | 'break';
type FocusDurations = Record<FocusMode, number>;
const DEFAULT_FOCUS_DURATIONS: FocusDurations = { work: 25, break: 5 };

function parseFocusMinutes(raw: string | number | undefined): number | null {
  const n = typeof raw === 'number' ? raw : parseInt(String(raw ?? '').trim(), 10);
  if (!Number.isFinite(n)) return null;
  const whole = Math.round(n);
  if (whole < MIN_FOCUS_MINUTES || whole > MAX_FOCUS_MINUTES) return null;
  return whole;
}

function loadFocusDurations(): FocusDurations {
  try {
    const raw = localStorage.getItem(FOCUS_DURATIONS_KEY);
    if (!raw) return DEFAULT_FOCUS_DURATIONS;
    const parsed = JSON.parse(raw);
    return {
      work: parseFocusMinutes(parsed?.work) ?? DEFAULT_FOCUS_DURATIONS.work,
      break: parseFocusMinutes(parsed?.break) ?? DEFAULT_FOCUS_DURATIONS.break,
    };
  } catch {
    return DEFAULT_FOCUS_DURATIONS;
  }
}

function saveFocusDurations(d: FocusDurations) {
  try { localStorage.setItem(FOCUS_DURATIONS_KEY, JSON.stringify(d)); } catch { /* ignore */ }
}

const sessionBelongsTo = (session: ReadingSession, book: Book) =>
  session.bookId ? session.bookId === book.id : session.bookTitle === book.title;

export default function FocusPage() {
  const router = useRouter();

  // Pomodoro timer
  const [mode, setMode] = useState<'work' | 'break'>('work');
  const [timeLeft, setTimeLeft] = useState(DEFAULT_FOCUS_DURATIONS.work * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [sessions, setSessions] = useState(0);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  // Adjustable work/break lengths (minutes).
  const [durations, setDurations] = useState<FocusDurations>(DEFAULT_FOCUS_DURATIONS);
  const [showDurationEdit, setShowDurationEdit] = useState(false);
  const [workMinutesInput, setWorkMinutesInput] = useState(String(DEFAULT_FOCUS_DURATIONS.work));
  const [breakMinutesInput, setBreakMinutesInput] = useState(String(DEFAULT_FOCUS_DURATIONS.break));
  const [durationError, setDurationError] = useState('');

  // Focus sessions: each finished work block is saved with its subject
  // (focus_sessions). Reading sessions are merged in for the log.
  const [focusRows, setFocusRows] = useState<FocusSessionRow[]>([]);
  const [focusSubject, setFocusSubject] = useState('');
  const focusSubjectRef = useRef('');
  const subjectChosenRef = useRef(false);
  const [showSubjectPicker, setShowSubjectPicker] = useState(false);
  const [subjectInput, setSubjectInput] = useState('');
  // The work block in progress; cleared once logged, reset or switched away
  // from, so a block is never logged twice.
  const focusBlockRef = useRef<{ startedAt: number; plannedSeconds: number } | null>(null);
  const [focusSaveError, setFocusSaveError] = useState('');
  // Editing a focus session in the Focus Log.
  const [editingFocusId, setEditingFocusId] = useState<string | null>(null);
  const [editFocusSubject, setEditFocusSubject] = useState('');
  const [editFocusMinutes, setEditFocusMinutes] = useState('');
  const [showAllLog, setShowAllLog] = useState(false);

  // Reading tracker
  const [currentBooks, setCurrentBooks] = useState<Book[]>([]);
  const [readingSessions, setReadingSessions] = useState<ReadingSession[]>([]);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [showAddBook, setShowAddBook] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [isReadingRunning, setIsReadingRunning] = useState(false);
  const [isReadingPaused, setIsReadingPaused] = useState(false);
  const [readingSeconds, setReadingSeconds] = useState(0);
  const [sessionStartPage, setSessionStartPage] = useState(0);
  const [showStartConfig, setShowStartConfig] = useState(false);
  const [startPageInput, setStartPageInput] = useState('');
  const [showEndPageInput, setShowEndPageInput] = useState(false);
  const [endPageInput, setEndPageInput] = useState('');
  // The start page is shown again (editable) when the session ends, so a
  // mistyped number can be corrected before it is saved.
  const [endStartPageInput, setEndStartPageInput] = useState('');
  // Editing a saved session in the Recent Sessions list.
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editStartPage, setEditStartPage] = useState('');
  const [editEndPage, setEditEndPage] = useState('');
  const readingTimerRef = useRef<NodeJS.Timeout | null>(null);
  // The reading clock, as dates (lib/activeReadingSession). Kept in
  // localStorage too, so opening a book's notes and coming back carries on.
  const readingClockRef = useRef<{ startedAt: number; pausedMs: number; pausedAt: number | null } | null>(null);
  // Notes kept on each book's own page (/focus/book), keyed by bookKey().
  const [noteCounts, setNoteCounts] = useState<Record<string, number>>({});
  // Daily reading target (reading_data.reading_target); null when none is set.
  const [readingTarget, setReadingTarget] = useState<ReadingTarget | null>(null);
  // For the weekly recap: every book note, and the finished books list.
  const [allNotes, setAllNotes] = useState<BookNote[]>([]);
  // Passage to keep: the panel in the reading card, and the newest kept quote.
  const [showKeepPassage, setShowKeepPassage] = useState(false);
  const keptPassage = latestKeptPassage(allNotes);
  // A note kept or given its question: put it in (or update it in) the list.
  const mergeNote = (note: BookNote) => {
    setAllNotes(prev => (prev.some(n => n.id === note.id)
      ? prev.map(n => (n.id === note.id ? note : n))
      : [note, ...prev]));
  };
  const [booksRead, setBooksRead] = useState<{ title?: string; author?: string; dateFinished?: string }[]>([]);

  // Saved lengths, once on mount (the timer is never running at mount).
  useEffect(() => {
    const d = loadFocusDurations();
    setDurations(d);
    setTimeLeft(d.work * 60);
  }, []);

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.replace('/login'); return; }
      const [settings, readingData] = await Promise.all([getUserSettings(), getReadingData()]);
      if (!settings?.user_name) { router.replace('/setup'); return; }
      setCurrentBooks((readingData?.current_books || []) as Book[]);
      setReadingSessions(newestFirst((readingData?.reading_sessions || []) as ReadingSession[]));
      setReadingTarget(readReadingTarget(readingData?.reading_target));
      setBooksRead(readingData?.books_read || []);
      getBookNoteCounts().then(setNoteCounts).catch(() => {});
      getAllBookNotes().then(setAllNotes).catch(() => {});
      getFocusSessions().then(rows => {
        setFocusRows(rows);
        // Start from the subject used last, until the member picks one.
        if (!subjectChosenRef.current) {
          const first = subjectChoices(rows)[0] ?? 'Work';
          focusSubjectRef.current = first;
          setFocusSubject(first);
        }
      }).catch(() => {});
    }
    load();
  }, [router]);

  // Pomodoro timer logic
  useEffect(() => {
    if (isRunning) {
      intervalRef.current = setInterval(() => {
        setTimeLeft(t => {
          if (t <= 1) {
            clearInterval(intervalRef.current!);
            setIsRunning(false);
            if (mode === 'work') {
              logWorkBlock(0);
              setSessions(s => s + 1);
              setMode('break');
              return durations.break * 60;
            } else {
              setMode('work');
              return durations.work * 60;
            }
          }
          return t - 1;
        });
      }, 1000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [isRunning, mode, durations]);

  // A reading session started before this page last unmounted (opening a
  // book's notes or All notes is a new page) carries on, paused or running.
  useEffect(() => {
    const kept = loadActiveReading<Book>();
    if (!kept) return;
    readingClockRef.current = { startedAt: kept.startedAt, pausedMs: kept.pausedMs, pausedAt: kept.pausedAt };
    setSelectedBook(kept.book);
    setSessionStartPage(kept.startPage);
    setReadingSeconds(activeReadingSeconds(kept));
    setIsReadingRunning(true);
    setIsReadingPaused(kept.pausedAt != null);
  }, []);

  const keepReading = (startPage: number) => {
    const clock = readingClockRef.current;
    if (!clock || !selectedBook) return;
    saveActiveReading({ book: selectedBook, startPage, ...clock });
  };

  // Reading timer logic: the clock is worked out from dates each tick, so a
  // throttled background tab doesn't lose time.
  useEffect(() => {
    if (isReadingRunning && !isReadingPaused) {
      readingTimerRef.current = setInterval(() => {
        const clock = readingClockRef.current;
        if (clock) setReadingSeconds(activeReadingSeconds(clock));
      }, 1000);
    } else {
      if (readingTimerRef.current) clearInterval(readingTimerRef.current);
    }
    return () => { if (readingTimerRef.current) clearInterval(readingTimerRef.current); };
  }, [isReadingRunning, isReadingPaused]);

  const chooseSubject = (raw: string) => {
    const subject = cleanSubject(raw);
    if (!subject) return false;
    subjectChosenRef.current = true;
    focusSubjectRef.current = subject;
    setFocusSubject(subject);
    setShowSubjectPicker(false);
    setSubjectInput('');
    return true;
  };

  /**
   * Saves the work block in progress with the current subject. `remaining`
   * is the seconds the countdown still had (0 when it ran out). Safe to call
   * twice: the block is taken before anything is awaited.
   */
  const logWorkBlock = (remaining: number) => {
    const block = focusBlockRef.current;
    focusBlockRef.current = null;
    if (!block) return;
    const duration = Math.max(0, block.plannedSeconds - Math.max(0, remaining));
    if (duration < MIN_LOGGED_SECONDS) return;
    addFocusSession({
      subject: focusSubjectRef.current || 'Focus',
      startedAt: new Date(block.startedAt),
      endedAt: new Date(),
      durationSeconds: duration,
      plannedSeconds: block.plannedSeconds,
      source: 'web',
    }).then(row => {
      if (row) {
        setFocusRows(prev => [row, ...prev]);
        setFocusSaveError('');
      } else {
        setFocusSaveError('That focus session could not be saved. Check your connection.');
      }
    });
  };

  const startOrPause = () => {
    if (!isRunning && mode === 'work' && !focusBlockRef.current) {
      focusBlockRef.current = { startedAt: Date.now(), plannedSeconds: timeLeft };
    }
    setIsRunning(r => !r);
  };

  // Ends the work block early: it is logged for the time spent, then the break starts.
  const finishBlockEarly = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setIsRunning(false);
    logWorkBlock(timeLeft);
    setSessions(s => s + 1);
    setMode('break');
    setTimeLeft(durations.break * 60);
  };

  const openFocusEdit = (row: FocusSessionRow) => {
    setEditingFocusId(row.id);
    setEditFocusSubject(row.subject);
    setEditFocusMinutes(String(Math.max(1, Math.round(row.duration_seconds / 60))));
  };

  const saveFocusEdit = async () => {
    if (!editingFocusId) return;
    const subject = cleanSubject(editFocusSubject);
    const minutes = parseInt(editFocusMinutes, 10);
    if (!subject || !Number.isFinite(minutes) || minutes < 1 || minutes > 1440) return;
    const row = await updateFocusSession(editingFocusId, { subject, durationSeconds: minutes * 60 });
    if (!row) return;
    setFocusRows(prev => prev.map(r => (r.id === row.id ? row : r)));
    setEditingFocusId(null);
  };

  const removeFocusSession = async (row: FocusSessionRow) => {
    if (!window.confirm(`Delete this ${row.subject} session from your history?`)) return;
    const ok = await deleteFocusSession(row.id);
    if (!ok) return;
    setFocusRows(prev => prev.filter(r => r.id !== row.id));
    setEditingFocusId(null);
  };

  const resetTimer = () => {
    // A reset block is not logged.
    focusBlockRef.current = null;
    setIsRunning(false);
    setTimeLeft(durations[mode] * 60);
  };

  const openDurationEdit = () => {
    setWorkMinutesInput(String(durations.work));
    setBreakMinutesInput(String(durations.break));
    setDurationError('');
    setShowDurationEdit(true);
  };

  const saveDurations = () => {
    const work = parseFocusMinutes(workMinutesInput);
    const brk = parseFocusMinutes(breakMinutesInput);
    if (work == null || brk == null) {
      setDurationError(`Enter whole minutes between ${MIN_FOCUS_MINUTES} and ${MAX_FOCUS_MINUTES}.`);
      return;
    }
    const next: FocusDurations = { work, break: brk };
    setDurations(next);
    saveFocusDurations(next);
    setShowDurationEdit(false);
    // An idle timer shows the new length right away; a running one finishes
    // its current block and uses the new length from the next one.
    if (!isRunning) setTimeLeft(next[mode] * 60);
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  };

  const addBook = async () => {
    if (!newTitle.trim()) return;
    const book: Book = { id: Date.now().toString(), title: newTitle.trim(), author: newAuthor.trim() || 'Unknown', currentPage: 0 };
    const updated = [...currentBooks, book];
    setCurrentBooks(updated);
    await upsertReadingData({ current_books: updated });
    setNewTitle(''); setNewAuthor('');
    setShowAddBook(false);
  };

  const removeBook = async (id: string) => {
    const updated = currentBooks.filter(b => b.id !== id);
    setCurrentBooks(updated);
    await upsertReadingData({ current_books: updated });
  };

  const finishBook = async (id: string) => {
    const book = currentBooks.find(b => b.id === id);
    if (!book) return;
    const data = await getReadingData();
    const booksRead = data?.books_read || [];
    booksRead.push({ ...book, dateFinished: new Date().toLocaleDateString() });
    const updatedBooks = currentBooks.filter(b => b.id !== id);
    setCurrentBooks(updatedBooks);
    setBooksRead([...booksRead]);
    await upsertReadingData({ current_books: updatedBooks, books_read: booksRead });
  };

  const handleReadingStart = () => {
    if (!selectedBook) return;
    setStartPageInput(selectedBook.currentPage ? String(selectedBook.currentPage) : '');
    setShowStartConfig(true);
  };

  const confirmReadingStart = () => {
    const page = parseInt(startPageInput);
    if (!page || page <= 0) return;
    setSessionStartPage(page);
    setShowStartConfig(false);
    setReadingSeconds(0);
    readingClockRef.current = { startedAt: Date.now(), pausedMs: 0, pausedAt: null };
    if (selectedBook) {
      saveActiveReading({ book: selectedBook, startPage: page, ...readingClockRef.current });
    }
    setIsReadingRunning(true);
    setIsReadingPaused(false);
  };

  const toggleReadingPause = () => {
    const clock = readingClockRef.current;
    if (!clock) { setIsReadingPaused(p => !p); return; }
    const now = Date.now();
    if (clock.pausedAt != null) {
      clock.pausedMs += now - clock.pausedAt;
      clock.pausedAt = null;
      setIsReadingPaused(false);
    } else {
      clock.pausedAt = now;
      setIsReadingPaused(true);
    }
    setReadingSeconds(activeReadingSeconds(clock, now));
    keepReading(sessionStartPage);
  };

  const handleReadingStop = () => {
    const clock = readingClockRef.current;
    if (clock) setReadingSeconds(activeReadingSeconds(clock));
    readingClockRef.current = null;
    clearActiveReading();
    setIsReadingRunning(false);
    setIsReadingPaused(false);
    setEndStartPageInput(String(sessionStartPage));
    setShowEndPageInput(true);
  };

  const saveReadingSession = async () => {
    const endPage = parseInt(endPageInput);
    const startPage = parseInt(endStartPageInput);
    if (!endPage || endPage <= 0 || !startPage || startPage <= 0 || !selectedBook) return;
    setSessionStartPage(startPage);
    const pagesRead = Math.max(0, endPage - startPage);
    const session: ReadingSession = {
      id: Date.now().toString(),
      bookId: selectedBook.id,
      bookTitle: selectedBook.title,
      bookAuthor: selectedBook.author,
      startPage,
      endPage,
      pagesRead,
      duration: readingSeconds,
      // Same local-day form the mobile timer writes; the reading streak on
      // both platforms keys on it.
      date: new Date().toDateString(),
      dateFormatted: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    };
    // New sessions go first, the order the phone app keeps, and build on the
    // stored row rather than the list loaded with the page, so a session saved
    // on the phone since then isn't overwritten. Today's total is the same
    // field the phone's Focus and Progress tabs read.
    const todayDate = localDate(0);
    const fresh = await getReadingData().catch(() => null);
    const baseSessions = fresh ? ((fresh.reading_sessions || []) as ReadingSession[]) : readingSessions;
    const updatedSessions = newestFirst([session, ...baseSessions]);
    setReadingSessions(updatedSessions);
    const baseToday = fresh?.today_reading_date === todayDate ? (fresh.today_reading_seconds ?? 0) : 0;
    const updatedBooks = currentBooks.map(b =>
      b.id === selectedBook.id ? { ...b, currentPage: endPage } : b
    );
    setCurrentBooks(updatedBooks);
    setSelectedBook({ ...selectedBook, currentPage: endPage });
    await upsertReadingData({
      reading_sessions: updatedSessions,
      current_books: updatedBooks,
      today_reading_seconds: baseToday + readingSeconds,
      today_reading_date: todayDate,
    });
    setReadingSeconds(0);
    setEndPageInput('');
    setEndStartPageInput('');
    setShowEndPageInput(false);
  };

  const openSessionEdit = (s: ReadingSession) => {
    setEditingSessionId(s.id);
    setEditStartPage(String(s.startPage ?? ''));
    setEditEndPage(String(s.endPage ?? ''));
  };

  const saveSessionEdit = async () => {
    const target = readingSessions.find(s => s.id === editingSessionId);
    if (!target) return;
    const start = parseInt(editStartPage);
    const end = parseInt(editEndPage);
    if (!start || start <= 0 || !end || end <= 0) return;
    const updatedSessions = readingSessions.map(s =>
      s.id === target.id ? { ...s, startPage: start, endPage: end, pagesRead: Math.max(0, end - start) } : s
    );
    setReadingSessions(updatedSessions);

    // If this is the book's latest session, its end page is the book's
    // current page. Ids are Date.now() strings on both platforms, so the
    // largest id is the most recent regardless of list order.
    let updatedBooks = currentBooks;
    const book = currentBooks.find(b => sessionBelongsTo(target, b));
    if (book) {
      const latestId = Math.max(...updatedSessions.filter(s => sessionBelongsTo(s, book)).map(s => Number(s.id) || 0));
      if (String(latestId) === String(target.id)) {
        updatedBooks = currentBooks.map(b => (b.id === book.id ? { ...b, currentPage: end } : b));
        setCurrentBooks(updatedBooks);
        if (selectedBook?.id === book.id) setSelectedBook({ ...selectedBook, currentPage: end });
      }
    }
    setEditingSessionId(null);
    await upsertReadingData({ reading_sessions: updatedSessions, current_books: updatedBooks });
  };

  // Every focus session, reading included, newest first.
  const focusLog = buildFocusLog(focusRows, readingSessions);
  const focusTodaySeconds = todayFocusSeconds(focusLog);
  const weekTotals = totalsBySubject(focusLog, startOfDay(6));
  const weekTotalSeconds = weekTotals.reduce((sum, t) => sum + t.seconds, 0);
  const shownLog = showAllLog ? focusLog.slice(0, 50) : focusLog.slice(0, 8);
  const formatLogWhen = (e: LogEntry) => {
    const d = new Date(e.at);
    return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
  };

  const pomodoroTotal = durations[mode] * 60;
  const pomodoroElapsed = pomodoroTotal - timeLeft;

  const weeklyRecap = (
    <div className="px-4 pb-4">
      <WeeklyRecapCard
        sessions={readingSessions}
        notes={allNotes}
        finished={booksRead}
        target={readingTarget}
      />
    </div>
  );

  return (
    <div className="min-h-screen pb-8">

      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="px-5 pt-3 pb-5">
        <div
          className="text-[10px] tracking-[1.8px] uppercase mb-1"
          style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
        >
          Chapter III · Concentration
        </div>
        <h1
          className="text-[32px] font-medium leading-none tracking-tight"
          style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}
        >
          The work<br />
          <em style={{ color: '#c9a84c' }}>before you.</em>
        </h1>
      </div>

      <ChapterRule className="mx-5" />

      {/* ── Pomodoro Timer ──────────────────────────────────────── */}
      <div className="px-4 pb-4">
        <GlassCard>
          <div className="p-4">
            <div className="text-[10px] tracking-[1.8px] uppercase mb-4" style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}>
              Focus Session
            </div>

            {/* Mode toggle */}
            <div
              className="flex gap-1 p-1 rounded-xl mb-4"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}
            >
              {(['work', 'break'] as const).map(m => (
                <button
                  key={m}
                  onClick={() => { focusBlockRef.current = null; setMode(m); setTimeLeft(durations[m] * 60); setIsRunning(false); }}
                  className="flex-1 py-2 rounded-lg text-[11px] tracking-[1px] uppercase transition-all"
                  style={
                    mode === m
                      ? { background: '#c9a84c', color: '#0f1724', fontFamily: 'var(--font-mono, monospace)', fontWeight: 700 }
                      : { color: '#9aa0a6', fontFamily: 'var(--font-mono, monospace)' }
                  }
                >
                  {m === 'work' ? `${durations.work} min Work` : `${durations.break} min Break`}
                </button>
              ))}
            </div>

            {/* Adjustable lengths */}
            {showDurationEdit ? (
              <div className="flex flex-col gap-2 mb-4">
                <div className="flex gap-2">
                  {([['work', workMinutesInput, setWorkMinutesInput], ['break', breakMinutesInput, setBreakMinutesInput]] as const).map(([key, value, set]) => (
                    <label key={key} className="flex-1 flex flex-col gap-1">
                      <span
                        className="text-[10px] tracking-[1.4px] uppercase"
                        style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
                      >
                        {key === 'work' ? 'Work (min)' : 'Break (min)'}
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
                        min={MIN_FOCUS_MINUTES}
                        max={MAX_FOCUS_MINUTES}
                        value={value}
                        onChange={e => set(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && saveDurations()}
                      />
                    </label>
                  ))}
                </div>
                {durationError && (
                  <p className="text-[11px]" style={{ color: '#f87171', fontFamily: 'var(--font-mono, monospace)' }}>{durationError}</p>
                )}
                {isRunning && (
                  <p className="text-[11px] italic" style={{ color: '#9aa0a6', fontFamily: 'var(--font-serif, Georgia, serif)' }}>
                    The running block finishes at its current length; the new one applies from the next start.
                  </p>
                )}
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowDurationEdit(false)}
                    className="text-[11px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                    style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={saveDurations}
                    className="rounded-xl px-4 py-1.5 text-[11px] tracking-[1px] uppercase font-bold transition-opacity hover:opacity-90"
                    style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724', fontFamily: 'var(--font-mono, monospace)' }}
                  >
                    Save
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex justify-end mb-3 -mt-2">
                <button
                  onClick={openDurationEdit}
                  className="text-[10px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                  style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
                >
                  Adjust length
                </button>
              </div>
            )}

            {/* Subject of the work block: saved with it when it finishes. */}
            <div className="mb-4">
              <button
                onClick={() => setShowSubjectPicker(v => !v)}
                className="w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl transition-opacity hover:opacity-90"
                style={{ background: 'rgba(201,168,76,0.07)', border: '1px solid rgba(201,168,76,0.3)' }}
                aria-expanded={showSubjectPicker}
              >
                <span className="text-[10px] tracking-[1.4px] uppercase" style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}>
                  Focusing on
                </span>
                <span className="flex-1 text-left truncate text-[15px] font-medium" style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}>
                  {focusSubject || 'Work'}
                </span>
                <span className="text-[10px] tracking-[1px] uppercase" style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}>
                  {showSubjectPicker ? 'Close' : 'Change'}
                </span>
              </button>
              {showSubjectPicker && (
                <div className="flex flex-col gap-2 mt-2">
                  <div className="flex flex-wrap gap-2">
                    {subjectChoices(focusRows).map(option => {
                      const active = option.toLowerCase() === focusSubject.toLowerCase();
                      return (
                        <button
                          key={option}
                          onClick={() => chooseSubject(option)}
                          className="px-3 py-1.5 rounded-full text-[12px] transition-opacity hover:opacity-80"
                          style={active
                            ? { background: '#c9a84c', color: '#0f1724', fontWeight: 700 }
                            : { border: '1px solid rgba(201,168,76,0.35)', color: '#c9a84c' }}
                        >
                          {option}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2">
                    <input
                      className="flex-1 px-3 py-2 rounded-xl text-[14px] outline-none"
                      style={{
                        background: 'rgba(255,255,255,0.05)',
                        border: '1px solid rgba(201,168,76,0.2)',
                        color: '#e6eef8',
                        fontFamily: 'var(--font-sans, system-ui)',
                      }}
                      placeholder="Something else, e.g. Team meeting"
                      maxLength={MAX_SUBJECT_LENGTH}
                      value={subjectInput}
                      onChange={e => setSubjectInput(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && chooseSubject(subjectInput)}
                    />
                    <button
                      onClick={() => chooseSubject(subjectInput)}
                      className="rounded-xl px-4 py-1.5 text-[11px] tracking-[1px] uppercase font-bold transition-opacity hover:opacity-90"
                      style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724', fontFamily: 'var(--font-mono, monospace)' }}
                    >
                      Use
                    </button>
                  </div>
                  <p className="text-[11px] italic" style={{ color: '#9aa0a6', fontFamily: 'var(--font-serif, Georgia, serif)' }}>
                    Reading is logged by the reading timer below.
                  </p>
                </div>
              )}
            </div>

            {/* Orbit timer */}
            <div className="flex justify-center mb-3">
              <TimerOrbit elapsed={pomodoroElapsed} total={pomodoroTotal} isRunning={isRunning} size={200} />
            </div>

            {/* Controls */}
            <div className="flex gap-3 justify-center mb-3">
              <button
                onClick={startOrPause}
                className="rounded-2xl px-8 py-3 font-bold text-[15px] transition-opacity hover:opacity-90"
                style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724' }}
              >
                {isRunning ? 'Pause' : 'Start'}
              </button>
              <button
                onClick={resetTimer}
                className="rounded-2xl px-6 py-3 text-[13px] transition-all hover:opacity-80"
                style={{
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  color: '#9aa0a6',
                  fontFamily: 'var(--font-mono, monospace)',
                }}
              >
                Reset
              </button>
              {isRunning && mode === 'work' && (
                <button
                  onClick={finishBlockEarly}
                  className="rounded-2xl px-6 py-3 text-[13px] transition-all hover:opacity-80"
                  style={{
                    background: 'rgba(201,168,76,0.08)',
                    border: '1px solid rgba(201,168,76,0.35)',
                    color: '#c9a84c',
                    fontFamily: 'var(--font-mono, monospace)',
                  }}
                  title="End this block now and log the time spent"
                >
                  ✓ Done
                </button>
              )}
            </div>

            <p
              className="text-center text-[11px] tracking-[1px] uppercase"
              style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
            >
              Sessions today:{' '}
              <span style={{ color: '#c9a84c', fontWeight: 700 }}>{sessions}</span>
            </p>
            <p
              className="text-center text-[11px] tracking-[1px] uppercase mt-1"
              style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
            >
              Focus today, reading included:{' '}
              <span style={{ color: '#c9a84c', fontWeight: 700 }}>{formatFocusTime(focusTodaySeconds)}</span>
            </p>
            {focusSaveError && (
              <p className="text-center text-[11px] mt-2" style={{ color: '#f87171', fontFamily: 'var(--font-mono, monospace)' }}>
                {focusSaveError}
              </p>
            )}
          </div>
        </GlassCard>
      </div>

      <ChapterRule className="mx-5" />

      {/* ── Daily Target ────────────────────────────────────────── */}
      <div className="px-4 pb-4">
        <ReadingTargetCard
          sessions={readingSessions}
          target={readingTarget}
          onSaveTarget={async next => {
            const ok = await saveReadingTarget(next);
            if (ok) setReadingTarget(next);
            return ok;
          }}
        />
      </div>

      {/* ── Weekly Recap, brought up under the target on Sundays ───── */}
      {isRecapDay() && readingSessions.length > 0 && weeklyRecap}

      {/* ── Reading Timer ───────────────────────────────────────── */}
      <div className="px-4 pb-4">
        <GlassCard>
          <div className="p-4">
            <div className="text-[10px] tracking-[1.8px] uppercase mb-3" style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}>
              Reading Session
            </div>

            {/* Timer display */}
            <div className="text-center mb-4">
              <div
                className="text-[40px] font-medium leading-none"
                style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e3c77a' }}
              >
                {formatTime(readingSeconds)}
              </div>
              <p
                className="text-[11px] mt-1.5 tracking-[0.5px]"
                style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
              >
                {selectedBook
                  ? `${selectedBook.title}${isReadingRunning
                      ? ` · from p.${sessionStartPage}`
                      : selectedBook.currentPage ? ` · p.${selectedBook.currentPage}` : ''}`
                  : 'Select a book below to start'}
              </p>
            </div>

            {/* Reading controls */}
            {showStartConfig ? (
              <div className="flex flex-col gap-2 mb-4">
                <p
                  className="text-[13px] font-medium"
                  style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}
                >
                  Starting page — {selectedBook?.title}
                </p>
                <input
                  className="px-4 py-3 rounded-xl text-[14px] outline-none"
                  style={{
                    background: 'rgba(255,255,255,0.05)',
                    border: '1px solid rgba(201,168,76,0.2)',
                    color: '#e6eef8',
                    fontFamily: 'var(--font-sans, system-ui)',
                  }}
                  type="number"
                  placeholder={`Current page (${selectedBook?.currentPage || 1})`}
                  value={startPageInput}
                  onChange={e => setStartPageInput(e.target.value)}
                  autoFocus
                  onKeyDown={e => e.key === 'Enter' && confirmReadingStart()}
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowStartConfig(false)}
                    className="text-[11px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                    style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={confirmReadingStart}
                    className="rounded-xl px-4 py-1.5 text-[11px] tracking-[1px] uppercase font-bold transition-opacity hover:opacity-90"
                    style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724', fontFamily: 'var(--font-mono, monospace)' }}
                  >
                    Start ▶
                  </button>
                </div>
              </div>
            ) : showEndPageInput ? (
              <div className="flex flex-col gap-2 mb-4">
                <p
                  className="text-[13px] font-medium"
                  style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}
                >
                  Started on page
                </p>
                <input
                  className="px-4 py-3 rounded-xl text-[14px] outline-none"
                  style={{
                    background: 'rgba(255,255,255,0.05)',
                    border: '1px solid rgba(201,168,76,0.2)',
                    color: '#e6eef8',
                    fontFamily: 'var(--font-sans, system-ui)',
                  }}
                  type="number"
                  placeholder="Starting page"
                  value={endStartPageInput}
                  onChange={e => setEndStartPageInput(e.target.value)}
                />
                <p
                  className="text-[13px] font-medium"
                  style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}
                >
                  What page did you stop on?
                </p>
                <input
                  className="px-4 py-3 rounded-xl text-[14px] outline-none"
                  style={{
                    background: 'rgba(255,255,255,0.05)',
                    border: '1px solid rgba(201,168,76,0.2)',
                    color: '#e6eef8',
                    fontFamily: 'var(--font-sans, system-ui)',
                  }}
                  type="number"
                  placeholder="Ending page"
                  value={endPageInput}
                  onChange={e => setEndPageInput(e.target.value)}
                  autoFocus
                  onKeyDown={e => e.key === 'Enter' && saveReadingSession()}
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => { setShowEndPageInput(false); setEndPageInput(''); setEndStartPageInput(''); }}
                    className="text-[11px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                    style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={saveReadingSession}
                    className="rounded-xl px-4 py-1.5 text-[11px] tracking-[1px] uppercase font-bold transition-opacity hover:opacity-90"
                    style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724', fontFamily: 'var(--font-mono, monospace)' }}
                  >
                    Save Session
                  </button>
                </div>
              </div>
            ) : isReadingRunning ? (
              <div className="flex gap-2 justify-center mb-4">
                <button
                  onClick={toggleReadingPause}
                  className="rounded-2xl px-6 py-2.5 font-bold text-[13px] transition-opacity hover:opacity-90"
                  style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724' }}
                >
                  {isReadingPaused ? 'Resume' : 'Pause'}
                </button>
                <button
                  onClick={handleReadingStop}
                  className="rounded-2xl px-6 py-2.5 font-bold text-[13px] transition-opacity hover:opacity-90"
                  style={{ background: 'rgba(248,113,113,0.15)', border: '1px solid rgba(248,113,113,0.3)', color: '#f87171' }}
                >
                  Stop
                </button>
              </div>
            ) : (
              <div className="flex justify-center mb-4">
                <button
                  onClick={handleReadingStart}
                  disabled={!selectedBook}
                  className="rounded-2xl px-8 py-2.5 font-bold text-[13px] transition-opacity hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724' }}
                >
                  {selectedBook ? 'Start Reading' : 'Select a book below'}
                </button>
              </div>
            )}

            {/* Passage to keep */}
            {showKeepPassage ? (
              <KeepPassagePanel
                books={currentBooks}
                initialBookId={selectedBook?.id ?? null}
                onClose={() => setShowKeepPassage(false)}
                onKept={note => {
                  mergeNote(note);
                  setNoteCounts(prev => ({ ...prev, [note.book_key]: (prev[note.book_key] ?? 0) + 1 }));
                }}
                onUpdated={mergeNote}
              />
            ) : currentBooks.length > 0 && !showStartConfig && !showEndPageInput ? (
              <div className="flex justify-center -mt-1 mb-4">
                <button
                  onClick={() => setShowKeepPassage(true)}
                  className="text-[10px] tracking-[1.2px] uppercase transition-opacity hover:opacity-70"
                  style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
                  title="Keep a line from what you're reading, and get a question from your Cabinet"
                >
                  + Keep a passage
                </button>
              </div>
            ) : null}

            {/* Book list */}
            <div className="flex justify-between items-center mb-2">
              <span
                className="text-[10px] tracking-[1.4px] uppercase"
                style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
              >
                Currently Reading
              </span>
              <div className="flex items-center gap-4">
                <button
                  onClick={() => router.push('/focus/notes')}
                  className="text-[10px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                  style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
                  title="Every note card, across all your books"
                >
                  All notes
                </button>
                <button
                  onClick={() => setShowAddBook(s => !s)}
                  className="text-[10px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                  style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
                >
                  + Add Book
                </button>
              </div>
            </div>

            {showAddBook && (
              <div className="flex flex-col gap-2 mb-3">
                <input
                  className="px-4 py-3 rounded-xl text-[14px] outline-none"
                  style={{
                    background: 'rgba(255,255,255,0.05)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    color: '#e6eef8',
                    fontFamily: 'var(--font-sans, system-ui)',
                  }}
                  placeholder="Book title…"
                  value={newTitle}
                  onChange={e => setNewTitle(e.target.value)}
                  autoFocus
                />
                <input
                  className="px-4 py-3 rounded-xl text-[14px] outline-none"
                  style={{
                    background: 'rgba(255,255,255,0.05)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    color: '#e6eef8',
                    fontFamily: 'var(--font-sans, system-ui)',
                  }}
                  placeholder="Author…"
                  value={newAuthor}
                  onChange={e => setNewAuthor(e.target.value)}
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => setShowAddBook(false)}
                    className="text-[11px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                    style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={addBook}
                    className="rounded-xl px-4 py-1.5 text-[11px] tracking-[1px] uppercase font-bold transition-opacity hover:opacity-90"
                    style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724', fontFamily: 'var(--font-mono, monospace)' }}
                  >
                    Add
                  </button>
                </div>
              </div>
            )}

            {currentBooks.length === 0 ? (
              <p
                className="text-[13px] italic"
                style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#9aa0a6' }}
              >
                No books in progress. Add one to track your reading.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {currentBooks.map(book => (
                  <button
                    key={book.id}
                    onClick={() => !isReadingRunning && setSelectedBook(book)}
                    disabled={isReadingRunning}
                    className="w-full text-left flex items-center gap-2 px-3 py-3 rounded-xl transition-all disabled:opacity-60"
                    style={{
                      background: selectedBook?.id === book.id ? 'rgba(201,168,76,0.08)' : 'rgba(255,255,255,0.03)',
                      border: `1px solid ${selectedBook?.id === book.id ? 'rgba(201,168,76,0.3)' : 'rgba(255,255,255,0.07)'}`,
                    }}
                  >
                    <div className="flex-1 min-w-0">
                      <p
                        className="text-[14px] font-medium truncate"
                        style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}
                      >
                        {book.title}
                      </p>
                      <p
                        className="text-[11px]"
                        style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
                      >
                        {book.author} · p.{book.currentPage}
                      </p>
                    </div>
                    {selectedBook?.id === book.id && (
                      <span style={{ color: '#c9a84c', fontSize: 13 }}>✓</span>
                    )}
                    {!isReadingRunning && (
                      <div className="flex gap-3 flex-shrink-0" onClick={e => e.stopPropagation()}>
                        <span
                          onClick={() => router.push(bookHref({ key: bookKey(book), title: book.title, author: book.author }))}
                          className="text-[10px] tracking-[1px] uppercase cursor-pointer transition-opacity hover:opacity-70"
                          style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
                          title={`Notes for ${book.title}`}
                        >
                          Notes{noteCounts[bookKey(book)] ? ` · ${noteCounts[bookKey(book)]}` : ''}
                        </span>
                        <span
                          onClick={() => finishBook(book.id)}
                          className="text-[10px] tracking-[1px] uppercase cursor-pointer transition-opacity hover:opacity-70"
                          style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
                        >
                          Finished
                        </span>
                        <span
                          onClick={() => removeBook(book.id)}
                          className="text-[10px] cursor-pointer transition-colors hover:text-red-400"
                          style={{ color: '#9aa0a6' }}
                        >
                          ✕
                        </span>
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </GlassCard>
      </div>

      {/* ── Passage you kept ────────────────────────────────────── */}
      {keptPassage && <KeptPassageCard note={keptPassage} onUpdated={mergeNote} />}

      {/* ── Weekly Recap ────────────────────────────────────────── */}
      {!(isRecapDay() && readingSessions.length > 0) && weeklyRecap}

      {/* ── Recent Reading ──────────────────────────────────────── */}
      {readingSessions.length > 0 && (
        <div className="px-4 pb-4">
          <GlassCard>
            <div className="p-4">
              <div className="text-[10px] tracking-[1.8px] uppercase mb-3" style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}>
                Recent Reading
              </div>
              <div className="flex flex-col gap-3">
                {readingSessions.slice(0, 5).map(s => (
                  editingSessionId === s.id ? (
                    <div key={s.id} className="flex flex-col gap-2">
                      <p
                        className="text-[14px] font-medium"
                        style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}
                      >
                        {s.bookTitle} <span className="text-[10px]" style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}>· {s.dateFormatted}</span>
                      </p>
                      <div className="flex gap-2">
                        {([['Started on page', editStartPage, setEditStartPage], ['Stopped on page', editEndPage, setEditEndPage]] as const).map(([label, value, set]) => (
                          <label key={label} className="flex-1 flex flex-col gap-1">
                            <span
                              className="text-[10px] tracking-[1.4px] uppercase"
                              style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
                            >
                              {label}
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
                              value={value}
                              onChange={e => set(e.target.value)}
                              onKeyDown={e => e.key === 'Enter' && saveSessionEdit()}
                            />
                          </label>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setEditingSessionId(null)}
                          className="text-[11px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                          style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
                        >
                          Cancel
                        </button>
                        <button
                          onClick={saveSessionEdit}
                          className="rounded-xl px-4 py-1.5 text-[11px] tracking-[1px] uppercase font-bold transition-opacity hover:opacity-90"
                          style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724', fontFamily: 'var(--font-mono, monospace)' }}
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                  <div key={s.id} className="flex items-center justify-between">
                    <div>
                      <p
                        className="text-[14px] font-medium"
                        style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}
                      >
                        {s.bookTitle}
                      </p>
                      <p
                        className="text-[10px] mt-0.5"
                        style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
                      >
                        {s.dateFormatted} · pp.{s.startPage}–{s.endPage}
                        {' '}
                        <button
                          onClick={() => openSessionEdit(s)}
                          className="underline underline-offset-2 transition-opacity hover:opacity-70"
                          style={{ color: '#c9a84c' }}
                          aria-label="Edit this session's page numbers"
                        >
                          edit
                        </button>
                      </p>
                    </div>
                    <div className="text-right">
                      <p
                        className="text-[14px] font-medium"
                        style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#c9a84c' }}
                      >
                        {s.pagesRead} pages
                      </p>
                      <p
                        className="text-[10px]"
                        style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
                      >
                        {Math.floor(s.duration / 60)} min
                      </p>
                    </div>
                  </div>
                  )
                ))}
              </div>
            </div>
          </GlassCard>
        </div>
      )}

      {/* ── Focus Log: every session, reading included ──────────── */}
      {focusLog.length > 0 && (
        <div className="px-4 pb-4">
          <GlassCard>
            <div className="p-4">
              <div className="text-[10px] tracking-[1.8px] uppercase mb-1" style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}>
                Focus Log
              </div>
              {weekTotals.length > 0 && (
                <div className="mb-4">
                  <p className="text-[11px] mb-2" style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}>
                    {formatFocusTime(weekTotalSeconds)} over the last 7 days
                  </p>
                  <div className="flex flex-col gap-2">
                    {weekTotals.map(t => (
                      <div key={t.subject}>
                        <div className="flex justify-between gap-3 text-[13px] mb-1">
                          <span className="truncate" style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}>
                            {t.subject === READING_SUBJECT ? '📖 ' : ''}{t.subject}
                          </span>
                          <span style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}>{formatFocusTime(t.seconds)}</span>
                        </div>
                        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(201,168,76,0.15)' }}>
                          <div
                            className="h-full rounded-full"
                            style={{
                              background: '#c9a84c',
                              width: `${Math.max(4, Math.round((t.seconds / Math.max(1, weekTotals[0].seconds)) * 100))}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex flex-col gap-3">
                {shownLog.map(e => (
                  e.focus && editingFocusId === e.focus.id ? (
                    <div key={e.key} className="flex flex-col gap-2">
                      <div className="flex gap-2">
                        <label className="flex-[2] flex flex-col gap-1">
                          <span className="text-[10px] tracking-[1.4px] uppercase" style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}>Subject</span>
                          <input
                            className="px-3 py-2 rounded-xl text-[14px] outline-none"
                            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(201,168,76,0.2)', color: '#e6eef8', fontFamily: 'var(--font-sans, system-ui)' }}
                            maxLength={MAX_SUBJECT_LENGTH}
                            value={editFocusSubject}
                            onChange={ev => setEditFocusSubject(ev.target.value)}
                            onKeyDown={ev => ev.key === 'Enter' && saveFocusEdit()}
                          />
                        </label>
                        <label className="flex-1 flex flex-col gap-1">
                          <span className="text-[10px] tracking-[1.4px] uppercase" style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}>Minutes</span>
                          <input
                            className="px-3 py-2 rounded-xl text-[14px] outline-none"
                            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(201,168,76,0.2)', color: '#e6eef8', fontFamily: 'var(--font-sans, system-ui)' }}
                            type="number"
                            min={1}
                            max={1440}
                            value={editFocusMinutes}
                            onChange={ev => setEditFocusMinutes(ev.target.value)}
                            onKeyDown={ev => ev.key === 'Enter' && saveFocusEdit()}
                          />
                        </label>
                      </div>
                      <div className="flex gap-2 items-center">
                        <button
                          onClick={() => setEditingFocusId(null)}
                          className="text-[11px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                          style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}
                        >
                          Cancel
                        </button>
                        <button
                          onClick={saveFocusEdit}
                          className="rounded-xl px-4 py-1.5 text-[11px] tracking-[1px] uppercase font-bold transition-opacity hover:opacity-90"
                          style={{ background: 'linear-gradient(135deg, #e3c77a, #8a6f27)', color: '#0f1724', fontFamily: 'var(--font-mono, monospace)' }}
                        >
                          Save
                        </button>
                        <button
                          onClick={() => removeFocusSession(e.focus!)}
                          className="ml-auto text-[11px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                          style={{ fontFamily: 'var(--font-mono, monospace)', color: '#f87171' }}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div key={e.key} className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[14px] font-medium truncate" style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#e6eef8' }}>
                          {e.kind === 'reading' ? `📖 ${READING_SUBJECT}` : e.subject}
                        </p>
                        <p className="text-[10px] mt-0.5 truncate" style={{ fontFamily: 'var(--font-mono, monospace)', color: '#9aa0a6' }}>
                          {formatLogWhen(e)}
                          {e.kind === 'reading' && e.reading?.bookTitle ? ` · ${e.reading.bookTitle}` : ''}
                          {e.focus?.planned_seconds != null && e.seconds < e.focus.planned_seconds - 30 ? ' · ended early' : ''}
                          {e.focus && (
                            <>
                              {' '}
                              <button
                                onClick={() => openFocusEdit(e.focus!)}
                                className="underline underline-offset-2 transition-opacity hover:opacity-70"
                                style={{ color: '#c9a84c' }}
                                aria-label={`Edit this ${e.subject} session`}
                              >
                                edit
                              </button>
                            </>
                          )}
                        </p>
                      </div>
                      <p className="text-[14px] font-medium shrink-0" style={{ fontFamily: 'var(--font-serif, Georgia, serif)', color: '#c9a84c' }}>
                        {formatFocusTime(e.seconds)}
                      </p>
                    </div>
                  )
                ))}
              </div>
              {focusLog.length > 8 && (
                <button
                  onClick={() => setShowAllLog(v => !v)}
                  className="mt-3 text-[11px] tracking-[1px] uppercase transition-opacity hover:opacity-70"
                  style={{ fontFamily: 'var(--font-mono, monospace)', color: '#c9a84c' }}
                >
                  {showAllLog ? 'Show less' : 'Show more'}
                </button>
              )}
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
