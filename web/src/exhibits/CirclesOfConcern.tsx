'use client';

// The Circles of Concern, drawn in the web app.
//
// A native exhibit (see web/src/exhibits/registry.ts): it keeps the visitor's
// circles in their own account, which a sandboxed embed cannot reach. The
// phone app draws the same piece at exhibits/CirclesOfConcern.tsx; the
// content, the rules for changing the circles and the storage live in the
// mirrored web/src/lib/circles.ts, so the two drawings differ only in how
// they draw.
//
// Three things the visitor does, in order: places the people in their life in
// Hierocles' rings, draws one of them a ring inward for the week, and keeps it,
// which happens by itself once they are signed in.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ag, Kicker } from '@/components/agora';
import {
  CENTRE,
  DRAW_INWARD,
  DRAW_INWARD_PRACTICE,
  EMPTY_CIRCLES,
  EPICTETUS_CITATION,
  EPICTETUS_PASSAGE,
  HIEROCLES_CITATION,
  MARCUS_CITATION,
  MARCUS_PASSAGE,
  MAX_INTENTION_CHARS,
  MAX_NAME_CHARS,
  RINGS,
  addPerson,
  drawInward,
  drawable,
  earlier,
  letGo,
  loadCircles,
  peopleIn,
  removePerson,
  ringOf,
  saveCircles,
  thisWeek,
  type Circles,
  type RingIndex,
} from '@/lib/circles';

type SaveState = 'loading' | 'anonymous' | 'saved' | 'saving' | 'failed' | 'unreadable';

// The diagram, in its own units: the centre takes this share of the width,
// the six rings share the rest equally.
const SIZE = 400;
const CENTRE_SHARE = 0.2;
const MAX_DOTS = 24;

function radiusOf(ring: number): number {
  return (SIZE * (CENTRE_SHARE + (ring * (1 - CENTRE_SHARE)) / RINGS.length)) / 2;
}

const inputStyle: CSSProperties = {
  flex: 1, minWidth: 0, fontFamily: ag.ui, fontSize: 14, color: ag.text,
  background: ag.card, border: `1px solid ${ag.gold27}`, borderRadius: 2, padding: '10px 12px',
  outline: 'none',
};

const chipStyle: CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: ag.ui, fontSize: 13, color: ag.body,
  background: ag.card, border: `1px solid ${ag.gold27}`, borderRadius: 2, padding: '6px 10px',
};

export default function CirclesOfConcern() {
  const [circles, setCircles] = useState<Circles>(EMPTY_CIRCLES);
  const [userId, setUserId] = useState<string | null>(null);
  const [save, setSave] = useState<SaveState>('loading');
  const [selected, setSelected] = useState<RingIndex>(1);
  const [draft, setDraft] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [intention, setIntention] = useState('');
  const dirty = useRef(false);

  // Load once. A failed read leaves saving off, so empty circles on screen
  // can never be written over circles that are really there.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const loaded = await loadCircles();
        if (cancelled) return;
        if (!loaded) { setSave('anonymous'); return; }
        setUserId(loaded.userId);
        setCircles(loaded.circles);
        setSave('saved');
      } catch {
        if (!cancelled) setSave('unreadable');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const persist = useCallback(async (value: Circles) => {
    if (!userId) return;
    setSave('saving');
    try {
      await saveCircles(userId, value);
      setSave('saved');
    } catch {
      setSave('failed');
    }
  }, [userId]);

  // Save a moment after the last change.
  useEffect(() => {
    if (!dirty.current || !userId) return;
    const t = setTimeout(() => { dirty.current = false; persist(circles); }, 700);
    return () => clearTimeout(t);
  }, [circles, userId, persist]);

  const change = useCallback((next: Circles) => {
    if (next === circles) return;
    dirty.current = true;
    setCircles(next);
  }, [circles]);

  const add = () => {
    const next = addPerson(circles, draft, selected);
    if (next !== circles) { change(next); setDraft(''); }
  };

  const week = useMemo(() => thisWeek(circles), [circles]);
  const past = useMemo(() => earlier(circles).slice(0, 5), [circles]);
  const candidates = useMemo(() => drawable(circles), [circles]);
  const drawnIds = useMemo(() => new Set(week.map(d => d.personId)), [week]);
  const pickedPerson = candidates.find(p => p.id === picked) ?? null;

  const draw = () => {
    if (!pickedPerson) return;
    change(drawInward(circles, pickedPerson.id, intention));
    setPicked(null);
    setIntention('');
  };

  const ring = ringOf(selected)!;
  const c = SIZE / 2;

  return (
    <div style={{ fontFamily: ag.ui }}>
      <p style={{ fontSize: 15, lineHeight: 1.6, color: ag.body, margin: '0 0 22px' }}>
        Place the people in your life where they stand now. Hierocles has no ring for friends: put each one
        where they actually are.
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 32, alignItems: 'flex-start' }}>
        {/* The diagram. Each ring is a button. */}
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="group"
          aria-label="Hierocles' circles"
          style={{ width: '100%', maxWidth: 380, flex: '1 1 300px', display: 'block' }}
        >
          {[...RINGS].reverse().map(r => {
            const on = r.index === selected;
            return (
              <circle
                key={r.index}
                cx={c}
                cy={c}
                r={radiusOf(r.index)}
                role="button"
                aria-label={r.name}
                tabIndex={0}
                onClick={() => setSelected(r.index)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setSelected(r.index); }}
                style={{ cursor: 'pointer', outline: 'none' }}
                fill={on ? 'rgba(201,168,76,0.07)' : ag.card}
                stroke={on ? ag.gold : ag.gold27}
                strokeWidth={1}
              />
            );
          })}
          <circle cx={c} cy={c} r={radiusOf(0)} fill={ag.gold13} stroke={ag.gold} strokeWidth={1} />
          <text
            x={c}
            y={c}
            textAnchor="middle"
            dominantBaseline="central"
            style={{ fontFamily: ag.ui, fontSize: 12, fontWeight: 600, letterSpacing: 2, fill: ag.gold, pointerEvents: 'none' }}
          >
            {CENTRE.name.toUpperCase()}
          </text>
          {RINGS.map(r => {
            const here = peopleIn(circles, r.index).slice(0, MAX_DOTS);
            const mid = (radiusOf(r.index) + radiusOf(r.index - 1)) / 2;
            return here.map((p, i) => {
              const a = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(here.length, 1) + r.index * 0.4;
              const drawn = drawnIds.has(p.id);
              return (
                <circle
                  key={p.id}
                  cx={c + mid * Math.cos(a)}
                  cy={c + mid * Math.sin(a)}
                  r={drawn ? 5 : 3.5}
                  fill={drawn ? ag.gold : ag.gold53}
                  style={{ pointerEvents: 'none', transition: 'cx 200ms ease-out, cy 200ms ease-out' }}
                >
                  <title>{p.name}</title>
                </circle>
              );
            });
          })}
        </svg>

        {/* The rings, one row each. The selected one opens. */}
        <div style={{ flex: '1 1 320px', borderTop: `1px solid ${ag.gold13}` }}>
          {RINGS.map(r => {
            const on = r.index === selected;
            const here = peopleIn(circles, r.index);
            return (
              <div key={r.index} style={{ borderBottom: `1px solid ${ag.gold13}`, background: on ? 'rgba(201,168,76,0.05)' : 'transparent' }}>
                <button
                  type="button"
                  onClick={() => setSelected(r.index)}
                  style={{
                    display: 'flex', alignItems: 'center', width: '100%', padding: '12px 6px', gap: 12,
                    background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left',
                  }}
                >
                  <span style={{ width: 16, fontSize: 12, fontWeight: 600, color: ag.faint }}>{r.index}</span>
                  <span style={{ flex: 1, fontFamily: ag.serif, fontSize: 18, color: on ? ag.gold : ag.text }}>{r.name}</span>
                  <span style={{ fontSize: 13, color: ag.muted }}>{here.length || ''}</span>
                </button>
                {on && (
                  <div style={{ padding: '0 6px 16px 34px' }}>
                    <p style={{ fontSize: 14, lineHeight: 1.55, color: ag.body, margin: 0 }}>{ring.gloss}</p>
                    <p style={{ fontSize: 13, lineHeight: 1.55, color: ag.muted, fontStyle: 'italic', margin: '6px 0 0' }}>
                      {ring.hierocles}
                    </p>
                    {here.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                        {here.map(p => (
                          <span key={p.id} style={{ ...chipStyle, borderColor: drawnIds.has(p.id) ? ag.gold : ag.gold27 }}>
                            {p.name}
                            <button
                              type="button"
                              onClick={() => change(removePerson(circles, p.id))}
                              aria-label={`Remove ${p.name}`}
                              style={{ background: 'none', border: 'none', color: ag.muted, cursor: 'pointer', padding: 0, fontSize: 14, lineHeight: 1 }}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <form
                      onSubmit={e => { e.preventDefault(); add(); }}
                      style={{ display: 'flex', gap: 8, marginTop: 12 }}
                    >
                      <input
                        value={draft}
                        onChange={e => setDraft(e.target.value)}
                        placeholder="Add a name"
                        maxLength={MAX_NAME_CHARS}
                        aria-label={`Add a name to ${r.name}`}
                        style={inputStyle}
                      />
                      <SmallButton disabled={!draft.trim()}>Add</SmallButton>
                    </form>
                  </div>
                )}
              </div>
            );
          })}
          <div style={{ fontSize: 12, fontWeight: 600, color: ag.gold, marginTop: 10 }}>{HIEROCLES_CITATION}</div>
        </div>
      </div>

      {/* Drawing inward. */}
      <section style={{ marginTop: 40 }}>
        <Kicker>Draw one inward</Kicker>
        <p style={{ fontSize: 15, lineHeight: 1.6, color: ag.body, margin: '12px 0 0' }}>{DRAW_INWARD}</p>
        <p style={{ fontSize: 15, lineHeight: 1.6, color: ag.body, margin: '8px 0 0' }}>{DRAW_INWARD_PRACTICE}</p>

        {candidates.length === 0 ? (
          <p style={{ fontSize: 14, color: ag.muted, fontStyle: 'italic', textAlign: 'center', margin: '22px 0 0' }}>
            Place someone beyond your household, then draw them one ring in.
          </p>
        ) : (
          <>
            <div style={{ fontFamily: ag.serif, fontSize: 19, color: ag.text, margin: '22px 0 0' }}>
              Who will you draw in this week?
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              {candidates.map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPicked(picked === p.id ? null : p.id)}
                  style={{
                    ...chipStyle, cursor: 'pointer',
                    borderColor: picked === p.id ? ag.gold : ag.gold27,
                    background: picked === p.id ? ag.gold13 : ag.card,
                  }}
                >
                  {p.name}
                  <span style={{ fontSize: 11, color: ag.muted }}>{ringOf(p.ring)?.name}</span>
                </button>
              ))}
            </div>
            {pickedPerson && (
              <div style={{ marginTop: 16, padding: 16, background: ag.card, borderLeft: `3px solid ${ag.gold}` }}>
                <div style={{ fontFamily: ag.serif, fontSize: 18, color: ag.text, marginBottom: 12 }}>
                  Treat {pickedPerson.name} as one of your {ringOf(pickedPerson.ring - 1)?.name.toLowerCase()}.
                </div>
                <textarea
                  value={intention}
                  onChange={e => setIntention(e.target.value)}
                  placeholder="One thing you will do, if you like"
                  maxLength={MAX_INTENTION_CHARS}
                  rows={2}
                  style={{ ...inputStyle, width: '100%', boxSizing: 'border-box', resize: 'vertical' }}
                />
                <button
                  type="button"
                  onClick={draw}
                  style={{
                    marginTop: 12, padding: '12px 28px', fontSize: 12, fontWeight: 600, letterSpacing: '0.15em',
                    textTransform: 'uppercase', fontFamily: ag.ui, borderRadius: 0, cursor: 'pointer',
                    background: ag.gold, color: ag.bg, border: `1px solid ${ag.gold}`,
                  }}
                >
                  Draw inward
                </button>
              </div>
            )}
          </>
        )}

        {week.length > 0 && (
          <div style={{ marginTop: 26 }}>
            <Kicker dim>This week</Kicker>
            {week.map(d => (
              <div key={d.id} style={{ padding: '12px 0', borderBottom: `1px solid ${ag.gold13}` }}>
                <div style={{ fontFamily: ag.serif, fontSize: 18, color: ag.text }}>{d.name}</div>
                <div style={{ fontSize: 12, color: ag.muted, marginTop: 2 }}>
                  From {ringOf(d.from)?.name.toLowerCase()} to {ringOf(d.to)?.name.toLowerCase()}
                </div>
                {d.intention ? (
                  <div style={{ fontSize: 14, lineHeight: 1.55, color: ag.body, fontStyle: 'italic', marginTop: 6 }}>{d.intention}</div>
                ) : null}
                <button
                  type="button"
                  onClick={() => change(letGo(circles, d.id))}
                  style={{ marginTop: 8, padding: 0, background: 'none', border: 'none', color: ag.muted, fontSize: 12, cursor: 'pointer' }}
                >
                  Let go
                </button>
              </div>
            ))}
          </div>
        )}

        {past.length > 0 && (
          <div style={{ marginTop: 20 }}>
            <Kicker dim>Earlier</Kicker>
            {past.map(d => (
              <div key={d.id} style={{ fontSize: 13, lineHeight: 1.7, color: ag.muted, marginTop: 4 }}>
                {d.name} · {ringOf(d.from)?.name.toLowerCase()} to {ringOf(d.to)?.name.toLowerCase()} ·{' '}
                {new Date(d.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Two Stoics on the same picture, verbatim. */}
      <section style={{ marginTop: 40, display: 'grid', gap: 22 }}>
        <Quote text={EPICTETUS_PASSAGE} cite={EPICTETUS_CITATION} />
        <Quote text={MARCUS_PASSAGE} cite={MARCUS_CITATION} />
      </section>

      <SaveNote state={save} onRetry={() => persist(circles)} />
    </div>
  );
}

function SmallButton({ children, disabled }: { children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="submit"
      disabled={disabled}
      style={{
        padding: '0 18px', fontSize: 12, fontWeight: 600, letterSpacing: '0.15em', textTransform: 'uppercase',
        fontFamily: ag.ui, borderRadius: 0, cursor: disabled ? 'default' : 'pointer',
        background: 'transparent', color: ag.gold, border: `1px solid ${ag.gold}`, opacity: disabled ? 0.5 : 1,
      }}
    >
      {children}
    </button>
  );
}

function Quote({ text, cite }: { text: string; cite: string }) {
  return (
    <blockquote style={{ borderLeft: `3px solid ${ag.gold}`, paddingLeft: 18, margin: 0 }}>
      <p style={{ fontFamily: ag.serif, fontStyle: 'italic', fontSize: 17, lineHeight: 1.62, color: ag.quote, margin: 0 }}>{text}</p>
      <div style={{ fontSize: 12, fontWeight: 600, color: ag.gold, marginTop: 8 }}>{cite}</div>
    </blockquote>
  );
}

function SaveNote({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  const text: Record<SaveState, string> = {
    loading: 'Opening your circles...',
    anonymous: 'Sign in to keep your circles. Until then they stay on this page.',
    saved: 'Kept in your account. Only you and your Cabinet can see them.',
    saving: 'Keeping...',
    failed: 'Your circles could not be kept just now. They are still here.',
    unreadable: 'Your saved circles could not be opened, so nothing here will be kept. Come back to them later.',
  };
  const bad = state === 'failed' || state === 'unreadable';
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 32, fontSize: 12, color: bad ? '#ff4444' : ag.muted }}>
      <span>{text[state]}</span>
      {state === 'failed' && (
        <button
          type="button"
          onClick={onRetry}
          style={{ background: 'none', border: 'none', padding: 0, color: ag.gold, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
        >
          Try again
        </button>
      )}
    </div>
  );
}
