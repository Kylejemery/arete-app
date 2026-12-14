'use client';

// The classroom for a Seminar Track course (sem-NNN), the same three panels
// as the formation sequence: units on the left, the unit in the middle
// (Reading, Seminar transcript, Quiz), the Socratic Proctor on the right.
// Course data comes from the database through the Railway server
// (server/routes/seminar.js), not from academy/web/src/data.
//
// The reading pane follows licence (Seminar Track spec, Part 2):
// full_text_corpus readings print the public domain text; own_copy readings
// give the assignment, the guide and the corpus summary, and the book is read
// from the student's own copy; the admin alone also sees a private full text.
//
// Progress is the formation sequence's: academy_sessions holds the Proctor
// thread per unit, session_progress the quiz result (StudentQuiz writes it),
// and unit N opens when unit N-1 is passed. The quiz is graded under the
// doctoral standard (lib/doctoral.ts covers sem-8xx).
//
// The Proctor never sees a private full text. For a counterposition course it
// gets the unit's corpus summaries labelled as the object under examination,
// and the fence rule: examine the opponent, never adopt him.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { getOrCreateSession, appendSeminarMessage, getEnrollment } from '@/lib/db';
import { proctorBasePrompt } from '@/lib/proctor-prompt';
import {
  ROLE_LABEL, SEGMENT_LABEL, readingLength, readingOpening, seminarAssignedText, seminarProctorContext,
  type SeminarCourse, type SeminarReading, type SeminarTranscript, type SeminarUnit, type SeminarUnitDetail,
} from '@/lib/seminar-track';
import { ChatMessage, TypingIndicator } from '@/components/seminar/ChatMessage';
import StudentQuiz, { type QuizQuestion } from '@/components/StudentQuiz';
import { ReadingControls, useReadingView } from '@/components/ReadingView';
import { toRoman } from '@/lib/roman';
import { MobilePaneTabs, paneClass, type MobilePane } from '@/components/MobilePanes';
import type { SeminarMessage, SeminarSession } from '@/types';
import { backendHeaders } from '@/lib/backend-auth';
import { seminarReadingKey, useReadingCheckoffs } from '@/lib/readingCheckoffs';
import { ownCopyBookUrl } from '@/data/reading-links';
import { ReadCheck } from '@/components/PreSeminarBriefing';
import { trackedWork } from '@/lib/seminarBook';
import SeminarBookCard from '@/components/seminar-track/SeminarBookCard';
import { REPLY_MAX, nextPlace, placeLabel, placePercent, speakerName, type DialoguePlace, type DialogueReply } from '@/lib/seminar-tutor';
import { useDialoguePlaces, useDialogueReplies } from '@/lib/seminarDialogue';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || '';

type Course = SeminarCourse;
type Unit = SeminarUnit;
type Reading = SeminarReading;
type Transcript = SeminarTranscript;
type UnitDetail = SeminarUnitDetail;

async function authed(path: string) {
  const { data: { session } } = await supabase.auth.getSession();
  // Same origin: app/api/seminar/[...path] forwards to the Railway server.
  const res = await fetch(path, { headers: { Authorization: `Bearer ${session?.access_token ?? ''}` }, cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export default function SeminarTrackCourse({ courseId }: { courseId: string }) {
  const [course, setCourse] = useState<Course | null>(null);
  const [units, setUnits] = useState<Unit[]>([]);
  const [admin, setAdmin] = useState(false);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [activeNumber, setActiveNumber] = useState(1);
  const [detail, setDetail] = useState<UnitDetail | null>(null);
  const [progress, setProgress] = useState<Record<number, string>>({});
  const [tab, setTab] = useState<'reading' | 'transcript' | 'quiz'>('reading');
  // The member's place in each unit's dialogue (seminar_dialogue_places).
  const dialogue = useDialoguePlaces(courseId);
  // Set by "Pick up where you left off": the dialogue opens at that line.
  const [resumeAt, setResumeAt] = useState<number | null>(null);
  const view = useReadingView();
  const [mobilePane, setMobilePane] = useState<MobilePane>('lesson');
  // Full page shows the unit alone, at every width.
  const pane: MobilePane = view.fullPage ? 'lesson' : mobilePane;

  const loadProgress = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase.from('session_progress').select('session_id, status').eq('user_id', user.id).eq('course_id', courseId);
    setProgress(Object.fromEntries((data ?? []).map(r => [r.session_id as number, r.status as string])));
  }, [courseId]);

  useEffect(() => {
    authed(`/api/seminar/courses/${courseId}`).then(r => {
      if (!r.ok) { setBlocked(r.data.error || 'This seminar is not open.'); return; }
      setCourse(r.data.course); setUnits(r.data.units); setAdmin(r.data.admin);
      const n = Number(new URLSearchParams(window.location.search).get('unit'));
      if (Number.isInteger(n) && r.data.units.some((u: Unit) => u.unit_number === n)) setActiveNumber(n);
      else if (r.data.units[0]) setActiveNumber(r.data.units[0].unit_number);
    });
    loadProgress();
  }, [courseId, loadProgress]);

  // Unit N opens when the unit before it is passed; a unit with no approved
  // questions does not gate. The admin sees everything.
  const locked = useMemo(() => {
    const out: Record<number, boolean> = {};
    units.forEach((u, i) => {
      const prev = units[i - 1];
      out[u.unit_number] = !admin && !!prev && prev.question_count > 0 && progress[prev.unit_number] !== 'passed';
    });
    return out;
  }, [units, progress, admin]);

  const active = units.find(u => u.unit_number === activeNumber) ?? null;
  // The seminar's book in the member's own copy, from Focus (SeminarBookCard).
  const work = useMemo(() => trackedWork(course?.source_works), [course]);
  const [bookReadThrough, setBookReadThrough] = useState(0);

  useEffect(() => {
    if (!active || locked[active.unit_number]) { setDetail(null); return; }
    setDetail(null);
    authed(`/api/seminar/units/${active.id}`).then(r => { if (r.ok) setDetail(r.data); });
  }, [active, locked]);

  if (blocked) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <h2 className="font-serif text-2xl text-academy-text mb-3">Seminar</h2>
        <p className="text-academy-muted text-sm max-w-sm">{blocked}</p>
        <Link href="/dashboard/courses" className="text-academy-gold text-xs font-semibold mt-6">Course catalog &rarr;</Link>
      </div>
    );
  }
  if (!course) return <p className="text-academy-muted text-sm italic p-8">Opening the seminar room...</p>;

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100dvh-4.5rem)] md:h-[calc(100vh-4rem)] min-h-0">
      {!view.fullPage && <MobilePaneTabs active={pane} onChange={setMobilePane} agentLabel="Proctor" sessionsLabel="Units" />}
      {/* Units */}
      <aside className={`${paneClass('sessions', pane, 'block')} flex-1 min-h-0 lg:flex-none lg:w-[220px] flex-shrink-0 lg:border-r border-academy-border overflow-y-auto py-6 px-4 ${view.fullPage ? '!hidden' : ''}`}>
        <p className="text-[10px] font-bold tracking-[0.2em] uppercase text-academy-gold mb-1">{course.id.replace('sem-', 'SEM ')}</p>
        <h1 className="font-serif text-lg text-academy-text leading-snug mb-1">{course.title}</h1>
        {course.subtitle && <p className="text-academy-muted text-xs italic mb-5">{course.subtitle}</p>}
        {admin && course.status !== 'published' && (
          <p className="text-[10px] uppercase tracking-widest text-academy-gold border border-academy-gold/40 rounded px-2 py-1 mb-4">Draft · visible to you</p>
        )}
        {work && <SeminarBookCard courseId={courseId} work={work} onReadThrough={setBookReadThrough} />}
        <ul className="space-y-1">
          {units.map(u => (
            <li key={u.id}>
              <button
                onClick={() => { if (!locked[u.unit_number]) { setActiveNumber(u.unit_number); setMobilePane('lesson'); } }}
                disabled={locked[u.unit_number]}
                className={`w-full text-left rounded px-2 py-2 text-sm flex gap-2 ${u.unit_number === activeNumber ? 'bg-academy-card text-academy-gold' : locked[u.unit_number] ? 'text-academy-muted/50' : 'text-academy-text hover:bg-academy-card/60'}`}
              >
                <span className="font-serif w-6 flex-shrink-0">{toRoman(u.unit_number)}</span>
                <span className="leading-snug">
                  {u.title}
                  {progress[u.unit_number] === 'passed' && <span className="text-academy-gold text-[10px] ml-1">· passed</span>}
                  {u.unit_number <= bookReadThrough && <span className="text-academy-muted text-[10px] ml-1">· book read</span>}
                  {placeLabel(dialogue.places[u.unit_number]) && <span className="text-academy-muted text-[10px] ml-1">· {placeLabel(dialogue.places[u.unit_number])!.toLowerCase()}</span>}
                  {admin && u.status !== 'published' && <span className="text-academy-muted text-[10px] ml-1">· {u.status}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {/* The unit */}
      <main className={`${paneClass('lesson', pane, 'block')} flex-1 min-w-0 min-h-0 overflow-y-auto px-5 sm:px-8 pb-6`}>
        <ReadingControls view={view} />
        <div className={`pt-2 ${view.fullPage ? 'max-w-3xl mx-auto' : ''}`} style={view.contentStyle}>
        {!active ? (
          <p className="text-academy-muted italic text-sm">No units are open yet.</p>
        ) : locked[active.unit_number] ? (
          <p className="text-academy-muted text-sm">Pass the quiz for the previous unit to open this one.</p>
        ) : !detail ? (
          <p className="text-academy-muted italic text-sm">Laying out the readings...</p>
        ) : (
          <>
            <p className="text-[10px] font-bold tracking-[0.2em] uppercase text-academy-gold mb-1">Unit {toRoman(active.unit_number)}</p>
            <h2 className="font-serif text-2xl text-academy-text mb-3">{active.title}</h2>
            {active.objectives?.length > 0 && (
              <ul className="text-sm text-academy-muted mb-5 list-disc pl-5 space-y-1">{active.objectives.map((o, i) => <li key={i}>{o}</li>)}</ul>
            )}
            {tab !== 'transcript' && detail.transcript && (() => {
              const place = dialogue.places[active.unit_number];
              if (!place || placePercent(place) >= 100 || !detail.transcript.turns.some(t => t.n === place.lastTurn)) return null;
              return (
                <button
                  type="button"
                  onClick={() => { setResumeAt(place.lastTurn); setTab('transcript'); }}
                  className="mb-5 text-sm text-academy-gold hover:underline"
                >
                  Pick up the seminar where you left off · {placePercent(place)}% read <span aria-hidden>→</span>
                </button>
              );
            })()}
            <div className="flex gap-6 border-b border-academy-border mb-6 text-sm">
              {(['reading', 'transcript', 'quiz'] as const).map(t => (
                <button key={t} onClick={() => setTab(t)} className={`pb-2 -mb-px ${tab === t ? 'text-academy-gold border-b-2 border-academy-gold' : 'text-academy-muted'}`}>
                  {t === 'reading' ? 'Reading' : t === 'transcript' ? 'Seminar' : `Quiz${detail.questions.length ? ` (${detail.questions.length})` : ''}`}
                </button>
              ))}
            </div>
            {tab === 'reading' && <ReadingPane key={`${courseId}-${active.unit_number}`} courseId={courseId} unit={active.unit_number} readings={detail.readings} admin={detail.admin} />}
            {tab === 'transcript' && (
              <TranscriptView
                key={`${courseId}-${active.unit_number}`}
                courseId={courseId}
                unit={active.unit_number}
                transcript={detail.transcript}
                place={dialogue.places[active.unit_number]}
                onPlace={dialogue.save}
                resumeAt={resumeAt}
                onResumed={() => setResumeAt(null)}
              />
            )}
            {tab === 'quiz' && (
              detail.questions.length === 0
                ? <p className="text-academy-muted italic text-sm">This unit has no written questions yet.</p>
                : <StudentQuiz
                    key={`${courseId}-${active.unit_number}`}
                    courseId={courseId}
                    sessionId={active.unit_number}
                    questions={detail.questions.map(q => ({ question: q.prompt, answer: q.answer } as QuizQuestion))}
                    onSubmitted={loadProgress}
                  />
            )}
          </>
        )}
        </div>
      </main>

      {/* The Proctor: hidden, not unmounted, in full page so it keeps its thread. */}
      <aside className={`${paneClass('agent', pane, 'flex')} flex-1 lg:flex-none lg:w-[380px] flex-shrink-0 lg:border-l border-academy-border flex-col min-h-0 ${view.fullPage ? '!hidden' : ''}`}>
        {active && detail && !locked[active.unit_number]
          ? <ProctorPanel key={active.id} course={course} unit={active} detail={detail} />
          : <p className="text-academy-muted italic text-sm p-6">The Proctor convenes when a unit is open.</p>}
      </aside>
    </div>
  );
}

// ── Reading pane ────────────────────────────────────────────────────────────

// Each reading can be ticked off as read (reading_checkoffs, course sem-NNN,
// session = unit number), the same ticks the PHIL briefings and the phone keep.
function ReadingPane({ courseId, unit, readings, admin }: { courseId: string; unit: number; readings: Reading[]; admin: boolean }) {
  const checkoffs = useReadingCheckoffs(courseId, unit);
  if (!readings.length) return <p className="text-academy-muted italic text-sm">No readings are assigned to this unit.</p>;
  const readCount = readings.filter(r => checkoffs.done.has(seminarReadingKey(r))).length;
  return (
    <div className="space-y-8">
      <p className="text-xs text-academy-muted -mb-4">{readCount} of {readings.length} read</p>
      {readings.map(r => (
        <section key={r.id} className="bg-academy-card border border-academy-border rounded-lg p-5">
          <div className="flex items-start justify-between gap-3">
            <p className="text-[10px] font-bold tracking-[0.2em] uppercase text-academy-gold mb-1">{ROLE_LABEL[r.role] ?? r.role}</p>
            <label className="flex items-center gap-2 text-xs text-academy-muted cursor-pointer select-none">
              <ReadCheck
                checked={checkoffs.done.has(seminarReadingKey(r))}
                onToggle={() => checkoffs.toggle(seminarReadingKey(r))}
                disabled={!checkoffs.ready}
                label={`${r.author}, ${r.work}${r.locator ? `, ${r.locator}` : ''}`}
              />
              {checkoffs.done.has(seminarReadingKey(r)) ? 'Read' : 'Mark as read'}
            </label>
          </div>
          <h3 className="font-serif text-lg text-academy-text">{r.author}, <em>{r.work}</em></h3>
          <p className="text-academy-muted text-xs mb-3">
            {r.locator}
            {r.access === 'full_text_corpus' && r.passages.length > 0 && <> · about {readingLength(r.passages).minutes} min</>}
          </p>
          {r.reading_guide && (
            <p className="text-sm italic text-[#e0d5b5] border-l-2 border-academy-gold pl-3 mb-4">{r.reading_guide}</p>
          )}

          {r.access === 'own_copy' && (
            <p className="text-sm text-academy-text mb-4">
              Read this in your own copy: {r.author}, <em>{r.work}</em>, {r.locator}. The Academy does not reproduce the book.
              {ownCopyBookUrl(r) && (
                <>
                  {' '}
                  <a
                    href={ownCopyBookUrl(r)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Publisher's page for the book"
                    className="text-academy-gold hover:underline whitespace-nowrap"
                  >
                    The book at the publisher <span aria-hidden>↗</span>
                  </a>
                </>
              )}
            </p>
          )}

          {admin && r.full_text && (
            <details className="mb-4">
              <summary className="cursor-pointer text-xs uppercase tracking-widest text-academy-gold">Your private copy · visible only to you</summary>
              <div className="mt-3 max-h-[60vh] overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-academy-text font-serif">{r.full_text}</div>
            </details>
          )}

          {r.passages.length > 0 && (
            r.access === 'full_text_corpus' ? (
              <CorpusText passages={r.passages} />
            ) : (
              <details>
                <summary className="cursor-pointer text-xs uppercase tracking-widest text-academy-muted">Corpus summary</summary>
                <div className="mt-3 space-y-3">
                  {r.passages.map(p => <p key={p.chunk_id} className="whitespace-pre-wrap text-sm leading-relaxed text-academy-muted">{p.text}</p>)}
                </div>
              </details>
            )
          )}
        </section>
      ))}
    </div>
  );
}

// A printed corpus reading opens on its first paragraphs; the rest waits for
// "Keep reading". Printed whole, several Seneca readings stacked in one unit
// ran to thousands of words, an endless scroll on a phone. Expanded, each
// passage keeps its label and its link to its place in the Library, and
// "Show less" folds the text and returns the reader to the reading's top.
function CorpusText({ passages }: { passages: Reading['passages'] }) {
  const [open, setOpen] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const { minutes } = readingLength(passages);
  const opening = readingOpening(passages);
  const libraryLink = (chunkId: string) => (
    <a
      href={`/library?chunk=${encodeURIComponent(chunkId)}`}
      target="_blank"
      rel="noopener noreferrer"
      title="Read this passage in its place in the Library"
      className="text-xs text-academy-gold hover:underline whitespace-nowrap"
    >
      Read in the Library <span aria-hidden>→</span>
    </a>
  );
  const paras = (text: string) => text.split(/\n\s*\n/).map(t => t.trim()).filter(Boolean);
  const prose = 'text-sm leading-relaxed text-academy-text font-serif';

  if (!open) {
    return (
      <div ref={top}>
        <div className="relative">
          <div className="space-y-3">
            {opening.paragraphs.map((t, i) => <p key={i} className={prose}>{t}</p>)}
          </div>
          {opening.more && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-academy-card to-transparent" />}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-3">
          {opening.more && (
            <button type="button" onClick={() => setOpen(true)} className="text-sm text-academy-gold hover:underline">
              Keep reading · about {minutes} min
            </button>
          )}
          {libraryLink(passages[0].chunk_id)}
        </div>
      </div>
    );
  }
  return (
    <div ref={top} className="space-y-5">
      {passages.map(p => (
        <div key={p.chunk_id}>
          <div className="flex items-baseline justify-between gap-3 mb-1">
            {p.section_label ? <p className="text-[10px] uppercase tracking-widest text-academy-muted">{p.section_label}</p> : <span />}
            {libraryLink(p.chunk_id)}
          </div>
          <div className="space-y-3">
            {paras(p.text).map((t, i) => <p key={i} className={prose}>{t}</p>)}
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() => { setOpen(false); top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }}
        className="text-sm text-academy-gold hover:underline"
      >
        Show less
      </button>
    </div>
  );
}

// ── The seminar transcript, as a script ─────────────────────────────────────
//
// The member's place is kept as they read: the top line on screen is where
// they are, the lowest line they have seen is how far they got. Nothing is
// saved until they scroll or pick up where they left off, so opening a unit
// never moves their place back to the top. Under any line they can reply;
// the reply sits in the dialogue as a third voice and the Tutor answers it
// (lib/seminarDialogue.ts, lib/seminar-tutor.ts).

const PLACE_SAVE_MS = 1500;

function TranscriptView({ courseId, unit, transcript, place, onPlace, resumeAt, onResumed }: {
  courseId: string;
  unit: number;
  transcript: Transcript | null;
  place: DialoguePlace | undefined;
  onPlace: (p: DialoguePlace) => void;
  resumeAt: number | null;
  onResumed: () => void;
}) {
  const turnEls = useRef(new Map<number, HTMLDivElement>());
  const visible = useRef(new Set<number>());
  const armed = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const placeRef = useRef(place);
  placeRef.current = place;
  const replies = useDialogueReplies(courseId, unit);
  // The open reply box: which line, and words and an error to put back if a send saved nothing.
  const [composing, setComposing] = useState<{ turn: number; text: string; error: string | null } | null>(null);

  const turns = useMemo(() => transcript?.turns ?? [], [transcript]);
  const numbers = useMemo(() => turns.map(t => t.n), [turns]);
  const version = transcript?.version ?? null;
  const resumable = !!place && placePercent(place) < 100 && numbers.indexOf(place.lastTurn) > 0;

  const scrollToTurn = useCallback((n: number) => {
    armed.current = true;
    turnEls.current.get(n)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, []);

  // Opened from "Pick up the seminar where you left off".
  useEffect(() => {
    if (resumeAt == null || !turns.length) return;
    const id = requestAnimationFrame(() => { scrollToTurn(resumeAt); onResumed(); });
    return () => cancelAnimationFrame(id);
  }, [resumeAt, turns.length, scrollToTurn, onResumed]);

  const flush = useCallback(() => {
    if (!armed.current || !visible.current.size) return;
    const shown = [...visible.current].map(n => numbers.indexOf(n)).filter(i => i >= 0);
    if (!shown.length) return;
    const next = nextPlace(placeRef.current, numbers, Math.min(...shown), Math.max(...shown), version);
    if (!next) return;
    const prev = placeRef.current;
    if (prev && prev.lastTurn === next.lastTurn && prev.furthestTurn === next.furthestTurn && prev.turnCount === next.turnCount) return;
    onPlace({ unitNumber: unit, ...next });
  }, [numbers, version, unit, onPlace]);

  useEffect(() => {
    if (!turns.length) return;
    const schedule = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, PLACE_SAVE_MS);
    };
    const observer = new IntersectionObserver(entries => {
      for (const e of entries) {
        const n = Number((e.target as HTMLElement).dataset.turn);
        if (e.isIntersecting) visible.current.add(n); else visible.current.delete(n);
      }
      schedule();
    }, { threshold: 0.4 });
    turnEls.current.forEach(el => observer.observe(el));
    // Only a scroll by the reader arms the saving (any scrolling element).
    const onScroll = () => { armed.current = true; schedule(); };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => {
      observer.disconnect();
      document.removeEventListener('scroll', onScroll, { capture: true });
      if (timer.current) { clearTimeout(timer.current); flush(); }
    };
  }, [turns, flush]);

  if (!transcript) return <p className="text-academy-muted italic text-sm">The seminar for this unit is being prepared.</p>;
  const name = (k: string) => speakerName(transcript, k);
  const tutorName = name('tutor');
  const byTurn = new Map<number, DialogueReply[]>();
  for (const r of replies.replies) byTurn.set(r.afterTurn, [...(byTurn.get(r.afterTurn) ?? []), r]);
  let lastSegment = '';
  let note = 0;
  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <p className="text-academy-muted text-xs">
          {transcript.word_count} words · about {transcript.est_minutes} minutes
          {place && placePercent(place) > 0 && <> · {placePercent(place) >= 100 ? 'read to the end' : `${placePercent(place)}% read`}</>}
        </p>
        <button disabled className="text-xs uppercase tracking-widest text-academy-muted border border-academy-border rounded px-3 py-1.5 cursor-not-allowed" title="Audio is not available yet">
          Listen · coming later
        </button>
      </div>
      {resumable && (
        <button type="button" onClick={() => scrollToTurn(place!.lastTurn)} className="mb-6 text-sm text-academy-gold hover:underline">
          Pick up where you left off <span aria-hidden>↓</span>
        </button>
      )}
      <div className="space-y-4 max-w-2xl">
        {turns.map(t => {
          const head = t.segment !== lastSegment ? SEGMENT_LABEL[t.segment] ?? t.segment : null;
          lastSegment = t.segment;
          const under = byTurn.get(t.n) ?? [];
          return (
            <div key={t.n} data-turn={t.n} ref={el => { if (el) turnEls.current.set(t.n, el); else turnEls.current.delete(t.n); }} className="scroll-mt-4">
              {head && <p className="text-[10px] font-bold tracking-[0.2em] uppercase text-academy-gold mt-6 mb-2">{head}</p>}
              <p className="text-sm leading-relaxed text-academy-text">
                <span className={`font-semibold ${t.speaker === 'tutor' ? 'text-academy-gold' : 'text-[#e0d5b5]'}`}>{name(t.speaker)}.</span>{' '}
                {t.text}
                {t.cites.map((c, i) => {
                  note += 1;
                  return (
                    <sup key={i} className="text-academy-gold cursor-help ml-0.5" title={`${c.author}, ${c.work}${c.locator ? `, ${c.locator}` : ''}`}>{note}</sup>
                  );
                })}
              </p>
              {under.length > 0 && (
                <div className="mt-3 ml-4 pl-4 border-l-2 border-academy-gold/40 space-y-3">
                  {under.map(r => (
                    <ReplyExchange
                      key={r.id}
                      reply={r}
                      tutorName={tutorName}
                      waiting={replies.waiting.has(r.id)}
                      error={replies.errors[r.id]}
                      onRetry={() => replies.retry(r.id)}
                      onRemove={() => replies.remove(r.id)}
                    />
                  ))}
                </div>
              )}
              {composing?.turn === t.n ? (
                <ReplyComposer
                  key={`${composing.text}|${composing.error ?? ''}`}
                  to={name(t.speaker)}
                  initialText={composing.text}
                  initialError={composing.error}
                  onCancel={() => setComposing(null)}
                  onSend={body => {
                    // The box closes at once; the reply shows under the line while the Tutor answers.
                    setComposing(null);
                    replies.send(t.n, body).then(err => { if (err) setComposing({ turn: t.n, text: body, error: err }); });
                  }}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setComposing({ turn: t.n, text: '', error: null })}
                  className="mt-1 text-[11px] uppercase tracking-widest text-academy-muted hover:text-academy-gold"
                  aria-label={`Reply to ${name(t.speaker)}`}
                >
                  {under.length ? 'Reply again' : 'Reply'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ReplyExchange({ reply, tutorName, waiting, error, onRetry, onRemove }: {
  reply: DialogueReply; tutorName: string; waiting: boolean; error?: string; onRetry: () => void; onRemove: () => void;
}) {
  const pending = reply.id.startsWith('pending-');
  return (
    <div className="space-y-2">
      <p className="text-sm leading-relaxed text-academy-text">
        <span className="font-semibold text-sky-300">You.</span>{' '}
        <span className="whitespace-pre-wrap">{reply.body}</span>
      </p>
      {reply.tutorReply ? (
        <p className="text-sm leading-relaxed text-academy-text">
          <span className="font-semibold text-academy-gold">{tutorName}.</span>{' '}
          <span className="whitespace-pre-wrap">{reply.tutorReply}</span>
        </p>
      ) : waiting ? (
        <p className="text-xs italic text-academy-muted">{tutorName} is thinking about your reply...</p>
      ) : (
        <p className="text-xs text-amber-300">
          {error ?? `${tutorName} has not answered yet.`}{' '}
          <button type="button" onClick={onRetry} className="text-academy-gold hover:underline">Ask again</button>
        </p>
      )}
      {!pending && !waiting && (
        <button type="button" onClick={onRemove} className="text-[10px] uppercase tracking-widest text-academy-muted/70 hover:text-academy-muted">
          Remove
        </button>
      )}
    </div>
  );
}

function ReplyComposer({ to, initialText, initialError, onSend, onCancel }: {
  to: string; initialText: string; initialError: string | null; onSend: (body: string) => void; onCancel: () => void;
}) {
  const [text, setText] = useState(initialText);
  const error = initialError;
  const send = () => {
    const body = text.trim();
    if (body) onSend(body);
  };
  return (
    <div className="mt-3 ml-4">
      <textarea
        autoFocus
        value={text}
        onChange={e => setText(e.target.value.slice(0, REPLY_MAX))}
        onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }}
        rows={3}
        placeholder={`Your reply to ${to}`}
        className="w-full bg-academy-card border border-academy-border rounded p-3 text-base lg:text-sm text-academy-text resize-none focus:outline-none focus:border-academy-gold/60"
      />
      {error && <p role="alert" className="text-xs text-amber-300 mt-1">{error}</p>}
      <div className="flex gap-4 mt-2">
        <button type="button" onClick={send} disabled={!text.trim()} className="text-xs font-bold tracking-widest uppercase bg-academy-gold text-academy-bg rounded px-4 py-2 disabled:opacity-40">
          Send
        </button>
        <button type="button" onClick={onCancel} className="text-xs uppercase tracking-widest text-academy-muted hover:text-academy-text">
          Cancel
        </button>
      </div>
    </div>
  );
}

// ── The Socratic Proctor ────────────────────────────────────────────────────

function ProctorPanel({ course, unit, detail }: { course: Course; unit: Unit; detail: UnitDetail }) {
  const [session, setSession] = useState<SeminarSession | null>(null);
  const [messages, setMessages] = useState<SeminarMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tier, setTier] = useState('auditor');
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getOrCreateSession(course.id, 'socratic-proctor', unit.unit_number).then(s => {
      setSession(s);
      setMessages((s?.messages as SeminarMessage[]) ?? []);
    });
    getEnrollment().then(e => { if (e) setTier(e.tier); });
  }, [course.id, unit.unit_number]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, loading]);

  const send = async () => {
    if (!input.trim() || loading || !session) return;
    const userMsg: SeminarMessage = { role: 'user', content: input.trim(), timestamp: Date.now() };
    const next = [...messages, userMsg];
    setMessages(next); setInput(''); setError(null); setLoading(true);
    try {
      const systemPrompt = proctorBasePrompt(course.id, seminarAssignedText(course, detail), tier)
        + `\n\n${seminarProctorContext(course, unit, detail)}`;
      const { data: { user } } = await supabase.auth.getUser();
      const res = await fetch(`${API_BASE}/api/academy/seminar`, {
        method: 'POST',
        headers: await backendHeaders(),
        body: JSON.stringify({
          courseId: course.id, agentId: 'socratic-proctor', sessionId: session.id, systemPrompt,
          userId: user?.id, sessionNumber: unit.unit_number,
          messages: next.map(m => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      const text: string | undefined = res.ok ? (data.content?.[0]?.text ?? data.response) : undefined;
      if (!text) throw new Error(`seminar ${res.status}`);
      const reply: SeminarMessage = { role: 'assistant', content: text, timestamp: Date.now() };
      setMessages(prev => [...prev, reply]);
      // Saved only once the exchange succeeded, so a failure leaves no half-turn.
      await appendSeminarMessage(session.id, userMsg).catch(console.error);
      await appendSeminarMessage(session.id, reply).catch(console.error);
    } catch {
      // Nothing was saved: put the message back in the box to resend.
      setMessages(messages);
      setInput(userMsg.content);
      setError('The Proctor could not answer just now. Your message is still in the box; send it again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="px-5 py-4 border-b border-academy-border">
        <p className="text-[10px] font-bold tracking-[0.2em] uppercase text-academy-gold">Socratic Proctor</p>
        <p className="text-academy-muted text-xs mt-1">Bring the objection the seminar leaves standing.</p>
      </div>
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        {messages.length === 0 && <p className="text-academy-muted italic text-sm">Read, then come and defend what you think the reading shows.</p>}
        {messages.map((m, i) => <ChatMessage key={i} message={m} agentName="Proctor" />)}
        {loading && <TypingIndicator agentName="Proctor" />}
        <div ref={end} />
      </div>
      <div className="border-t border-academy-border p-4">
        {error && <p role="alert" className="text-xs text-amber-300 mb-2">{error}</p>}
        <textarea
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
          rows={3}
          placeholder="Answer the Proctor"
          className="w-full bg-academy-card border border-academy-border rounded p-3 text-base lg:text-sm text-academy-text resize-none focus:outline-none focus:border-academy-gold/60"
        />
        <button onClick={send} disabled={loading || !input.trim() || !session} className="mt-2 w-full text-xs font-bold tracking-widest uppercase bg-academy-gold text-academy-bg rounded py-2 disabled:opacity-40">
          Send
        </button>
      </div>
    </>
  );
}
