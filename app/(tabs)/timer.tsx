import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    Alert, AppState, AppStateStatus, KeyboardAvoidingView, Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';
// Reinstated post-crash-resolution (see settings.tsx note). No module-scope
// calls into this module — effects/handlers only.
import * as Notifications from 'expo-notifications';
import { useSwipeNavigation } from '../../hooks/useSwipeNavigation';
import { getReadingData, saveReadingTarget, upsertReadingData } from '@/lib/db';
import { newestFirst } from '@/lib/readingSessions';
import { readReadingTarget, type ReadingTarget } from '@/lib/readingTarget';
import ReadingTargetCard from '@/components/ReadingTargetCard';
import WeeklyRecapCard from '@/components/WeeklyRecapCard';
import KeepPassageSheet from '@/components/KeepPassageSheet';
import KeptPassageCard from '@/components/KeptPassageCard';
import { latestKeptPassage } from '@/lib/keptPassages';
import { isRecapDay } from '@/lib/weeklyRecap';
import { bookKey, getAllBookNotes, getBookNoteCounts, type BookNote } from '@/lib/bookNotes';
import { startFocusBlock, stopFocusBlock } from '@/lib/attend';
import { endTimerActivity, showTimerActivity } from '@/lib/liveActivity';
import {
  activeReadingSeconds, clearActiveReading, loadActiveReading, peekActiveReading,
  saveActiveReading, type ActiveReading,
} from '@/lib/activeReadingSession';
import { getPomodoroCountToday, setPomodoroCountToday } from '@/lib/cabinetSignals';
import {
  DEFAULT_FOCUS_DURATIONS, MAX_FOCUS_MINUTES, MIN_FOCUS_MINUTES,
  getFocusDurations, parseFocusMinutes, setFocusDurations,
  type FocusDurations, type FocusMode,
} from '@/lib/focusDurations';
import {
  buildFocusLog, cleanSubject, formatFocusTime, startOfDay, subjectChoices,
  todayFocusSeconds, totalsBySubject, MAX_SUBJECT_LENGTH, READING_SUBJECT,
  type FocusSessionRow, type LogEntry,
} from '@/lib/focusLog';
import {
  MIN_LOGGED_SECONDS, addFocusSession, deleteFocusSession, getFocusSessions, updateFocusSession,
} from '@/lib/focusSessions';

// The timer owns exactly one scheduled notification, under this identifier.
// Every schedule and cancel runs through one queue, in the order the user
// acted: a pause tapped while the start is still scheduling cancels after it,
// never before it.
const TIMER_NOTIFICATION_ID = 'focus-timer-complete';
let timerNotificationOps: Promise<unknown> = Promise.resolve();
function queueTimerNotification(op: () => Promise<unknown>): Promise<unknown> {
  const run = timerNotificationOps.then(op, op).catch(() => {});
  timerNotificationOps = run;
  return run;
}

/** Returns today's date as a local YYYY-MM-DD string (not UTC). */
function getLocalDateString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function TimerScreen() {
  const swipeHandlers = useSwipeNavigation('/timer');
  const router = useRouter();
  // Notes kept on each book's own page, keyed by bookKey().
  const [noteCounts, setNoteCounts] = useState<Record<string, number>>({});
  const [activeTab, setActiveTab] = useState<'timer' | 'history'>('timer');

  // Current books
  const [currentBooks, setCurrentBooks] = useState<any[]>([]);
  const [selectedBook, setSelectedBook] = useState<any>(null);
  const [showAddBookModal, setShowAddBookModal] = useState(false);
  const [newBookTitle, setNewBookTitle] = useState('');
  const [newBookAuthor, setNewBookAuthor] = useState('');
  const [newBookStartPage, setNewBookStartPage] = useState('');

  // Timer
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [todaySeconds, setTodaySeconds] = useState(0);
  // Daily reading target (reading_data.reading_target); null when none is set.
  const [readingTarget, setReadingTarget] = useState<ReadingTarget | null>(null);
  const [startPage, setStartPage] = useState('');
  const [showStartPageModal, setShowStartPageModal] = useState(false);
  const [showEndPageModal, setShowEndPageModal] = useState(false);
  const [endPage, setEndPage] = useState('');
  const [sessionStartPage, setSessionStartPage] = useState(0);
  // The start page is shown again (editable) when the session ends, so a
  // mistyped number can be corrected before it is saved.
  const [endStartPage, setEndStartPage] = useState('');
  // Editing a saved session from the History tab.
  const [editingSession, setEditingSession] = useState<any>(null);
  const [editStartPage, setEditStartPage] = useState('');
  const [editEndPage, setEditEndPage] = useState('');
  const intervalRef = useRef<any>(null);
  // Only ever cancel the timer's own "Timer Complete" notification. This used
  // to call cancelAllScheduledNotificationsAsync(), which also wiped every
  // daily reminder the Settings screen had scheduled (they only came back the
  // next time Settings was opened). It is cancelled by its fixed identifier,
  // not an id held in a ref: a ref is empty after a remount or relaunch, and
  // until scheduling resolves, so a pause or reset in either window left the
  // notification to fire over a stopped timer.
  const cancelTimerNotification = () =>
    queueTimerNotification(() => Notifications.cancelScheduledNotificationAsync(TIMER_NOTIFICATION_ID));

  const sessionStartTime = useRef<number>(0);
  const backgroundTimeRef = useRef<number | null>(null);
  const pauseStartRef = useRef<number>(0);
  const pausedDurationRef = useRef<number>(0);

  // History
  const [sessions, setSessions] = useState<any[]>([]);
  // For the weekly recap: every book note, and the finished books list.
  const [allNotes, setAllNotes] = useState<BookNote[]>([]);
  // Passage to keep: the sheet from the timer card, and the newest kept quote.
  const [showKeepPassage, setShowKeepPassage] = useState(false);
  const keptPassage = latestKeptPassage(allNotes);
  // A note kept or given its question: put it in (or update it in) the list.
  const mergeNote = (note: BookNote) => {
    setAllNotes(prev => (prev.some(n => n.id === note.id)
      ? prev.map(n => (n.id === note.id ? note : n))
      : [note, ...prev]));
  };
  const [booksRead, setBooksRead] = useState<any[]>([]);

  // Finish book modal
  const [showFinishModal, setShowFinishModal] = useState(false);
  const [finishedBook, setFinishedBook] = useState<any>(null);

  // Pomodoro
  const [pomodoroMode, setPomodoroMode] = useState<'work' | 'break'>('work');
  const [pomodoroTimeLeft, setPomodoroTimeLeft] = useState(DEFAULT_FOCUS_DURATIONS.work * 60);
  const [pomodoroRunning, setPomodoroRunning] = useState(false);
  const [pomodoroSessions, setPomodoroSessions] = useState(0);
  const pomodoroRef = useRef<any>(null);
  const pomodoroEndTimeRef = useRef<number>(0);
  const pomodoroModeRef = useRef<'work' | 'break'>('work');
  // Adjustable work/break lengths (minutes). The ref mirrors state so the
  // interval and AppState callbacks read the current value.
  const [focusDurations, setFocusDurationsState] = useState<FocusDurations>(DEFAULT_FOCUS_DURATIONS);
  const focusDurationsRef = useRef<FocusDurations>(DEFAULT_FOCUS_DURATIONS);
  const [showDurationModal, setShowDurationModal] = useState(false);

  // Focus sessions: each finished work block is saved with its subject
  // (focus_sessions). Reading sessions are merged in for the log.
  const [focusRows, setFocusRows] = useState<FocusSessionRow[]>([]);
  const [focusSubject, setFocusSubject] = useState('');
  const focusSubjectRef = useRef('');
  // Set by the member (not just defaulted from their last session).
  const subjectChosenRef = useRef(false);
  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [subjectInput, setSubjectInput] = useState('');
  // The work block in progress: when it first started, its set length and
  // the subject. Cleared once it is logged, reset or switched away from, so
  // a block is never logged twice.
  const focusBlockRef = useRef<{ startedAt: number; plannedSeconds: number } | null>(null);
  // History: which subject the list shows (null = all), and the focus
  // session being edited.
  const [historySubject, setHistorySubject] = useState<string | null>(null);
  const [editingFocus, setEditingFocus] = useState<FocusSessionRow | null>(null);
  const [editFocusSubject, setEditFocusSubject] = useState('');
  const [editFocusMinutes, setEditFocusMinutes] = useState('');
  const [workMinutesInput, setWorkMinutesInput] = useState(String(DEFAULT_FOCUS_DURATIONS.work));
  const [breakMinutesInput, setBreakMinutesInput] = useState(String(DEFAULT_FOCUS_DURATIONS.break));
  const secondsFor = (mode: FocusMode) => focusDurationsRef.current[mode] * 60;

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [])
  );

  useEffect(() => {
    if (Platform.OS !== 'web') {
      Notifications.requestPermissionsAsync().catch(() => {});
    }
    getFocusDurations().then(d => {
      focusDurationsRef.current = d;
      setFocusDurationsState(d);
      setPomodoroTimeLeft(d[pomodoroModeRef.current] * 60);
    });
    // A reading session started before this screen last unmounted (opening
    // a book's notes or All notes unmounts the tab bar) or before a relaunch
    // carries on where it was, paused or running.
    const cached = peekActiveReading();
    if (cached !== undefined) restoreReading(cached);
    else loadActiveReading().then(restoreReading);
    return () => {
      clearInterval(intervalRef.current);
      if (pomodoroRef.current) clearInterval(pomodoroRef.current);
      // The countdown lives in this screen: when it goes, so does its lock
      // screen card. A reading session is kept (lib/activeReadingSession),
      // so its card stays up and its clock keeps running.
      endTimerActivity('pomodoro');
      if (!peekActiveReading()) endTimerActivity('reading');
    };
  }, []);

  useEffect(() => { pomodoroModeRef.current = pomodoroMode; }, [pomodoroMode]);

  // Persist session count whenever it increments — into the rolling history
  // the Cabinet reads (lib/cabinetSignals), not just today's count.
  useEffect(() => {
    if (pomodoroSessions === 0) return;
    setPomodoroCountToday(pomodoroSessions);
  }, [pomodoroSessions]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        if (isRunning && !isPaused) {
          setSessionSeconds(Math.floor((Date.now() - sessionStartTime.current - pausedDurationRef.current) / 1000));
        }
        if (pomodoroRunning) {
          const remaining = Math.max(0, Math.floor((pomodoroEndTimeRef.current - Date.now()) / 1000));
          setPomodoroTimeLeft(remaining);
          if (remaining === 0) {
            clearInterval(pomodoroRef.current);
            setPomodoroRunning(false);
            cancelTimerNotification();
            endTimerActivity('pomodoro');
            if (pomodoroModeRef.current === 'work') {
              stopFocusBlock().catch(() => {});
              logWorkBlock(0);
              setPomodoroSessions(s => s + 1);
              setPomodoroMode('break');
              setPomodoroTimeLeft(secondsFor('break'));
            } else {
              setPomodoroMode('work');
              setPomodoroTimeLeft(secondsFor('work'));
            }
          }
        }
      }
    });
    return () => subscription.remove();
  }, [isRunning, isPaused, pomodoroRunning, pomodoroMode]);

  useEffect(() => {
    if (pomodoroRunning) {
      pomodoroRef.current = setInterval(() => {
        const remaining = Math.max(0, Math.floor((pomodoroEndTimeRef.current - Date.now()) / 1000));
        setPomodoroTimeLeft(remaining);
        if (remaining === 0) {
          clearInterval(pomodoroRef.current);
          setPomodoroRunning(false);
          cancelTimerNotification();
          endTimerActivity('pomodoro');
          if (pomodoroModeRef.current === 'work') {
            stopFocusBlock().catch(() => {});
            logWorkBlock(0);
            setPomodoroSessions(s => s + 1);
            setPomodoroMode('break');
            setPomodoroTimeLeft(secondsFor('break'));
          } else {
            setPomodoroMode('work');
            setPomodoroTimeLeft(secondsFor('work'));
          }
        }
      }, 1000);
    } else {
      if (pomodoroRef.current) clearInterval(pomodoroRef.current);
    }
    return () => { if (pomodoroRef.current) clearInterval(pomodoroRef.current); };
  }, [pomodoroRunning, pomodoroMode]);

  const loadData = async () => {
    // Separate from the reading data so a notes failure never blocks the timer.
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
    try {
      const [readingData, pomodoroToday] = await Promise.all([
        getReadingData(),
        getPomodoroCountToday(),
      ]);
      if (readingData) {
        setCurrentBooks(readingData.current_books ?? []);
        setSessions(newestFirst(readingData.reading_sessions));
        setBooksRead(readingData.books_read ?? []);
        setReadingTarget(readReadingTarget(readingData.reading_target));
        const todayDate = getLocalDateString();
        setTodaySeconds(
          readingData.today_reading_date === todayDate ? (readingData.today_reading_seconds ?? 0) : 0
        );
      }
      setPomodoroSessions(pomodoroToday);
    } catch (e) {
      console.error(e);
    }
  };

  const chooseSubject = (raw: string) => {
    const subject = cleanSubject(raw);
    if (!subject) return false;
    subjectChosenRef.current = true;
    focusSubjectRef.current = subject;
    setFocusSubject(subject);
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
      source: 'phone',
    }).then(row => {
      if (row) setFocusRows(prev => [row, ...prev]);
      else Alert.alert('Not saved', 'This focus session could not be saved. Check your connection.');
    });
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const formatTimeReadable = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  };

  const scheduleTimerNotification = (durationMs: number, label: string) =>
    queueTimerNotification(async () => {
      await Notifications.cancelScheduledNotificationAsync(TIMER_NOTIFICATION_ID).catch(() => {});
      await Notifications.scheduleNotificationAsync({
        identifier: TIMER_NOTIFICATION_ID,
        content: { title: 'Timer Complete', body: `${label} session finished.`, sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.floor(durationMs / 1000), repeats: false },
      });
    });

  const resetPomodoro = () => {
    // A reset block is not logged.
    focusBlockRef.current = null;
    setPomodoroRunning(false);
    cancelTimerNotification();
    endTimerActivity('pomodoro');
    stopFocusBlock().catch(() => {});
    setPomodoroTimeLeft(secondsFor(pomodoroMode));
  };

  const handlePomodoroManualDone = () => {
    clearInterval(pomodoroRef.current);
    setPomodoroRunning(false);
    cancelTimerNotification();
    endTimerActivity('pomodoro');
    stopFocusBlock().catch(() => {});
    logWorkBlock(Math.max(0, Math.floor((pomodoroEndTimeRef.current - Date.now()) / 1000)));
    setPomodoroSessions(s => s + 1);
    setPomodoroMode('break');
    setPomodoroTimeLeft(secondsFor('break'));
  };

  const openDurationModal = () => {
    setWorkMinutesInput(String(focusDurations.work));
    setBreakMinutesInput(String(focusDurations.break));
    setShowDurationModal(true);
  };

  const saveDurations = async () => {
    const work = parseFocusMinutes(workMinutesInput);
    const brk = parseFocusMinutes(breakMinutesInput);
    if (work == null || brk == null) {
      Alert.alert('Invalid', `Enter whole minutes between ${MIN_FOCUS_MINUTES} and ${MAX_FOCUS_MINUTES}.`);
      return;
    }
    const next: FocusDurations = { work, break: brk };
    focusDurationsRef.current = next;
    setFocusDurationsState(next);
    setShowDurationModal(false);
    // A running countdown keeps its end time; the new length applies from
    // the next start. An idle one shows the new length right away.
    if (!pomodoroRunning) setPomodoroTimeLeft(next[pomodoroMode] * 60);
    await setFocusDurations(next);
  };

  // Lock screen cards (Live Activities). The clock on each card runs by
  // itself from these dates; they only change when the timer changes state.
  const showReadingActivity = (startPageNum: number, pausedSeconds?: number, title?: string) => {
    showTimerActivity('reading', {
      mode: 'reading',
      title: title || selectedBook?.title || 'Reading',
      detail: startPageNum > 0 ? `from p. ${startPageNum}` : '',
      startMs: sessionStartTime.current + pausedDurationRef.current,
      pausedSeconds,
    });
  };

  const showPomodoroActivity = (mode: 'work' | 'break', endMs: number, pausedSeconds?: number) => {
    showTimerActivity('pomodoro', {
      mode: mode === 'work' ? 'focus' : 'break',
      title: mode === 'work' ? (focusSubjectRef.current || 'Focus') : 'Break',
      detail: mode === 'work' ? `Focus session ${pomodoroSessions + 1} today` : 'Rest, then back to it',
      startMs: Date.now(),
      endMs,
      pausedSeconds,
    });
  };

  const handleStartPress = () => {
    if (!selectedBook) {
      Alert.alert('Select a Book', 'Please select a book you are reading first.');
      return;
    }
    setShowStartPageModal(true);
  };

  // The session as it stands now, kept outside the screen so it outlives it.
  const keepReading = (book: any, startPageNum: number, pausedAt: number | null) => {
    if (!book?.id) return;
    saveActiveReading({
      book,
      startPage: startPageNum,
      startedAt: sessionStartTime.current,
      pausedMs: pausedDurationRef.current,
      pausedAt,
    });
  };

  // Picks a kept session back up after a remount or relaunch.
  const restoreReading = (kept: ActiveReading | null) => {
    // Nothing kept, or a session was started here while storage was read.
    if (!kept || sessionStartTime.current) return;
    sessionStartTime.current = kept.startedAt;
    pausedDurationRef.current = kept.pausedMs;
    setSelectedBook(kept.book);
    setSessionStartPage(kept.startPage);
    setSessionSeconds(activeReadingSeconds(kept));
    setIsRunning(true);
    clearInterval(intervalRef.current);
    if (kept.pausedAt != null) {
      pauseStartRef.current = kept.pausedAt;
      setIsPaused(true);
      showReadingActivity(kept.startPage, activeReadingSeconds(kept), kept.book.title);
    } else {
      setIsPaused(false);
      showReadingActivity(kept.startPage, undefined, kept.book.title);
      intervalRef.current = setInterval(() => {
        setSessionSeconds(Math.floor((Date.now() - sessionStartTime.current - pausedDurationRef.current) / 1000));
      }, 1000);
    }
  };

  const startTimer = () => {
    if (!startPage || parseInt(startPage) <= 0) {
      Alert.alert('Invalid', 'Please enter a valid starting page.');
      return;
    }
    setSessionStartPage(parseInt(startPage));
    setShowStartPageModal(false);
    setSessionSeconds(0);
    sessionStartTime.current = Date.now();
    pausedDurationRef.current = 0;
    setIsRunning(true);
    setIsPaused(false);
    // Focus shield: block the user's chosen distraction apps for the session
    // (opt-in, configured in Settings; no-op when off or unsupported).
    startFocusBlock().catch(() => {});
    showReadingActivity(parseInt(startPage));
    keepReading(selectedBook, parseInt(startPage), null);
    intervalRef.current = setInterval(() => {
      setSessionSeconds(Math.floor((Date.now() - sessionStartTime.current - pausedDurationRef.current) / 1000));
    }, 1000);
  };

  const handlePausePress = () => {
    clearInterval(intervalRef.current);
    pauseStartRef.current = Date.now();
    setIsPaused(true);
    keepReading(selectedBook, sessionStartPage, pauseStartRef.current);
    showReadingActivity(
      sessionStartPage,
      (pauseStartRef.current - sessionStartTime.current - pausedDurationRef.current) / 1000,
    );
  };

  const handleResumePress = () => {
    pausedDurationRef.current += Date.now() - pauseStartRef.current;
    setIsPaused(false);
    keepReading(selectedBook, sessionStartPage, null);
    showReadingActivity(sessionStartPage);
    intervalRef.current = setInterval(() => {
      setSessionSeconds(Math.floor((Date.now() - sessionStartTime.current - pausedDurationRef.current) / 1000));
    }, 1000);
  };

  const handleStopPress = () => {
    clearInterval(intervalRef.current);
    // A paused session stops at the time it was paused, not the time Stop
    // was tapped (matters after a remount, where nothing else froze it).
    const stoppedAt = isPaused ? pauseStartRef.current : Date.now();
    setSessionSeconds(Math.max(0, Math.floor((stoppedAt - sessionStartTime.current - pausedDurationRef.current) / 1000)));
    setIsRunning(false);
    setIsPaused(false);
    sessionStartTime.current = 0;
    clearActiveReading();
    stopFocusBlock().catch(() => {});
    endTimerActivity('reading');
    setEndStartPage(String(sessionStartPage));
    setShowEndPageModal(true);
  };

  const stopTimer = async () => {
    const endPageNum = parseInt(endPage);
    if (!endPage || endPageNum <= 0) {
      Alert.alert('Invalid', 'Please enter a valid ending page.');
      return;
    }
    const startPageNum = parseInt(endStartPage);
    if (!endStartPage || startPageNum <= 0) {
      Alert.alert('Invalid', 'Please enter a valid starting page.');
      return;
    }
    setSessionStartPage(startPageNum);

    const pagesRead = Math.max(0, endPageNum - startPageNum);
    const duration = sessionSeconds;
    setShowEndPageModal(false);

    // Save session
    const session = {
      id: Date.now().toString(),
      bookId: selectedBook.id,
      bookTitle: selectedBook.title,
      bookAuthor: selectedBook.author,
      startPage: startPageNum,
      endPage: endPageNum,
      pagesRead,
      duration,
      date: new Date().toDateString(),
      dateFormatted: new Date().toLocaleDateString('en-US', {
        month: 'short', day: 'numeric', year: 'numeric'
      }),
    };

    // Build on the stored row, not the list loaded when the tab opened, so a
    // session saved on the web in the meantime isn't overwritten.
    const todayDate = getLocalDateString();
    const fresh = await getReadingData().catch(() => null);
    const baseSessions = fresh ? (fresh.reading_sessions ?? []) : sessions;
    const updatedSessions = newestFirst([session, ...baseSessions]);
    setSessions(updatedSessions);

    // Update today's total
    const baseToday = fresh
      ? (fresh.today_reading_date === todayDate ? (fresh.today_reading_seconds ?? 0) : 0)
      : todaySeconds;
    const newTodaySeconds = baseToday + duration;
    setTodaySeconds(newTodaySeconds);

    // Update current book's current page
    const updatedBooks = currentBooks.map(b =>
      b.id === selectedBook.id ? { ...b, currentPage: endPageNum } : b
    );
    setCurrentBooks(updatedBooks);
    setSelectedBook({ ...selectedBook, currentPage: endPageNum });

    await upsertReadingData({
      current_books: updatedBooks,
      reading_sessions: updatedSessions,
      today_reading_seconds: newTodaySeconds,
      today_reading_date: todayDate,
    });

    setSessionSeconds(0);
    setEndPage('');
    setEndStartPage('');
    setStartPage('');

    // Check if book is finished
    if (selectedBook.totalPages && endPageNum >= parseInt(selectedBook.totalPages)) {
      setFinishedBook({ ...selectedBook, currentPage: endPageNum });
      setShowFinishModal(true);
    } else {
      Alert.alert('Session Saved! 📖', `${pagesRead} pages • ${formatTimeReadable(duration)}`);
    }
  };

  const openSessionEdit = (session: any) => {
    setEditingSession(session);
    setEditStartPage(String(session.startPage ?? ''));
    setEditEndPage(String(session.endPage ?? ''));
  };

  // Sessions written by the web app carry no bookId, only the title.
  const sessionBelongsTo = (session: any, book: any) =>
    session.bookId ? session.bookId === book.id : session.bookTitle === book.title;

  const saveSessionEdit = async () => {
    if (!editingSession) return;
    const start = parseInt(editStartPage);
    const end = parseInt(editEndPage);
    if (!editStartPage || start <= 0 || !editEndPage || end <= 0) {
      Alert.alert('Invalid', 'Please enter valid page numbers.');
      return;
    }
    const updatedSessions = sessions.map(s =>
      s.id === editingSession.id
        ? { ...s, startPage: start, endPage: end, pagesRead: Math.max(0, end - start) }
        : s
    );
    setSessions(updatedSessions);

    // If this is the book's latest session, its end page is the book's
    // current page. Session ids are Date.now() strings on both platforms,
    // so the largest id is the most recent regardless of list order.
    let updatedBooks = currentBooks;
    const book = currentBooks.find(b => sessionBelongsTo(editingSession, b));
    if (book) {
      const latestId = Math.max(
        ...updatedSessions.filter(s => sessionBelongsTo(s, book)).map(s => Number(s.id) || 0)
      );
      if (String(latestId) === String(editingSession.id)) {
        updatedBooks = currentBooks.map(b => (b.id === book.id ? { ...b, currentPage: end } : b));
        setCurrentBooks(updatedBooks);
        if (selectedBook?.id === book.id) setSelectedBook({ ...selectedBook, currentPage: end });
      }
    }

    setEditingSession(null);
    await upsertReadingData({ reading_sessions: updatedSessions, current_books: updatedBooks });
  };

  const markBookFinished = async () => {
    if (!finishedBook) return;
    setShowFinishModal(false);

    const readingData = await getReadingData();
    const booksRead = readingData?.books_read ?? [];
    const newBook = {
      // Keep the id so the book's notes and connections follow it to Finished.
      id: finishedBook.id,
      title: finishedBook.title,
      author: finishedBook.author,
      dateFinished: new Date().toLocaleDateString('en-US', {
        month: 'long', day: 'numeric', year: 'numeric'
      }),
    };
    const updatedRead = [newBook, ...booksRead];
    const updatedCurrent = currentBooks.filter(b => b.id !== finishedBook.id);
    setCurrentBooks(updatedCurrent);
    setBooksRead(updatedRead);
    await upsertReadingData({ books_read: updatedRead, current_books: updatedCurrent });
    if (selectedBook?.id === finishedBook.id) setSelectedBook(null);

    Alert.alert('🎉 Congratulations!', `"${finishedBook.title}" has been moved to your finished books!`);
    setFinishedBook(null);
  };

  const addBook = async () => {
    if (!newBookTitle.trim()) {
      Alert.alert('Required', 'Please enter a book title.');
      return;
    }
    const book = {
      id: Date.now().toString(),
      title: newBookTitle.trim(),
      author: newBookAuthor.trim(),
      startPage: parseInt(newBookStartPage) || 1,
      currentPage: parseInt(newBookStartPage) || 1,
      totalPages: '',
    };
    const updated = [...currentBooks, book];
    setCurrentBooks(updated);
    await upsertReadingData({ current_books: updated });
    setNewBookTitle('');
    setNewBookAuthor('');
    setNewBookStartPage('');
    setShowAddBookModal(false);
  };

  const deleteBook = (id: string) => {
    Alert.alert('Remove Book', 'Remove this book from currently reading?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove', style: 'destructive', onPress: async () => {
          const updated = currentBooks.filter(b => b.id !== id);
          setCurrentBooks(updated);
          await upsertReadingData({ current_books: updated });
          if (selectedBook?.id === id) setSelectedBook(null);
        }
      }
    ]);
  };

  // Every focus session, reading included, newest first.
  const focusLog = buildFocusLog(focusRows, sessions);
  const focusTodaySeconds = todayFocusSeconds(focusLog);
  const weekTotals = totalsBySubject(focusLog, startOfDay(6));
  const weekTotalSeconds = weekTotals.reduce((sum, t) => sum + t.seconds, 0);
  const historySubjects = totalsBySubject(focusLog).map(t => t.subject);
  const shownLog = historySubject
    ? focusLog.filter(e => e.subject.toLowerCase() === historySubject.toLowerCase())
    : focusLog;

  const openSubjectModal = () => {
    setSubjectInput('');
    setShowSubjectModal(true);
  };

  const openFocusEdit = (row: FocusSessionRow) => {
    setEditingFocus(row);
    setEditFocusSubject(row.subject);
    setEditFocusMinutes(String(Math.max(1, Math.round(row.duration_seconds / 60))));
  };

  const saveFocusEdit = async () => {
    if (!editingFocus) return;
    const subject = cleanSubject(editFocusSubject);
    const minutes = parseInt(editFocusMinutes, 10);
    if (!subject) {
      Alert.alert('Subject', 'Give the session a subject.');
      return;
    }
    if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) {
      Alert.alert('Invalid', 'Enter whole minutes between 1 and 1440.');
      return;
    }
    const row = await updateFocusSession(editingFocus.id, { subject, durationSeconds: minutes * 60 });
    if (!row) {
      Alert.alert('Not saved', 'The change could not be saved. Check your connection.');
      return;
    }
    setFocusRows(prev => prev.map(r => (r.id === row.id ? row : r)));
    setEditingFocus(null);
  };

  const removeFocusSession = () => {
    if (!editingFocus) return;
    const target = editingFocus;
    Alert.alert('Delete session', `Delete this ${target.subject} session from your history?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          const ok = await deleteFocusSession(target.id);
          if (!ok) {
            Alert.alert('Not deleted', 'The session could not be deleted. Check your connection.');
            return;
          }
          setFocusRows(prev => prev.filter(r => r.id !== target.id));
          setEditingFocus(null);
        },
      },
    ]);
  };

  const formatLogWhen = (e: LogEntry) => {
    const d = new Date(e.at);
    return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
  };

  return (
    <View style={styles.container} {...swipeHandlers}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Focus ⏱️</Text>
        <View style={styles.tabs}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'timer' && styles.activeTab]}
            onPress={() => setActiveTab('timer')}
          >
            <Text style={[styles.tabText, activeTab === 'timer' && styles.activeTabText]}>Timer</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'history' && styles.activeTab]}
            onPress={() => setActiveTab('history')}
          >
            <Text style={[styles.tabText, activeTab === 'history' && styles.activeTabText]}>History</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={styles.scrollView} contentContainerStyle={styles.content}>

        {/* TIMER TAB */}
        {activeTab === 'timer' && (
          <>
            {/* Sundays: the week so far, opening the full recap on History */}
            {isRecapDay() && sessions.length > 0 && (
              <WeeklyRecapCard
                compact
                sessions={sessions}
                notes={allNotes}
                finished={booksRead}
                target={readingTarget}
                onOpen={() => setActiveTab('history')}
              />
            )}

            {/* Pomodoro Timer */}
            <View style={styles.pomodoroCard}>
              {/* Mode Toggle */}
              <View style={styles.pomodoroModes}>
                {(['work', 'break'] as const).map(m => (
                  <TouchableOpacity
                    key={m}
                    style={[styles.pomodoroModeBtn, pomodoroMode === m && styles.pomodoroModeBtnActive]}
                    onPress={() => {
                      cancelTimerNotification();
                      endTimerActivity('pomodoro');
                      focusBlockRef.current = null;
                      setPomodoroMode(m);
                      setPomodoroTimeLeft(secondsFor(m));
                      setPomodoroRunning(false);
                    }}
                  >
                    <Text style={[styles.pomodoroModeTxt, pomodoroMode === m && styles.pomodoroModeTxtActive]}>
                      {m === 'work' ? `${focusDurations.work} min Work` : `${focusDurations.break} min Break`}
                    </Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={styles.pomodoroEditBtn}
                  onPress={openDurationModal}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityLabel="Adjust focus and break length"
                >
                  <Ionicons name="create-outline" size={18} color="#c9a84c" />
                </TouchableOpacity>
              </View>

              {/* Subject of the work block: saved with it when it finishes. */}
              <TouchableOpacity
                style={styles.subjectChip}
                onPress={openSubjectModal}
                accessibilityRole="button"
                accessibilityLabel={`Focus subject: ${focusSubject || 'Work'}. Change subject`}
              >
                <Text style={styles.subjectChipLabel}>FOCUSING ON</Text>
                <Text style={styles.subjectChipText} numberOfLines={1}>{focusSubject || 'Work'}</Text>
                <Ionicons name="chevron-down" size={14} color="#c9a84c" />
              </TouchableOpacity>

              {/* Countdown. Tapping it opens the length editor: the pencil
                  beside the mode pills is a small target and gets pushed off
                  the card once the labels grow (e.g. "120 min Work"), which
                  left the length uneditable. */}
              <TouchableOpacity
                onPress={openDurationModal}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Adjust focus and break length"
              >
                <Text style={styles.pomodoroDisplay} numberOfLines={1} adjustsFontSizeToFit>
                  {formatTime(pomodoroTimeLeft)}
                </Text>
                <Text style={styles.pomodoroDisplayHint}>Tap to adjust length</Text>
              </TouchableOpacity>

              {/* Buttons */}
              <View style={styles.pomodoroButtons}>
                <TouchableOpacity
                  style={styles.pomodoroStartBtn}
                  onPress={() => {
                    if (!pomodoroRunning) {
                      if (pomodoroMode === 'work' && !focusBlockRef.current) {
                        focusBlockRef.current = { startedAt: Date.now(), plannedSeconds: pomodoroTimeLeft };
                      }
                      pomodoroEndTimeRef.current = Date.now() + pomodoroTimeLeft * 1000;
                      scheduleTimerNotification(pomodoroTimeLeft * 1000, pomodoroMode === 'work' ? 'Focus' : 'Break');
                      if (pomodoroMode === 'work') startFocusBlock().catch(() => {});
                      showPomodoroActivity(pomodoroMode, pomodoroEndTimeRef.current);
                    } else {
                      cancelTimerNotification();
                      stopFocusBlock().catch(() => {});
                      showPomodoroActivity(
                        pomodoroMode,
                        pomodoroEndTimeRef.current,
                        Math.max(0, (pomodoroEndTimeRef.current - Date.now()) / 1000),
                      );
                    }
                    setPomodoroRunning(r => !r);
                  }}
                >
                  <Text style={styles.pomodoroStartTxt}>{pomodoroRunning ? 'Pause' : 'Start'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.pomodoroResetBtn} onPress={resetPomodoro}>
                  <Text style={styles.pomodoroResetTxt}>Reset</Text>
                </TouchableOpacity>
                {pomodoroRunning && pomodoroMode === 'work' && (
                  <TouchableOpacity style={styles.pomodoroDoneBtn} onPress={handlePomodoroManualDone}>
                    <Text style={styles.pomodoroDoneTxt}>✓ Done</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Sessions */}
              <View style={styles.pomodoroStats}>
                <Text style={styles.pomodoroSessions}>
                  Sessions completed today: <Text style={styles.pomodoroSessionsCount}>{pomodoroSessions}</Text>
                </Text>
                <Text style={styles.pomodoroSessions}>
                  Focus today, reading included: <Text style={styles.pomodoroSessionsCount}>{formatFocusTime(focusTodaySeconds)}</Text>
                </Text>
              </View>
            </View>

            {/* Today's Stats */}
            {(() => {
              const todayStr = new Date().toDateString();
              const todayPages = sessions
                .filter(s => s.date === todayStr)
                .reduce((sum, s) => sum + (s.pagesRead || 0), 0);
              const todayMinutes = todaySeconds / 60;
              const pagesPerHour = todayPages > 0 && todayMinutes > 0
                ? Math.round((todayPages / todayMinutes) * 60)
                : null;
              const timeLabel = formatTimeReadable(todaySeconds);
              const statLine = pagesPerHour != null
                ? `${timeLabel} today · ${pagesPerHour} pg/hr`
                : timeLabel;
              return (
                <ReadingTargetCard
                  sessions={sessions}
                  target={readingTarget}
                  statLine={statLine}
                  onSaveTarget={async next => {
                    const ok = await saveReadingTarget(next);
                    if (ok) setReadingTarget(next);
                    return ok;
                  }}
                />
              );
            })()}

            {/* Timer Display */}
            <View style={styles.timerCard}>
              <Text style={styles.timerDisplay}>{formatTime(sessionSeconds)}</Text>
              {selectedBook && (
                <Text style={styles.timerBookLabel}>
                  📖 {selectedBook.title}
                  {isRunning || isPaused
                    ? ` • from p.${sessionStartPage}`
                    : selectedBook.currentPage ? ` • p.${selectedBook.currentPage}` : ''}
                </Text>
              )}
              {!selectedBook && (
                <Text style={styles.timerBookLabel}>Select a book below to start</Text>
              )}
              {!isRunning && !isPaused ? (
                <TouchableOpacity style={styles.timerButton} onPress={handleStartPress}>
                  <Ionicons name="play" size={32} color="#1a1a2e" />
                  <Text style={styles.timerButtonText}>Start</Text>
                </TouchableOpacity>
              ) : (
                <View style={styles.timerButtonRow}>
                  <TouchableOpacity
                    style={[styles.timerButton, styles.timerButtonPause]}
                    onPress={isPaused ? handleResumePress : handlePausePress}
                  >
                    <Ionicons name={isPaused ? 'play' : 'pause'} size={28} color="#1a1a2e" />
                    <Text style={styles.timerButtonText}>{isPaused ? 'Resume' : 'Pause'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.timerButton, styles.timerButtonStop]}
                    onPress={handleStopPress}
                  >
                    <Ionicons name="stop" size={28} color="#1a1a2e" />
                    <Text style={styles.timerButtonText}>Stop</Text>
                  </TouchableOpacity>
                </View>
              )}
              {currentBooks.length > 0 && (
                <TouchableOpacity
                  style={styles.keepPassageBtn}
                  onPress={() => setShowKeepPassage(true)}
                  accessibilityLabel="Keep a passage from what you're reading"
                >
                  <Ionicons name="bookmark-outline" size={16} color="#c9a84c" />
                  <Text style={styles.keepPassageText}>Keep a passage</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Currently Reading */}
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Currently Reading</Text>
                <View style={styles.sectionActions}>
                  <TouchableOpacity
                    onPress={() => router.push('/notes' as any)}
                    hitSlop={8}
                    accessibilityLabel="All notes across your books"
                  >
                    <Text style={styles.allNotesLink}>ALL NOTES</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.addSmallButton}
                    onPress={() => setShowAddBookModal(true)}
                  >
                    <Ionicons name="add" size={20} color="#1a1a2e" />
                  </TouchableOpacity>
                </View>
              </View>

              {currentBooks.length === 0 ? (
                <TouchableOpacity
                  style={styles.emptyBooks}
                  onPress={() => setShowAddBookModal(true)}
                >
                  <Ionicons name="add-circle-outline" size={24} color="#c9a84c" />
                  <Text style={styles.emptyBooksText}>Add a book you're reading!</Text>
                </TouchableOpacity>
              ) : (
                currentBooks.map(book => (
                  <TouchableOpacity
                    key={book.id}
                    style={[
                      styles.bookCard,
                      selectedBook?.id === book.id && styles.bookCardSelected
                    ]}
                    onPress={() => !isRunning && setSelectedBook(book)}
                  >
                    <View style={styles.bookInfo}>
                      <Text style={styles.bookTitle}>{book.title}</Text>
                      {book.author ? (
                        <Text style={styles.bookAuthor}>by {book.author}</Text>
                      ) : null}
                      <Text style={styles.bookPage}>Page {book.currentPage || book.startPage}</Text>
                    </View>
                    <View style={styles.bookActions}>
                      {selectedBook?.id === book.id && (
                        <Ionicons name="checkmark-circle" size={22} color="#c9a84c" />
                      )}
                      <TouchableOpacity
                        style={styles.bookNotesBtn}
                        onPress={() => router.push({
                          pathname: '/book/[key]',
                          params: { key: bookKey(book), title: book.title, author: book.author ?? '' },
                        } as any)}
                        hitSlop={8}
                        accessibilityLabel={`Notes for ${book.title}`}
                      >
                        <Ionicons name="document-text-outline" size={20} color="#c9a84c" />
                        {noteCounts[bookKey(book)] ? (
                          <Text style={styles.bookNotesCount}>{noteCounts[bookKey(book)]}</Text>
                        ) : null}
                      </TouchableOpacity>
                      {!isRunning && (
                        <TouchableOpacity onPress={() => deleteBook(book.id)}>
                          <Ionicons name="trash-outline" size={18} color="#ff4444" />
                        </TouchableOpacity>
                      )}
                    </View>
                  </TouchableOpacity>
                ))
              )}
            </View>

            {keptPassage && (
              <KeptPassageCard
                note={keptPassage}
                onUpdated={mergeNote}
                onOpenBook={n => router.push({
                  pathname: '/book/[key]',
                  params: { key: n.book_key, title: n.book_title, author: n.book_author ?? '' },
                } as any)}
              />
            )}
          </>
        )}

        {/* HISTORY TAB */}
        {activeTab === 'history' && (
          <>
          <WeeklyRecapCard
            sessions={sessions}
            notes={allNotes}
            finished={booksRead}
            target={readingTarget}
          />
          {/* Focus this week, by subject (reading included) */}
          {weekTotals.length > 0 && (
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Focus This Week</Text>
              <Text style={styles.focusWeekTotal}>
                {formatFocusTime(weekTotalSeconds)} over the last 7 days
              </Text>
              {weekTotals.map(t => (
                <View key={t.subject} style={styles.focusWeekRow}>
                  <View style={styles.focusWeekLabelRow}>
                    <Text style={styles.focusWeekSubject} numberOfLines={1}>
                      {t.subject === READING_SUBJECT ? '📖 ' : ''}{t.subject}
                    </Text>
                    <Text style={styles.focusWeekTime}>{formatFocusTime(t.seconds)}</Text>
                  </View>
                  <View style={styles.focusWeekTrack}>
                    <View
                      style={[
                        styles.focusWeekBar,
                        { width: `${Math.max(4, Math.round((t.seconds / Math.max(1, weekTotals[0].seconds)) * 100))}%` },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>
          )}

          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Session History</Text>
            {historySubjects.length > 1 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
                {[null, ...historySubjects].map(subj => {
                  const active = (historySubject ?? null) === subj
                    || (subj != null && historySubject != null && subj.toLowerCase() === historySubject.toLowerCase());
                  return (
                    <TouchableOpacity
                      key={subj ?? '__all'}
                      style={[styles.filterChip, active && styles.filterChipActive]}
                      onPress={() => setHistorySubject(subj)}
                    >
                      <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                        {subj ?? 'All'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
            {shownLog.length === 0 ? (
              <View style={styles.emptyBooks}>
                <Ionicons name="time-outline" size={24} color="#c9a84c" />
                <Text style={styles.emptyBooksText}>No sessions yet. Start a focus block or read!</Text>
              </View>
            ) : (
              shownLog.map(entry => (
                entry.kind === 'reading' && entry.reading ? (
                  <TouchableOpacity
                    key={entry.key}
                    style={styles.sessionCard}
                    onPress={() => openSessionEdit(entry.reading)}
                    activeOpacity={0.7}
                    accessibilityLabel="Edit this session's page numbers"
                  >
                    <View style={styles.sessionLeft}>
                      <Text style={styles.sessionSubject}>📖 {READING_SUBJECT}</Text>
                      <Text style={styles.sessionBook}>{entry.reading.bookTitle}</Text>
                      {entry.reading.bookAuthor ? (
                        <Text style={styles.sessionAuthor}>by {entry.reading.bookAuthor}</Text>
                      ) : null}
                      <Text style={styles.sessionDate}>{(entry.reading as any).dateFormatted}</Text>
                      <Text style={styles.sessionPages}>
                        p.{entry.reading.startPage} → p.{entry.reading.endPage} • {entry.reading.pagesRead} pages
                      </Text>
                    </View>
                    <View style={styles.sessionRight}>
                      <Ionicons name="time-outline" size={16} color="#c9a84c" />
                      <Text style={styles.sessionTime}>{formatTimeReadable(entry.seconds)}</Text>
                      <Ionicons name="create-outline" size={14} color="#888" />
                    </View>
                  </TouchableOpacity>
                ) : entry.focus ? (
                  <TouchableOpacity
                    key={entry.key}
                    style={styles.sessionCard}
                    onPress={() => openFocusEdit(entry.focus!)}
                    activeOpacity={0.7}
                    accessibilityLabel={`Edit this ${entry.subject} session`}
                  >
                    <View style={styles.sessionLeft}>
                      <Text style={styles.sessionSubject}>⏱️ Focus</Text>
                      <Text style={styles.sessionBook}>{entry.subject}</Text>
                      <Text style={styles.sessionDate}>{formatLogWhen(entry)}</Text>
                      {entry.focus.planned_seconds != null && entry.seconds < entry.focus.planned_seconds - 30 ? (
                        <Text style={styles.sessionPages}>
                          Ended early, of a {Math.round(entry.focus.planned_seconds / 60)} min block
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.sessionRight}>
                      <Ionicons name="time-outline" size={16} color="#c9a84c" />
                      <Text style={styles.sessionTime}>{formatFocusTime(entry.seconds)}</Text>
                      <Ionicons name="create-outline" size={14} color="#888" />
                    </View>
                  </TouchableOpacity>
                ) : null
              ))
            )}
          </View>
          </>
        )}

      </ScrollView>

      <KeepPassageSheet
        visible={showKeepPassage}
        books={currentBooks}
        initialBookId={selectedBook?.id ?? null}
        onClose={() => setShowKeepPassage(false)}
        onKept={note => {
          mergeNote(note);
          setNoteCounts(prev => ({ ...prev, [note.book_key]: (prev[note.book_key] ?? 0) + 1 }));
        }}
        onUpdated={mergeNote}
      />

      {/* Start Page Modal */}
      <Modal visible={showStartPageModal} transparent animationType="slide">
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>📖 Starting Page</Text>
            <Text style={styles.modalSubtitle}>{selectedBook?.title}</Text>
            <TextInput
              style={styles.modalInput}
              placeholder={`Current page (${selectedBook?.currentPage || 1})`}
              placeholderTextColor="#888"
              keyboardType="number-pad"
              value={startPage}
              onChangeText={setStartPage}
              autoFocus
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => { setShowStartPageModal(false); setStartPage(''); }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSave} onPress={startTimer}>
                <Text style={styles.modalSaveText}>Start ▶</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* End Page Modal */}
      <Modal visible={showEndPageModal} transparent animationType="slide">
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>✅ Session Complete!</Text>
            <Text style={styles.modalSubtitle}>
              {selectedBook?.title} • {formatTimeReadable(sessionSeconds)}
            </Text>
            <Text style={styles.modalFieldLabel}>Started on page</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Starting page"
              placeholderTextColor="#888"
              keyboardType="number-pad"
              value={endStartPage}
              onChangeText={setEndStartPage}
            />
            <Text style={styles.modalFieldLabel}>Stopped on page</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="What page did you stop on?"
              placeholderTextColor="#888"
              keyboardType="number-pad"
              value={endPage}
              onChangeText={setEndPage}
              autoFocus
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => { setShowEndPageModal(false); setEndPage(''); setEndStartPage(''); }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSave} onPress={stopTimer}>
                <Text style={styles.modalSaveText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Edit Session Modal */}
      <Modal visible={editingSession != null} transparent animationType="slide">
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>✏️ Edit Session</Text>
            <Text style={styles.modalSubtitle}>
              {editingSession?.bookTitle}{editingSession?.dateFormatted ? ` • ${editingSession.dateFormatted}` : ''}
            </Text>
            <Text style={styles.modalFieldLabel}>Started on page</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Starting page"
              placeholderTextColor="#888"
              keyboardType="number-pad"
              value={editStartPage}
              onChangeText={setEditStartPage}
              autoFocus
            />
            <Text style={styles.modalFieldLabel}>Stopped on page</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Ending page"
              placeholderTextColor="#888"
              keyboardType="number-pad"
              value={editEndPage}
              onChangeText={setEditEndPage}
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setEditingSession(null)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSave} onPress={saveSessionEdit}>
                <Text style={styles.modalSaveText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Focus Subject Modal */}
      <Modal visible={showSubjectModal} transparent animationType="slide">
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>What are you focusing on?</Text>
            <Text style={styles.modalSubtitle}>Saved with each focus session. Reading is logged by the reading timer.</Text>
            <View style={styles.subjectOptions}>
              {subjectChoices(focusRows).map(option => {
                const active = option.toLowerCase() === focusSubject.toLowerCase();
                return (
                  <TouchableOpacity
                    key={option}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                    onPress={() => { chooseSubject(option); setShowSubjectModal(false); }}
                  >
                    <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>{option}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={styles.modalFieldLabel}>Something else</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. Team meeting, Taxes, Spanish"
              placeholderTextColor="#888"
              value={subjectInput}
              onChangeText={setSubjectInput}
              maxLength={MAX_SUBJECT_LENGTH}
              returnKeyType="done"
              onSubmitEditing={() => { if (chooseSubject(subjectInput)) setShowSubjectModal(false); }}
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setShowSubjectModal(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalSave}
                onPress={() => {
                  if (chooseSubject(subjectInput)) setShowSubjectModal(false);
                  else Alert.alert('Subject', 'Type a subject, or pick one above.');
                }}
              >
                <Text style={styles.modalSaveText}>Use this</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Edit Focus Session Modal */}
      <Modal visible={editingFocus != null} transparent animationType="slide">
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>✏️ Edit Focus Session</Text>
            <Text style={styles.modalSubtitle}>
              {editingFocus ? new Date(editingFocus.ended_at).toLocaleString('en-US', {
                month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
              }) : ''}
            </Text>
            <Text style={styles.modalFieldLabel}>Subject</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Subject"
              placeholderTextColor="#888"
              value={editFocusSubject}
              onChangeText={setEditFocusSubject}
              maxLength={MAX_SUBJECT_LENGTH}
            />
            <Text style={styles.modalFieldLabel}>Minutes focused</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Minutes"
              placeholderTextColor="#888"
              keyboardType="number-pad"
              value={editFocusMinutes}
              onChangeText={setEditFocusMinutes}
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setEditingFocus(null)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSave} onPress={saveFocusEdit}>
                <Text style={styles.modalSaveText}>Save</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.focusDeleteBtn} onPress={removeFocusSession}>
              <Ionicons name="trash-outline" size={16} color="#ff4444" />
              <Text style={styles.focusDeleteText}>Delete session</Text>
            </TouchableOpacity>
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Focus Length Modal */}
      <Modal visible={showDurationModal} transparent animationType="slide">
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>⏱️ Focus Length</Text>
            <Text style={styles.modalSubtitle}>
              Set how long each work block and break runs. The alert fires when the block ends.
            </Text>
            <Text style={styles.modalFieldLabel}>Work (minutes)</Text>
            <TextInput
              style={styles.modalInput}
              placeholder={String(DEFAULT_FOCUS_DURATIONS.work)}
              placeholderTextColor="#888"
              keyboardType="number-pad"
              value={workMinutesInput}
              onChangeText={setWorkMinutesInput}
              autoFocus
            />
            <Text style={styles.modalFieldLabel}>Break (minutes)</Text>
            <TextInput
              style={styles.modalInput}
              placeholder={String(DEFAULT_FOCUS_DURATIONS.break)}
              placeholderTextColor="#888"
              keyboardType="number-pad"
              value={breakMinutesInput}
              onChangeText={setBreakMinutesInput}
            />
            {pomodoroRunning && (
              <Text style={styles.modalHint}>The running block keeps its end time; the new length applies from the next start.</Text>
            )}
            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.modalCancel} onPress={() => setShowDurationModal(false)}>
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSave} onPress={saveDurations}>
                <Text style={styles.modalSaveText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Add Book Modal */}
      <Modal visible={showAddBookModal} transparent animationType="slide">
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>�� Add Book</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Book title *"
              placeholderTextColor="#888"
              value={newBookTitle}
              onChangeText={setNewBookTitle}
              autoFocus
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Author (optional)"
              placeholderTextColor="#888"
              value={newBookAuthor}
              onChangeText={setNewBookAuthor}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Starting page (default: 1)"
              placeholderTextColor="#888"
              keyboardType="number-pad"
              value={newBookStartPage}
              onChangeText={setNewBookStartPage}
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => {
                  setShowAddBookModal(false);
                  setNewBookTitle('');
                  setNewBookAuthor('');
                  setNewBookStartPage('');
                }}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSave} onPress={addBook}>
                <Text style={styles.modalSaveText}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Finish Book Modal */}
      <Modal visible={showFinishModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.finishEmoji}>🎉</Text>
            <Text style={styles.modalTitle}>Book Finished!</Text>
            <Text style={styles.modalSubtitle}>
              Did you finish "{finishedBook?.title}"?
            </Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={styles.modalCancel}
                onPress={() => { setShowFinishModal(false); setFinishedBook(null); }}
              >
                <Text style={styles.modalCancelText}>Not Yet</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSave} onPress={markBookFinished}>
                <Text style={styles.modalSaveText}>Yes! 🎉</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a2e',
  },
  header: {
    paddingTop: 60,
    paddingHorizontal: 25,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#c9a84c',
    marginBottom: 20,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#16213e',
    borderRadius: 12,
    padding: 4,
    marginBottom: 5,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 10,
  },
  activeTab: {
    backgroundColor: '#c9a84c',
  },
  tabText: {
    color: '#888',
    fontSize: 14,
    fontWeight: '600',
  },
  activeTabText: {
    color: '#1a1a2e',
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 25,
    paddingTop: 15,
  },
  timerCard: {
    backgroundColor: '#16213e',
    borderRadius: 16,
    padding: 30,
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#c9a84c',
    gap: 15,
  },
  timerDisplay: {
    fontSize: 72,
    fontWeight: 'bold',
    color: '#c9a84c',
    letterSpacing: 4,
    fontVariant: ['tabular-nums'],
  },
  timerBookLabel: {
    color: '#888',
    fontSize: 13,
    textAlign: 'center',
  },
  timerButton: {
    backgroundColor: '#c9a84c',
    borderRadius: 50,
    width: 90,
    height: 90,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    marginTop: 5,
  },
  keepPassageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  keepPassageText: {
    color: '#c9a84c',
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  timerButtonRow: {
    flexDirection: 'row',
    gap: 20,
    marginTop: 5,
  },
  timerButtonPause: {
    backgroundColor: '#c9a84c',
  },
  timerButtonStop: {
    backgroundColor: '#ff4444',
  },
  timerButtonText: {
    color: '#1a1a2e',
    fontWeight: 'bold',
    fontSize: 13,
  },
  sectionCard: {
    backgroundColor: '#16213e',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#c9a84c22',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  sectionTitle: {
    color: '#c9a84c',
    fontSize: 16,
    fontWeight: 'bold',
  },
  sectionActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  allNotesLink: {
    color: '#c9a84c',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  addSmallButton: {
    backgroundColor: '#c9a84c',
    borderRadius: 20,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBooks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 15,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#c9a84c33',
    borderStyle: 'dashed',
    justifyContent: 'center',
  },
  emptyBooksText: {
    color: '#c9a84c',
    fontSize: 14,
  },
  bookCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#333',
    marginBottom: 10,
  },
  bookCardSelected: {
    borderColor: '#c9a84c',
    backgroundColor: '#c9a84c11',
  },
  bookInfo: {
    flex: 1,
  },
  bookTitle: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  bookAuthor: {
    color: '#888',
    fontSize: 12,
    marginTop: 2,
  },
  bookPage: {
    color: '#c9a84c',
    fontSize: 11,
    marginTop: 3,
  },
  bookActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bookNotesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  bookNotesCount: {
    color: '#c9a84c',
    fontSize: 12,
    fontWeight: '700',
  },
  sessionCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#c9a84c11',
  },
  sessionLeft: {
    flex: 1,
  },
  sessionBook: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  sessionAuthor: {
    color: '#888',
    fontSize: 11,
    marginTop: 2,
  },
  sessionDate: {
    color: '#555',
    fontSize: 11,
    marginTop: 2,
  },
  sessionPages: {
    color: '#c9a84c',
    fontSize: 11,
    marginTop: 3,
  },
  sessionRight: {
    alignItems: 'center',
    gap: 6,
  },
  sessionTime: {
    color: '#c9a84c',
    fontSize: 13,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: '#000000aa',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: '#16213e',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 25,
    gap: 15,
  },
  finishEmoji: {
    fontSize: 40,
    textAlign: 'center',
  },
  modalTitle: {
    color: '#c9a84c',
    fontSize: 20,
    fontWeight: 'bold',
  },
  modalSubtitle: {
    color: '#888',
    fontSize: 14,
  },
  modalFieldLabel: {
    color: '#c9a84c',
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: -8,
  },
  modalHint: {
    color: '#888',
    fontSize: 12,
    fontStyle: 'italic',
  },
  modalInput: {
    backgroundColor: '#1a1a2e',
    borderRadius: 10,
    padding: 12,
    color: '#fff',
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#c9a84c33',
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 5,
  },
  modalCancel: {
    padding: 12,
    paddingHorizontal: 20,
  },
  modalCancelText: {
    color: '#888',
    fontSize: 15,
  },
  modalSave: {
    backgroundColor: '#c9a84c',
    borderRadius: 10,
    padding: 12,
    paddingHorizontal: 25,
  },
  modalSaveText: {
    color: '#1a1a2e',
    fontWeight: 'bold',
    fontSize: 15,
  },
  pomodoroCard: {
    backgroundColor: '#16213e',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#c9a84c',
    gap: 16,
  },
  pomodoroModes: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  pomodoroEditBtn: {
    padding: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#c9a84c44',
  },
  pomodoroModeBtn: {
    flexShrink: 1,
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#c9a84c44',
  },
  pomodoroModeBtnActive: {
    backgroundColor: '#c9a84c',
    borderColor: '#c9a84c',
  },
  pomodoroModeTxt: {
    color: '#888',
    fontSize: 13,
    fontWeight: '600',
  },
  pomodoroModeTxtActive: {
    color: '#1a1a2e',
  },
  pomodoroDisplay: {
    fontSize: 72,
    fontWeight: 'bold',
    color: '#c9a84c',
    letterSpacing: 4,
    fontVariant: ['tabular-nums'],
  },
  pomodoroDisplayHint: {
    color: '#888',
    fontSize: 11,
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  pomodoroButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  pomodoroStartBtn: {
    backgroundColor: '#c9a84c',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 32,
  },
  pomodoroStartTxt: {
    color: '#1a1a2e',
    fontWeight: 'bold',
    fontSize: 16,
  },
  pomodoroResetBtn: {
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: '#c9a84c44',
  },
  pomodoroResetTxt: {
    color: '#888',
    fontSize: 15,
  },
  pomodoroDoneBtn: {
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: '#4caf5088',
    backgroundColor: '#4caf5011',
  },
  pomodoroDoneTxt: {
    color: '#4caf50',
    fontSize: 15,
    fontWeight: '600',
  },
  pomodoroSessions: {
    color: '#888',
    fontSize: 13,
  },
  pomodoroSessionsCount: {
    color: '#c9a84c',
    fontWeight: 'bold',
  },
  pomodoroStats: {
    alignItems: 'center',
    gap: 4,
  },
  subjectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '100%',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#c9a84c55',
    backgroundColor: '#c9a84c11',
  },
  subjectChipLabel: {
    color: '#888',
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1,
  },
  subjectChipText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
    flexShrink: 1,
  },
  subjectOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterRow: {
    flexGrow: 0,
    marginTop: 10,
    marginBottom: 4,
  },
  filterChip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#c9a84c44',
    marginRight: 8,
  },
  filterChipActive: {
    backgroundColor: '#c9a84c',
    borderColor: '#c9a84c',
  },
  filterChipText: {
    color: '#c9a84c',
    fontSize: 13,
  },
  filterChipTextActive: {
    color: '#1a1a2e',
    fontWeight: '700',
  },
  sessionSubject: {
    color: '#888',
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  focusWeekTotal: {
    color: '#888',
    fontSize: 12,
    marginTop: 4,
    marginBottom: 12,
  },
  focusWeekRow: {
    marginBottom: 10,
  },
  focusWeekLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
    gap: 8,
  },
  focusWeekSubject: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  focusWeekTime: {
    color: '#c9a84c',
    fontSize: 13,
    fontWeight: 'bold',
  },
  focusWeekTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#c9a84c22',
    overflow: 'hidden',
  },
  focusWeekBar: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#c9a84c',
  },
  focusDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  focusDeleteText: {
    color: '#ff4444',
    fontSize: 14,
  },
});