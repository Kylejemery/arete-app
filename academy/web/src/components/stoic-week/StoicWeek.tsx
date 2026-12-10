'use client';

// ─── "How Stoic is your week?" ───────────────────────────────────────────────
// One component, two doors:
//   public  /stoic-week            the free 18, no account, answers kept in
//                                  this browser, the free result on the page
//   member  /dashboard/stoic-week  the full 27 (18 carried over from the free
//                                  quiz if this browser took it), saved, with
//                                  last time beside it and a 30 day retake
// The phone app opens the member page through its signed-in Academy view.

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { QUESTIONS, FREE_QUESTIONS, type Question } from '@/lib/stoic-week/questions';
import { score as scoreOf, isComplete, showOrder, answerOrder, type Responses, type Score, type Version } from '@/lib/stoic-week/scoring';
import { readLocal, writeLocal, clearLocal, loadResults, saveResult, retakeDate, type SavedResult } from '@/lib/stoic-week/storage';
import { FreeResult, FullResult } from './StoicWeekResult';
import type { Discipline } from '@/lib/stoic-week/questions';

export const PUBLIC_URL = 'https://academy.pursuearete.com/stoic-week';
const MEMBER_PATH = '/dashboard/stoic-week';

type Mode = 'public' | 'member';
type Phase = 'loading' | 'intro' | 'quiz' | 'result';

function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

function previousOf(saved: SavedResult | undefined): Record<Discipline, number> | null {
  return saved ? { desire: saved.desire_pct, action: saved.action_pct, assent: saved.assent_pct } : null;
}

export default function StoicWeek({ mode }: { mode: Mode }) {
  const version: Version = mode === 'public' ? 'free' : 'full';
  const all = version === 'free' ? FREE_QUESTIONS : QUESTIONS;

  const [phase, setPhase] = useState<Phase>('loading');
  const [seed, setSeed] = useState(0);
  const [responses, setResponses] = useState<Responses>({});
  const [carried, setCarried] = useState(0);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [history, setHistory] = useState<SavedResult[]>([]);
  const [shown, setShown] = useState<{ score: Score; savedAt: string | null; previous: SavedResult | undefined } | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [shareLabel, setShareLabel] = useState('Share the quiz');
  const [loadError, setLoadError] = useState<string | null>(null);

  // The questions of this run, in their mixed showing order: everything not
  // already answered when the run began. Answers given during the run stay
  // in the list, so Back can return to them.
  const [pending, setPending] = useState<Question[]>([]);
  const finishRef = useRef<((final: Responses) => void) | null>(null);

  // ── Load ────────────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const local = readLocal();
      if (mode === 'public') {
        if (local?.version === 'free' && local.finishedAt && isComplete('free', local.responses)) {
          setSeed(local.seed);
          setResponses(local.responses);
          setShown({ score: scoreOf('free', local.responses), savedAt: null, previous: undefined });
          setPhase('result');
        } else {
          if (local?.version === 'free') { setSeed(local.seed); setResponses(local.responses); }
          setPhase('intro');
        }
        return;
      }

      const { data: { user } } = await supabase.auth.getUser();
      if (cancelled) return;
      if (!user) { window.location.href = `/login?redirectTo=${encodeURIComponent(MEMBER_PATH)}`; return; }
      setUserId(user.id);

      let saved: SavedResult[] = [];
      try { saved = await loadResults(); } catch (e) {
        setLoadError(e instanceof Error ? e.message : 'Your earlier results could not be loaded.');
      }
      if (cancelled) return;
      setHistory(saved);

      // Answers from the free quiz in this browser, or a run left half done.
      if (local && Object.keys(local.responses).length) {
        const keep: Responses = {};
        for (const q of QUESTIONS) {
          const r = local.responses[q.n];
          if (r && r !== 'skip') keep[q.n] = r;
          else if (r === 'skip' && local.version === 'full' && q.canSkip) keep[q.n] = r;
        }
        setResponses(keep);
        setCarried(Object.keys(keep).length);
        setSeed(local.seed || newSeed());
      }

      if (saved[0]) {
        setShown({ score: scoreOf(saved[0].version, saved[0].responses), savedAt: saved[0].created_at, previous: saved[1] });
        setPhase(local && Object.keys(local.responses).length ? 'intro' : 'result');
      } else {
        setPhase('intro');
      }
    })();
    return () => { cancelled = true; };
  }, [mode]);

  // ── Running the quiz ────────────────────────────────────────────────────
  const start = useCallback((fresh: boolean) => {
    const s = fresh || !seed ? newSeed() : seed;
    const kept = fresh ? {} : responses;
    const run = showOrder(all, s).filter((q) => !(q.n in kept));
    setSeed(s);
    setPending(run);
    setResponses(kept);
    if (fresh) setCarried(0);
    setIndex(0);
    setPicked(null);
    setSaveState('idle');
    setSaveError(null);
    writeLocal({ version, seed: s, responses: kept });
    window.scrollTo({ top: 0 });
    if (!run.length && isComplete(version, kept)) { finishRef.current?.(kept); return; }
    setPhase('quiz');
  }, [seed, responses, version, all]);

  const finish = useCallback(async (final: Responses) => {
    const s = scoreOf(version, final);
    if (version === 'free') {
      writeLocal({ version, seed, responses: final, finishedAt: new Date().toISOString() });
      setShown({ score: s, savedAt: null, previous: undefined });
      setPhase('result');
      window.scrollTo({ top: 0 });
      return;
    }
    setShown({ score: s, savedAt: null, previous: history[0] });
    setPhase('result');
    window.scrollTo({ top: 0 });
    if (!userId) return;
    setSaveState('saving');
    try {
      const row = await saveResult(userId, final, s);
      clearLocal();
      setHistory((h) => [row, ...h]);
      setShown({ score: s, savedAt: row.created_at, previous: history[0] });
      setSaveState('saved');
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Unknown error');
      setSaveState('failed');
    }
  }, [version, seed, history, userId]);
  useEffect(() => { finishRef.current = finish; }, [finish]);

  const answer = useCallback((q: Question, id: Responses[number]) => {
    if (picked) return;
    setPicked(`${q.n}:${id}`);
    const next = { ...responses, [q.n]: id };
    setResponses(next);
    writeLocal({ version, seed, responses: next });
    window.setTimeout(() => {
      setPicked(null);
      if (index + 1 < pending.length) {
        setIndex(index + 1);
      } else if (isComplete(version, next)) {
        finish(next);
      } else {
        // Shouldn't happen: go to the first question still unanswered.
        const gap = pending.findIndex((p) => !(p.n in next));
        setIndex(gap >= 0 ? gap : 0);
      }
    }, 220);
  }, [picked, responses, version, seed, index, pending, finish]);

  const share = useCallback(async () => {
    const data = { title: 'How Stoic is your week?', url: PUBLIC_URL };
    try {
      if (navigator.share) { await navigator.share(data); return; }
      await navigator.clipboard.writeText(PUBLIC_URL);
      setShareLabel('Link copied');
      window.setTimeout(() => setShareLabel('Share the quiz'), 2500);
    } catch { /* closed the share sheet */ }
  }, []);

  // ── Screens ─────────────────────────────────────────────────────────────
  if (phase === 'loading') {
    return <p className="text-academy-muted italic text-center py-24">Opening the quiz...</p>;
  }

  if (phase === 'intro') {
    const answered = Object.keys(responses).length;
    const left = all.length - answered;
    const resuming = answered > 0 && left > 0;
    const last = history[0];
    return (
      <div>
        <p className="text-academy-gold text-[11px] font-semibold uppercase tracking-[0.2em] mb-3">
          {version === 'free' ? 'Eighteen scenes' : 'Twenty seven scenes'}
        </p>
        <h1 className="font-serif text-4xl md:text-5xl text-academy-text leading-tight mb-5">How Stoic is your week?</h1>
        <p className="text-academy-text/90 leading-relaxed mb-4">
          Everyday scenes from work, family, money, health and the phone. For each, pick what you would most
          likely do, not what you think you should. The result shows where you stand in Epictetus&apos;s three
          disciplines, desire, action and assent, and what to practice this week.
        </p>
        {version === 'full' && carried > 0 && left > 0 && (
          <p className="text-academy-text/90 leading-relaxed mb-4">
            You answered {carried} already. {left === 1 ? 'One more scene' : `${left} more scenes`} and your full result is ready.
          </p>
        )}
        {version === 'full' && last && (
          <p className="text-sm text-academy-muted mb-4">
            Last taken {new Date(last.created_at).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}: {last.overall}, {last.band}.
          </p>
        )}
        {loadError && <p className="text-sm text-red-300 mb-4">Your earlier results could not be loaded: {loadError}</p>}
        <p className="text-sm text-academy-muted mb-8">
          About {Math.max(1, Math.round(left / 4))} minute{Math.round(left / 4) === 1 ? '' : 's'}.
          {version === 'free' ? ' No account needed, and nothing leaves your browser.' : ' Your result is saved to your account.'}
        </p>
        <div className="flex flex-wrap items-center gap-6">
          <button onClick={() => start(false)} className="btn-primary">
            {resuming ? 'Pick up where you left off' : 'Begin'}
          </button>
          {resuming && (
            <button onClick={() => start(true)} className="text-academy-muted hover:text-academy-text text-sm">Start over</button>
          )}
          {version === 'full' && last && shown && (
            <button onClick={() => setPhase('result')} className="text-academy-gold hover:text-parchment text-sm">See your last result</button>
          )}
        </div>
      </div>
    );
  }

  if (phase === 'quiz') {
    const q = pending[index];
    if (!q) return null;
    const total = all.length;
    const done = total - pending.length + index;
    const chosen = responses[q.n];
    return (
      <div>
        <div className="flex items-center justify-between text-xs text-academy-muted mb-2">
          <span>Scene {done + 1} of {total}</span>
          {index > 0 && (
            <button onClick={() => setIndex(index - 1)} className="hover:text-academy-text">&larr; Back</button>
          )}
        </div>
        <div className="h-0.5 bg-academy-surface mb-10">
          <div className="h-full bg-academy-gold transition-all" style={{ width: `${(done / total) * 100}%` }} />
        </div>

        <h2 className="font-serif text-3xl text-academy-text mb-3">{q.title}</h2>
        <p className="text-academy-text/90 text-lg leading-relaxed mb-8">{q.scene}</p>

        <div className="space-y-3">
          {answerOrder(q, seed).map((a) => {
            const isPicked = picked === `${q.n}:${a.id}` || (!picked && chosen === a.id);
            return (
              <button
                key={a.id}
                onClick={() => answer(q, a.id)}
                className={`block w-full text-left px-5 py-4 border rounded-sm transition-colors leading-relaxed ${
                  isPicked
                    ? 'border-academy-gold bg-academy-gold/10 text-academy-text'
                    : 'border-academy-border bg-academy-card text-academy-text/90 hover:border-academy-gold/60'
                }`}
              >
                {a.text}
              </button>
            );
          })}
          {version === 'full' && q.canSkip && (
            <button
              onClick={() => answer(q, 'skip')}
              className={`block w-full text-left px-5 py-3 text-sm transition-colors ${
                picked === `${q.n}:skip` || (!picked && chosen === 'skip') ? 'text-academy-gold' : 'text-academy-muted hover:text-academy-text'
              }`}
            >
              Doesn&apos;t apply to me
            </button>
          )}
        </div>
      </div>
    );
  }

  // Result
  if (!shown) return null;
  if (version === 'free') {
    return (
      <FreeResult
        score={shown.score}
        onFull={() => { window.location.href = `/signup?redirectTo=${encodeURIComponent(MEMBER_PATH)}`; }}
        onRestart={() => { clearLocal(); start(true); }}
        onShare={share}
        shareLabel={shareLabel}
      />
    );
  }

  const savedNote =
    saveState === 'saving' ? <p className="text-xs text-academy-muted mb-8">Saving your result...</p>
    : saveState === 'failed' ? (
      <p className="text-sm text-red-300 mb-8">
        Your result could not be saved ({saveError}).{' '}
        <button className="underline" onClick={() => finish(responses)}>Try again</button>
      </p>
    ) : null;

  return (
    <FullResult
      score={shown.score}
      previous={previousOf(shown.previous)}
      previousOverall={shown.previous?.overall ?? null}
      retakeOn={shown.savedAt ? retakeDate(shown.savedAt) : null}
      onRetake={() => start(true)}
      savedNote={savedNote}
    />
  );
}
