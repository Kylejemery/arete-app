'use client';

import type { ObjectivesView, Standing } from '@/lib/objective-view';

// The session's objectives with the student's mark on each, on the lesson and
// quiz tabs of a Proctor course. The marks are the ones the Evaluator saves
// (objective_status); the Proctor pane shows the same marks beside the
// dialogue. Nothing here decides a pass: the quiz does, and the card says so.
//
// `marks` is 'loading' until the saved marks are read and 'failed' when they
// could not be read. In both the objectives are listed without marks, so a
// student is never told "nothing assessed" before that is known.

const MARK: Record<Standing, { glyph: string; tone: string }> = {
  demonstrated: { glyph: '●', tone: 'text-green-400' },
  partial: { glyph: '◐', tone: 'text-academy-gold' },
  not_demonstrated: { glyph: '○', tone: 'text-academy-muted' },
};

export default function SessionObjectives({
  view,
  capstone,
  marks,
  compact = false,
  helped,
  onOpenDialogue,
}: {
  view: ObjectivesView;
  capstone: boolean;
  marks: 'loading' | 'ready' | 'failed';
  /** The quiz tab: the count and the two sentences, without the list. */
  compact?: boolean;
  /** The stuck student ladder's line for an objective the Proctor helped with. */
  helped?: Record<string, string | null | undefined>;
  /** On a phone the Proctor is behind a tab; this opens it. */
  onOpenDialogue?: () => void;
}) {
  const ready = marks === 'ready';
  const allShown = ready && view.total > 0 && view.shown === view.total;
  return (
    <section
      aria-label={capstone ? 'Capstone objectives' : 'Session objectives'}
      className={`bg-academy-card border border-academy-border rounded-xl px-6 ${compact ? 'py-4 mb-6' : 'py-5 mb-8'}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="font-mono text-academy-gold text-xs uppercase tracking-widest">
          {capstone ? 'Capstone objectives' : 'Session objectives'}
        </p>
        {ready && (
          <p className={`text-xs font-semibold ${allShown ? 'text-green-400' : 'text-academy-muted'}`}>
            {view.count}
          </p>
        )}
      </div>

      {!compact && (
        <ul className="mt-4 space-y-3">
          {view.rows.map(r => (
            <li key={r.id} className="flex items-start gap-3 text-sm leading-relaxed">
              <span aria-hidden className={`mt-0.5 flex-shrink-0 ${ready ? MARK[r.standing].tone : 'text-academy-muted/50'}`}>
                {ready ? MARK[r.standing].glyph : '○'}
              </span>
              <span className="flex-1 text-academy-text">
                {r.description}
                {ready && (
                  <span className={`block mt-0.5 text-xs font-semibold ${MARK[r.standing].tone}`}>
                    {r.label}
                  </span>
                )}
                {ready && helped?.[r.id] && (
                  <span className="block mt-0.5 text-academy-gold/80 text-xs italic">{helped[r.id]}</span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className={`${compact ? 'mt-2' : 'mt-4 border-t border-academy-border pt-4'} space-y-1.5 text-academy-muted text-sm leading-relaxed`}>
        {ready && <p>{view.progress}</p>}
        {marks === 'failed' && <p>Your marks could not be read just now. Reload the page to try again.</p>}
        <p>{view.quizLine}</p>
      </div>

      {onOpenDialogue && !allShown && (
        <button
          onClick={onOpenDialogue}
          className="lg:hidden mt-3 text-academy-gold text-xs font-semibold uppercase tracking-widest hover:underline"
        >
          Go to the dialogue &rarr;
        </button>
      )}
    </section>
  );
}
