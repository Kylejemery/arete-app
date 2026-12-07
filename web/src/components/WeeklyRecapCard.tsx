'use client';

import { useMemo, useState } from 'react';
import GlassCard from '@/components/GlassCard';
import type { ReadingTarget } from '@/lib/readingTarget';
import {
  comparisonLine, computeWeeklyRecap, earliestWeekStart, formatDuration, notesLine,
  recapHeadline, sameWeek, shiftWeeks, targetLine, weekStartOf,
  type RecapFinishedBook, type RecapNote, type RecapSession,
} from '@/lib/weeklyRecap';

// The week's reading, Monday to Sunday, on the web Focus page, with arrows
// back through earlier weeks. The phone twin is components/WeeklyRecapCard.tsx.
// Every figure is computed from sessions, finished books and book notes.

interface Props {
  sessions: RecapSession[];
  notes: RecapNote[];
  finished: RecapFinishedBook[];
  target: ReadingTarget | null;
}

const mono = { fontFamily: 'var(--font-mono, monospace)' } as const;
const serif = { fontFamily: 'var(--font-serif, Georgia, serif)' } as const;
const GOLD = '#c9a84c';

export default function WeeklyRecapCard({ sessions, notes, finished, target }: Props) {
  const [week, setWeek] = useState(() => weekStartOf(new Date()));

  const recap = useMemo(
    () => computeWeeklyRecap({ sessions, notes, finished, target, week }),
    [sessions, notes, finished, target, week],
  );
  const earliest = useMemo(() => earliestWeekStart(sessions, notes), [sessions, notes]);
  const canGoBack = earliest != null && week.getTime() > earliest.getTime();
  const canGoForward = !sameWeek(week, new Date());

  const maxPages = Math.max(1, ...recap.days.map(d => d.pages));
  const compare = comparisonLine(recap);
  const targetText = targetLine(recap);
  const notesText = notesLine(recap);

  const arrow = (dir: -1 | 1, enabled: boolean) => (
    <button
      onClick={() => setWeek(w => shiftWeeks(w, dir))}
      disabled={!enabled}
      className="w-8 h-8 flex items-center justify-center rounded-lg text-[16px] transition-opacity hover:opacity-70 disabled:cursor-default"
      style={{ ...mono, color: enabled ? GOLD : '#333' }}
      aria-label={dir < 0 ? 'Previous week' : 'Next week'}
    >
      {dir < 0 ? '‹' : '›'}
    </button>
  );

  return (
    <GlassCard>
      <div className="p-4 flex flex-col gap-4">
        <div className="flex items-center">
          {arrow(-1, canGoBack)}
          <div className="flex-1 text-center">
            <div className="text-[10px] tracking-[1.8px] uppercase" style={{ ...mono, color: GOLD }}>
              {recap.isCurrent ? 'This Week' : 'Weekly Recap'}
            </div>
            <div className="text-[13px] mt-0.5" style={{ ...serif, color: '#e6eef8' }}>{recap.label}</div>
          </div>
          {arrow(1, canGoForward)}
        </div>

        <div>
          <p className="text-[22px] font-medium leading-tight" style={{ ...serif, color: '#e3c77a' }}>
            {recapHeadline(recap)}
          </p>
          {compare && (
            <p className="text-[11px] mt-1 tracking-[0.5px]" style={{ ...mono, color: '#9aa0a6' }}>{compare}</p>
          )}
        </div>

        {/* Pages per day, Monday first. A full gold bar is a day the target was met. */}
        <div className="flex justify-between h-[84px]" aria-label="Pages read each day">
          {recap.days.map(d => (
            <div key={d.key} className="flex-1 flex flex-col items-center gap-1">
              <div className="flex-1 w-3.5 flex flex-col justify-end">
                {d.pages > 0 && (
                  <div
                    className="w-3.5 rounded-[3px]"
                    style={{
                      height: `${Math.max(8, Math.round((d.pages / maxPages) * 100))}%`,
                      background: d.met === false ? 'rgba(201,168,76,0.33)' : GOLD,
                    }}
                    title={`${d.key}: ${d.pages} pages, ${formatDuration(d.seconds)}`}
                  />
                )}
              </div>
              <span
                className="text-[10px]"
                style={{ ...mono, color: d.isToday ? GOLD : '#555', fontWeight: d.isToday ? 700 : 400 }}
              >
                {d.label}
              </span>
            </div>
          ))}
        </div>

        {targetText && (
          <p
            className="text-[12px] tracking-[0.5px]"
            style={{ ...mono, color: recap.target && recap.target.streak > 0 ? GOLD : '#9aa0a6' }}
          >
            {targetText}
          </p>
        )}

        {recap.books.length > 0 && (
          <div className="flex flex-col gap-2 pt-3" style={{ borderTop: '1px solid rgba(201,168,76,0.13)' }}>
            <div className="text-[10px] tracking-[1.4px] uppercase" style={{ ...mono, color: '#9aa0a6' }}>Books</div>
            {recap.books.map(b => (
              <div key={`${b.title}|${b.author ?? ''}`} className="flex items-baseline justify-between gap-3">
                <span className="text-[14px] truncate" style={{ ...serif, color: '#e6eef8' }}>{b.title}</span>
                <span className="text-[11px] whitespace-nowrap" style={{ ...mono, color: GOLD }}>
                  {b.pages} pg · {formatDuration(b.seconds)}
                </span>
              </div>
            ))}
          </div>
        )}

        {recap.finished.length > 0 && (
          <p className="text-[13px]" style={{ ...serif, color: '#e6eef8' }}>
            <span style={{ color: GOLD }}>✓</span> Finished {recap.finished.map(b => b.title).join(', ')}
          </p>
        )}

        {notesText && (
          <div className="flex flex-col gap-2 pt-3" style={{ borderTop: '1px solid rgba(201,168,76,0.13)' }}>
            <div className="text-[10px] tracking-[1.4px] uppercase" style={{ ...mono, color: '#9aa0a6' }}>{notesText}</div>
            {recap.notes.highlights.map((n, i) => (
              <div key={n.id ?? i}>
                <p
                  className={`text-[14px] line-clamp-3 ${n.kind === 'quote' ? 'italic' : ''}`}
                  style={{ ...serif, color: '#e6eef8' }}
                >
                  {n.kind === 'quote' ? `"${String(n.body).trim()}"` : String(n.body).trim()}
                </p>
                <p className="text-[10px] mt-0.5 truncate" style={{ ...mono, color: '#9aa0a6' }}>
                  {n.book_title}{n.page ? `, p.${n.page}` : ''}
                </p>
              </div>
            ))}
          </div>
        )}

        {!recap.hasActivity && (
          <p className="text-[13px] italic text-center" style={{ ...serif, color: '#9aa0a6' }}>
            {recap.isCurrent ? 'Sessions and notes you save this week will show here.' : 'Nothing was saved that week.'}
          </p>
        )}
      </div>
    </GlassCard>
  );
}
