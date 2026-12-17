'use client';

import { useEffect, useState } from 'react';
import type { WorkedCase } from '@/data/worked-cases';

// A worked case with fading help (data/worked-cases.ts): one case worked in
// full, one half done for the student to finish, then one of their own.
//
// What the student writes is kept in this browser only (localStorage), so it
// survives a reload but is not sent or saved anywhere else. The model
// completion of the half done case opens once every step left to the student
// has something written in it, so it is read after trying, not instead.

const label: React.CSSProperties = {
  fontFamily: 'DM Mono, monospace', fontSize: 11, color: '#C9A84C', textTransform: 'uppercase', letterSpacing: '0.1em',
};

function StepList({ steps, texts, start = 0 }: { steps: string[]; texts: string[]; start?: number }) {
  return (
    <ol className="mt-3 space-y-3">
      {texts.map((t, i) => (
        <li key={i} className="flex gap-3">
          <span className="text-academy-gold text-xs font-mono font-semibold mt-1 flex-shrink-0">{start + i + 1}</span>
          <div className="flex-1">
            <p className="text-academy-muted text-xs uppercase tracking-wider">{steps[start + i]}</p>
            <p className="text-academy-text text-sm leading-relaxed mt-1">{t}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function StepInputs({ steps, start, values, onChange }: {
  steps: string[];
  start: number;
  values: string[];
  onChange: (i: number, v: string) => void;
}) {
  return (
    <ol className="mt-3 space-y-3">
      {steps.slice(start).map((step, i) => (
        <li key={i} className="flex gap-3">
          <span className="text-academy-gold text-xs font-mono font-semibold mt-1 flex-shrink-0">{start + i + 1}</span>
          <label className="flex-1 block">
            <span className="text-academy-muted text-xs uppercase tracking-wider">{step}</span>
            <textarea
              value={values[i] ?? ''}
              onChange={e => onChange(i, e.target.value)}
              rows={2}
              className="mt-1 w-full bg-academy-card border border-academy-border rounded-lg p-2 text-sm text-academy-text leading-relaxed focus:outline-none focus:border-academy-gold/60"
            />
          </label>
        </li>
      ))}
    </ol>
  );
}

export default function WorkedCaseBlock({ wc, courseId, sessionId }: { wc: WorkedCase; courseId: string; sessionId: number }) {
  const key = `worked-case-${courseId}-${sessionId}`;
  const fadedFrom = wc.faded.given.length;
  const [faded, setFaded] = useState<string[]>([]);
  const [own, setOwn] = useState<string[]>([]);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as { faded?: string[]; own?: string[] } | null;
      setFaded(Array.isArray(saved?.faded) ? saved!.faded : []);
      setOwn(Array.isArray(saved?.own) ? saved!.own : []);
    } catch {
      setFaded([]);
      setOwn([]);
    }
    setShown(false);
  }, [key]);

  const save = (next: { faded: string[]; own: string[] }) => {
    try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
  };
  const setFadedAt = (i: number, v: string) => {
    const next = [...faded];
    next[i] = v;
    setFaded(next);
    save({ faded: next, own });
  };
  const setOwnAt = (i: number, v: string) => {
    const next = [...own];
    next[i] = v;
    setOwn(next);
    save({ faded, own: next });
  };
  const tried = wc.faded.answer.every((_, i) => (faded[i] ?? '').trim().length > 0);

  return (
    <div className="mt-8 border-t border-academy-border pt-6">
      <p className="mb-1" style={label}>Worked case</p>
      <p className="text-academy-muted text-sm italic leading-relaxed">{wc.method}</p>

      <div className="bg-academy-card border border-academy-border rounded-xl p-5 mt-4">
        <p className="text-academy-gold text-xs font-mono font-semibold uppercase tracking-widest">1. Worked through</p>
        <p className="text-academy-text text-sm leading-relaxed mt-2">{wc.worked.situation}</p>
        <StepList steps={wc.steps} texts={wc.worked.steps} />
      </div>

      <div className="bg-academy-card border border-academy-border rounded-xl p-5 mt-3">
        <p className="text-academy-gold text-xs font-mono font-semibold uppercase tracking-widest">2. Half done: you finish it</p>
        <p className="text-academy-text text-sm leading-relaxed mt-2">{wc.faded.situation}</p>
        <StepList steps={wc.steps} texts={wc.faded.given} />
        <StepInputs steps={wc.steps} start={fadedFrom} values={faded} onChange={setFadedAt} />
        <div className="mt-3 pl-6">
          <button
            onClick={() => setShown(s => !s)}
            disabled={!tried}
            className="text-academy-gold text-xs font-semibold uppercase tracking-widest hover:opacity-80 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {shown ? '▲ Hide one way to finish it' : '▼ Compare with one way to finish it'}
          </button>
          {!tried && <p className="text-academy-muted text-xs mt-1">Write each step first; then you can compare.</p>}
          {shown && tried && (
            <div className="mt-2 border-l-2 border-academy-gold/40 pl-3">
              <StepList steps={wc.steps} texts={wc.faded.answer} start={fadedFrom} />
            </div>
          )}
        </div>
      </div>

      <div className="bg-academy-card border border-academy-border rounded-xl p-5 mt-3">
        <p className="text-academy-gold text-xs font-mono font-semibold uppercase tracking-widest">3. Your own case</p>
        <p className="text-academy-text text-sm leading-relaxed mt-2">{wc.own}</p>
        <StepInputs steps={wc.steps} start={0} values={own} onChange={setOwnAt} />
        <p className="text-academy-muted text-xs mt-3">
          No model answer here. If you are unsure of a step, bring the case to the Proctor. What you write stays in this browser.
        </p>
      </div>
    </div>
  );
}
