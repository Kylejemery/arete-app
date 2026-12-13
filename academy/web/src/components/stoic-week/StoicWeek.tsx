'use client';

// ─── "How Stoic is your week?" ───────────────────────────────────────────────
// One component, two doors:
//   public  /stoic-week            the free 18, no account, answers kept in
//                                  this browser, the free result on the page
//   member  /dashboard/stoic-week  the full 27 (18 carried over from the free
//                                  quiz if this browser took it), saved, with
//                                  last time beside it and a 30 day retake
// The phone app opens the member page through its signed-in Academy view.
//
// A first take shows the classic set. Retakes draw from the scenario bank,
// with harder scenes in the disciplines that scored well last time
// (lib/stoic-week/draw.ts).
//
// Each step a browser reaches (opened, began, finished, asked for the full
// result) is counted anonymously, with no answers (lib/stoic-week/track.ts).

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { type Question } from '@/lib/stoic-week/questions';
import { score as scoreOf, isComplete, showOrder, answerOrder, type Responses, type Score, type Version } from '@/lib/stoic-week/scoring';
import {
  readLocal, writeLocal, clearLocal, loadResults, saveResult, retakeDate,
  readLocalHistory, pushLocalHistory, type SavedResult, type LocalProgress,
} from '@/lib/stoic-week/storage';
import {
  planTake, extendTake, stagesOf, harderThan, itemsOf, scenesOf, classicSet, type PastTake,
} from '@/lib/stoic-week/draw';
import { FreeResult, FullResult } from './StoicWeekResult';
import ShareQuiz from './ShareQuiz';
import { trackQuizStep } from '@/lib/stoic-week/track';
import type { Discipline } from '@/lib/stoic-week/questions';

const MEMBER_PATH = '/dashboard/stoic-week';

type Mode = 'public' | 'member';
type Phase = 'loading' | 'intro' | 'quiz' | 'result';

function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

function previousOf(saved: SavedResult | undefined): Record<Discipline, number> | null {
  return saved ? { desire: saved.desire_pct, action: saved.action_pct, assent: saved.assent_pct } : null;
}

function pastOfSaved(saved: SavedResult): PastTake {
  return { items: itemsOf(saved.responses), pct: { desire: saved.desire_pct, action: saved.action_pct, assent: saved.assent_pct } };
}

/** The scenes a stored run showed: its own list, or the classic set for runs saved before the bank. */
function setOfLocal(local: LocalProgress): Question[] {
  return local.items?.length ? scenesOf(local.items) : classicSet(local.version);
}

/** A saved or finished take, scored over the scenes it showed. */
function scoreTake(version: Version, responses: Responses): Score {
  return scoreOf(version, responses, scenesOf(itemsOf(responses)));
}

type Shown = { score: Score; savedAt: string | null; previous: SavedResult | undefined; harder: Discipline[] };

export default function StoicWeek({ mode }: { mode: Mode }) {
  const version: Version = mode === 'public' ? 'free' : 'full';

  const [phase, setPhase] = useState<Phase>('loading');
  const [seed, setSeed] = useState(0);
  const [responses, setResponses] = useState<Responses>({});
  const [carried, setCarried] = useState(0);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [history, setHistory] = useState<SavedResult[]>([]);
  // The scenes of this take: the classic set on a first take, a draw after.
  const [set, setSet] = useState<Question[]>(() => classicSet(version));
  const [shown, setShown] = useState<Shown | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // The questions of this run, in their mixed showing order: everything not
  // already answered when the run began. Answers given during the run stay
  // in the list, so Back can return to them.
  const [pending, setPending] = useState<Question[]>([]);
  const finishRef = useRef<((final: Responses) => void) | null>(null);

  // ── Load ────────────────────────────────────────────────────────────────
  // The public page counts one open per browser (the table keeps the first).
  useEffect(() => {
    if (mode === 'public') trackQuizStep('view', { version: 'free' });
  }, [mode]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const local = readLocal();
      const localPast: PastTake[] = readLocalHistory();
      if (mode === 'public') {
        if (local?.version === 'free') {
          const items = setOfLocal(local);
          setSet(items);
          setSeed(local.seed);
          setResponses(local.responses);
          if (local.finishedAt && isComplete('free', local.responses, items)) {
            // The finished take is history[0] once saved there; compare with the one before.
            const nums = items.map((q) => q.n);
            const before = localPast.find((t) => t.items.join() !== nums.join());
            const done = scoreOf('free', local.responses, items);
            // A take finished before the bank shipped is not in the history yet.
            if (!localPast.some((t) => t.items.join() === nums.join())) {
              pushLocalHistory({ items: nums, pct: done.pct, at: local.finishedAt });
            }
            setShown({ score: done, savedAt: null, previous: undefined, harder: harderThan(nums, before?.items) });
            setPhase('result');
            return;
          }
        } else {
          const s = newSeed();
          setSeed(s);
          setSet(planTake('free', localPast, s));
        }
        setPhase('intro');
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

      // Earlier takes, newest first: saved ones, then free takes in this browser.
      const past = [...saved.map(pastOfSaved), ...localPast];
      const seen = past.map((t) => t.items);

      // Answers from the free quiz in this browser, or a run left half done.
      if (local && Object.keys(local.responses).length) {
        const s = local.seed || newSeed();
        const base = setOfLocal(local);
        let items: Question[];
        if (local.version === 'full') {
          items = base;
        } else if (!saved.length && base.every((q) => classicSet('full').includes(q))) {
          // A first full take after the classic free 18: the classic 27.
          items = classicSet('full');
        } else {
          // The free take's scenes, topped up to a full take at the stages earned.
          items = extendTake(base, 'full', stagesOf(base.map((q) => q.n)), seen, s);
        }
        const keep: Responses = {};
        for (const q of items) {
          const r = local.responses[q.n];
          if (r && r !== 'skip') keep[q.n] = r;
          else if (r === 'skip' && local.version === 'full' && q.canSkip) keep[q.n] = r;
        }
        setSet(items);
        setResponses(keep);
        setCarried(Object.keys(keep).length);
        setSeed(s);
      } else {
        const s = newSeed();
        setSeed(s);
        setSet(planTake('full', past, s));
      }

      if (saved[0]) {
        setShown({
          score: scoreTake(saved[0].version, saved[0].responses),
          savedAt: saved[0].created_at,
          previous: saved[1],
          harder: harderThan(itemsOf(saved[0].responses), saved[1] && itemsOf(saved[1].responses)),
        });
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
    // A fresh start draws again from everything taken so far; otherwise the
    // take keeps the scenes it began with.
    const past: PastTake[] = [...(version === 'full' ? history.map(pastOfSaved) : []), ...readLocalHistory()];
    const items = fresh ? planTake(version, past, s) : set;
    const run = showOrder(items, s).filter((q) => !(q.n in kept));
    setSeed(s);
    setSet(items);
    setPending(run);
    setResponses(kept);
    if (fresh) setCarried(0);
    setIndex(0);
    setPicked(null);
    setSaveState('idle');
    setSaveError(null);
    writeLocal({ version, seed: s, responses: kept, items: items.map((q) => q.n) });
    // Picking up the same take sends the same seed, so it is not a new start.
    trackQuizStep('start', { take: s, version });
    window.scrollTo({ top: 0 });
    if (!run.length && isComplete(version, kept, items)) { finishRef.current?.(kept); return; }
    setPhase('quiz');
  }, [seed, responses, version, set, history]);

  const finish = useCallback(async (final: Responses) => {
    const s = scoreOf(version, final, set);
    const nums = set.map((q) => q.n);
    trackQuizStep(version === 'free' ? 'finish' : 'member_finish', { take: seed, version });
    if (version === 'free') {
      const at = new Date().toISOString();
      const before = readLocalHistory()[0];
      writeLocal({ version, seed, responses: final, items: nums, finishedAt: at });
      pushLocalHistory({ items: nums, pct: s.pct, at });
      setShown({ score: s, savedAt: null, previous: undefined, harder: harderThan(nums, before?.items) });
      setPhase('result');
      window.scrollTo({ top: 0 });
      return;
    }
    const harder = harderThan(nums, history[0] && itemsOf(history[0].responses));
    setShown({ score: s, savedAt: null, previous: history[0], harder });
    setPhase('result');
    window.scrollTo({ top: 0 });
    if (!userId) return;
    setSaveState('saving');
    try {
      const row = await saveResult(userId, final, s);
      clearLocal();
      setHistory((h) => [row, ...h]);
      setShown({ score: s, savedAt: row.created_at, previous: history[0], harder });
      setSaveState('saved');
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Unknown error');
      setSaveState('failed');
    }
  }, [version, seed, set, history, userId]);
  useEffect(() => { finishRef.current = finish; }, [finish]);

  const answer = useCallback((q: Question, id: Responses[number]) => {
    if (picked) return;
    setPicked(`${q.n}:${id}`);
    const next = { ...responses, [q.n]: id };
    setResponses(next);
    writeLocal({ version, seed, responses: next, items: set.map((x) => x.n) });
    window.setTimeout(() => {
      setPicked(null);
      if (index + 1 < pending.length) {
        setIndex(index + 1);
      } else if (isComplete(version, next, set)) {
        finish(next);
      } else {
        // Shouldn't happen: go to the first question still unanswered.
        const gap = pending.findIndex((p) => !(p.n in next));
        setIndex(gap >= 0 ? gap : 0);
      }
    }, 220);
  }, [picked, responses, version, seed, set, index, pending, finish]);

  // ── Screens ─────────────────────────────────────────────────────────────
  if (phase === 'loading') {
    return <p className="text-academy-muted italic text-center py-24">Opening the quiz...</p>;
  }

  if (phase === 'intro') {
    const answered = set.filter((q) => q.n in responses).length;
    const left = set.length - answered;
    const rotated = set.some((q) => !classicSet(version).includes(q));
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
        {rotated && !resuming && (
          <p className="text-academy-text/90 leading-relaxed mb-4">
            Some scenes are new this time, and where you did well last time they are harder.
          </p>
        )}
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
          {version === 'free' ? ' No account needed, and your answers stay in your browser.' : ' Your result is saved to your account.'}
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
    const total = set.length;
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
        harder={shown.harder}
        onFull={() => { trackQuizStep('signup_click', { take: seed, version: 'free' }); window.location.href = `/signup?redirectTo=${encodeURIComponent(MEMBER_PATH)}`; }}
        onRestart={() => { clearLocal(); start(true); }}
        share={<ShareQuiz score={shown.score} className="mt-8" />}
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
      harder={shown.harder}
      previous={previousOf(shown.previous)}
      previousOverall={shown.previous?.overall ?? null}
      retakeOn={shown.savedAt ? retakeDate(shown.savedAt) : null}
      onRetake={() => start(true)}
      savedNote={savedNote}
      share={<ShareQuiz score={shown.score} className="mb-10" />}
    />
  );
}
