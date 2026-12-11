'use client';

import Link from 'next/link';
import { DISCIPLINES, DISCIPLINE_LABEL, DISCIPLINE_GLOSS, VIRTUES, VIRTUE_LABEL, type Discipline } from '@/lib/stoic-week/questions';
import type { Score } from '@/lib/stoic-week/scoring';
import {
  PROFILES, TAG_LINES, COLD_NOTE, BAND_TEXT, CABINET_COUNSELOR,
  practicesFor, freePractice, lessonHref, quoteCitation, type Lesson, type Practice,
} from '@/lib/stoic-week/results';
import { openAppCabinet } from '@/lib/inApp';

const WEB_APP = 'https://app.pursuearete.com';

function Kicker({ children }: { children: React.ReactNode }) {
  return <p className="text-academy-gold text-[11px] font-semibold uppercase tracking-[0.2em] mb-2">{children}</p>;
}

function Panel({ children, className = '', rule = false }: { children: React.ReactNode; className?: string; rule?: boolean }) {
  return (
    <div className={`bg-academy-card border border-academy-border rounded-sm p-5 ${rule ? 'border-l-[3px] border-l-academy-gold' : ''} ${className}`}>
      {children}
    </div>
  );
}

// Sessions inside a course open one at a time, so a lesson deep in a course
// is reached by working through the ones before it, not by starting there.
function inOrder(session: number): string {
  if (session <= 1) return '';
  return session === 2 ? ' · after session 1' : ` · after sessions 1 to ${session - 1}`;
}

function LessonLink({ lesson, publicPage }: { lesson: Lesson; publicPage: boolean }) {
  const access = lesson.free ? (publicPage ? 'Free with an Arete account' : 'Free') : 'Premium';
  return (
    <p className="text-xs text-academy-muted mt-3">
      <Link href={lessonHref(lesson)} className="text-academy-gold hover:text-parchment underline underline-offset-2">
        {lesson.code}, Session {lesson.session}: {lesson.title}
      </Link>
      {inOrder(lesson.session)}{' · '}{access}
    </p>
  );
}

function PracticeCard({ practice, publicPage }: { practice: Practice; publicPage: boolean }) {
  return (
    <Panel>
      <p className="font-serif text-lg text-academy-text mb-1">{practice.name}</p>
      <p className="text-sm text-academy-text/90 leading-relaxed">{practice.text}</p>
      {practice.quote && (
        <figure className="mt-3 border-l-2 border-academy-gold/40 pl-3">
          <blockquote className="font-serif text-sm text-academy-text/90 leading-relaxed italic">
            &ldquo;{practice.quote.text}&rdquo;
          </blockquote>
          <figcaption className="text-xs text-academy-muted mt-1">{quoteCitation(practice.quote)}</figcaption>
        </figure>
      )}
      <p className="text-xs text-academy-muted mt-2 italic">Read {practice.reading}.</p>
      {practice.lesson && <LessonLink lesson={practice.lesson} publicPage={publicPage} />}
    </Panel>
  );
}

function ScoreBars({ score, previous }: { score: Score; previous?: Record<Discipline, number> | null }) {
  return (
    <div className="space-y-4">
      {DISCIPLINES.map((d) => (
        <div key={d}>
          <div className="flex items-baseline justify-between gap-4 mb-1">
            <p className="text-sm text-academy-text font-semibold">
              {DISCIPLINE_LABEL[d]}
              <span className="font-normal text-academy-muted"> · {DISCIPLINE_GLOSS[d].toLowerCase()}</span>
            </p>
            <p className="text-sm text-academy-gold font-semibold tabular-nums whitespace-nowrap">
              {score.pct[d]}
              {previous && <span className="text-academy-muted font-normal"> · last time {previous[d]}</span>}
            </p>
          </div>
          <div className="h-1.5 bg-academy-surface">
            <div className="h-full bg-academy-gold" style={{ width: `${score.pct[d]}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function Headline({ score, previousOverall }: { score: Score; previousOverall?: number | null }) {
  return (
    <div className="flex items-end gap-5 mb-6">
      <p className="text-6xl font-bold text-academy-gold leading-none tabular-nums">{score.overall}</p>
      <div className="pb-1">
        <p className="font-serif text-2xl text-academy-text leading-tight">{score.band}</p>
        <p className="text-sm text-academy-muted">{BAND_TEXT[score.band]}</p>
        {previousOverall != null && (
          <p className="text-xs text-academy-muted mt-1">Last time {previousOverall}</p>
        )}
      </div>
    </div>
  );
}

/** Says which disciplines were drawn harder than last time, if any. */
function HarderNote({ harder }: { harder?: Discipline[] }) {
  if (!harder?.length) return null;
  const names = harder.map((d) => DISCIPLINE_LABEL[d]);
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return (
    <p className="text-xs text-academy-muted mb-6">
      Your {list} scenes were harder this time, so a lower number there is expected.
    </p>
  );
}

function ProfileBlock({ score }: { score: Score }) {
  const profile = PROFILES[score.profile];
  return (
    <div className="mb-8">
      <Kicker>{score.weakest ? `Weakest: ${DISCIPLINE_LABEL[score.weakest]}` : 'Even across all three'}</Kicker>
      <h2 className="font-serif text-2xl text-academy-text mb-3 leading-snug">{profile.heading}</h2>
      <p className="text-academy-text/90 leading-relaxed">{profile.body}</p>
    </div>
  );
}

/** The public result: scores, band, weakest discipline and one practice. */
export function FreeResult({ score, harder, onFull, onRestart, share }: {
  score: Score;
  harder?: Discipline[];
  onFull: () => void;
  onRestart: () => void;
  share?: React.ReactNode;
}) {
  const practice = freePractice(score.profile);
  return (
    <div>
      <Kicker>Your week</Kicker>
      <Headline score={score} />
      <div className={harder?.length ? 'mb-3' : 'mb-10'}><ScoreBars score={score} /></div>
      <HarderNote harder={harder} />
      <ProfileBlock score={score} />

      <Kicker>One practice for this week</Kicker>
      <PracticeCard practice={practice} publicPage />

      <Panel className="mt-10" rule>
        <p className="font-serif text-xl text-academy-text mb-2">Your full result</p>
        <p className="text-sm text-academy-text/90 leading-relaxed mb-4">
          Answer nine more scenes inside Arete and see where you go wrong, two more practices with
          their readings, a question for your Cabinet, and a retake in 30 days with this week beside it.
          Your 18 answers carry over.
        </p>
        <button onClick={onFull} className="btn-primary">See your full result</button>
      </Panel>

      {share}

      <div className="flex flex-wrap gap-6 mt-8 text-sm">
        <button onClick={onRestart} className="text-academy-muted hover:text-academy-text">Start over</button>
      </div>
    </div>
  );
}

/** The member's result: everything, with last time beside it. */
export function FullResult({ score, harder, previous, previousOverall, retakeOn, onRetake, savedNote, share }: {
  score: Score;
  harder?: Discipline[];
  previous?: Record<Discipline, number> | null;
  previousOverall?: number | null;
  retakeOn: Date | null;
  onRetake: () => void;
  savedNote?: React.ReactNode;
  share?: React.ReactNode;
}) {
  const profile = PROFILES[score.profile];
  const practices = practicesFor(score.profile, score.topTag);
  const tag = score.topTag ? TAG_LINES[score.topTag] : null;

  const virtueLine = score.weakVirtue
    ? `Your weak spots cluster around ${VIRTUE_LABEL[score.weakVirtue]}.`
    : 'Your answers sit evenly across the four virtues.';
  const virtueNumbers = VIRTUES
    .filter((v) => score.virtuePct[v] !== null)
    .map((v) => `${VIRTUE_LABEL[v]} ${score.virtuePct[v]}`)
    .join(' · ');

  const askCabinet = () => {
    if (openAppCabinet(CABINET_COUNSELOR.slug, profile.cabinetQuestion)) return;
    const url = `${WEB_APP}/cabinet?q=${encodeURIComponent(profile.cabinetQuestion)}&counselor=${CABINET_COUNSELOR.slug}`;
    window.open(url, '_blank', 'noopener');
  };

  const now = new Date();
  const due = !retakeOn || retakeOn <= now;

  return (
    <div>
      <Kicker>Your week</Kicker>
      <Headline score={score} previousOverall={previousOverall} />
      <div className="mb-3"><ScoreBars score={score} previous={previous} /></div>
      <HarderNote harder={harder} />
      <p className="text-xs text-academy-muted mb-10">{virtueLine} {virtueNumbers}</p>
      {savedNote}

      <ProfileBlock score={score} />

      {tag && (
        <Panel className="mb-8" rule>
          <Kicker>Where you go wrong</Kicker>
          <p className="text-academy-text leading-relaxed">{tag.line}</p>
          <p className="text-xs text-academy-muted mt-2 italic">Read {tag.reading}.</p>
        </Panel>
      )}

      {score.coldFlag && (
        <Panel className="mb-8">
          <Kicker>A note on feeling</Kicker>
          <p className="text-sm text-academy-text/90 leading-relaxed">{COLD_NOTE.text}</p>
          <LessonLink lesson={COLD_NOTE.lesson} publicPage={false} />
        </Panel>
      )}

      <Kicker>Practices for the week</Kicker>
      <div className="space-y-4 mb-6">
        {practices.map((p) => <PracticeCard key={p.name} practice={p} publicPage={false} />)}
      </div>
      {profile.overview && (
        <p className="text-sm text-academy-muted mb-10">
          The overview of this discipline:{' '}
          <Link href={lessonHref(profile.overview)} className="text-academy-gold hover:text-parchment underline underline-offset-2">
            {profile.overview.code}, Session {profile.overview.session}: {profile.overview.title}
          </Link>
          {inOrder(profile.overview.session)}{' · '}{profile.overview.free ? 'Free' : 'Premium'}
        </p>
      )}

      <Panel className="mb-10" rule>
        <Kicker>For your Cabinet</Kicker>
        <p className="font-serif text-xl text-academy-text italic mb-4">&ldquo;{profile.cabinetQuestion}&rdquo;</p>
        <button onClick={askCabinet} className="btn-ghost">Answer with {CABINET_COUNSELOR.name}</button>
      </Panel>

      {share}

      <div className="border-t border-academy-border pt-6">
        {retakeOn && !due ? (
          <p className="text-sm text-academy-text">
            Retake on {retakeOn.toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}, and this week&apos;s scores will sit beside the new ones.
          </p>
        ) : (
          <p className="text-sm text-academy-text">It has been 30 days. See how your week has changed.</p>
        )}
        <button
          onClick={onRetake}
          className={due ? 'btn-primary mt-4' : 'text-academy-muted hover:text-academy-text text-sm mt-3'}
        >
          {due ? 'Take it again' : 'Take it again now'}
        </button>
      </div>
    </div>
  );
}
