import Link from 'next/link';
import { createClient } from '@/lib/supabase-server';
import { RELEASED_PLAYGROUND } from '@/lib/playground-share';
import AskCabinet from '@/components/playground/AskCabinet';
import WorkshopCards from './WorkshopCards';

/**
 * The Playground's front door, public since the Stoic playground sketch.
 *
 * The list is the exhibits catalog, the same rows the app's Garden reads:
 * every gallery row, grouped by branch, each with the Academy session that
 * teaches it and a question to take to the Cabinet (exhibit_next_steps). The
 * quiz sits above them as the way in. Nothing here is hardcoded per piece:
 * putting a row in the gallery puts it on this page, in the app and on the
 * web app's Garden at once.
 *
 * A gallery row is listed only if its page is reachable: an academy embed
 * must be in RELEASED_PLAYGROUND, so the list can never link to a 404.
 *
 * The owner also sees the bench below the list (WorkshopCards).
 */

export const dynamic = 'force-dynamic';

const ACADEMY_ORIGIN = 'https://academy.pursuearete.com';

type Branch = 'logic' | 'physics' | 'ethics';

const BRANCHES: { key: Branch; label: string; line: string }[] = [
  { key: 'logic', label: 'Logic', line: 'How to judge what appears to you, and when to give or hold back your assent.' },
  { key: 'physics', label: 'Physics', line: 'What the world is, and your small, real place in it.' },
  { key: 'ethics', label: 'Ethics', line: 'How to live, given the other two.' },
];

interface ExhibitRow {
  slug: string;
  title: string;
  summary: string | null;
  branch: Branch;
  thinkers: string[] | null;
  kind: 'native' | 'web_embed' | 'external';
  embed_url: string | null;
  sort_order: number | null;
}

interface NextStepRow {
  exhibit_slug: string;
  course_id: string | null;
  session_id: number | null;
  session_title: string | null;
  cabinet_question: string;
  cabinet_counselor: string;
}

interface Card extends ExhibitRow {
  href: string;
  external: boolean;
  next: NextStepRow | null;
}

/** Where a row opens on the web, or null when it has no reachable page. */
function hrefFor(row: ExhibitRow): { href: string; external: boolean } | null {
  if (!row.embed_url) return null; // native: lives in the app only
  const prefix = `${ACADEMY_ORIGIN}/playground/`;
  if (row.embed_url.startsWith(prefix)) {
    const piece = row.embed_url.slice(prefix.length).replace(/\/$/, '');
    if (!RELEASED_PLAYGROUND.includes(piece)) return null;
    return { href: `/playground/${piece}`, external: false };
  }
  if (row.kind === 'external' && row.embed_url.startsWith('https://')) {
    return { href: row.embed_url, external: true };
  }
  return null;
}

function courseCode(courseId: string): string {
  return courseId.replace(/^([a-z]+)-(\d+)$/i, (_, a: string, n: string) => `${a.toUpperCase()} ${n}`);
}

async function loadCards(): Promise<{ cards: Card[]; isOwner: boolean }> {
  const supabase = await createClient();

  const [exhibitsRes, stepsRes, userRes] = await Promise.all([
    supabase
      .from('exhibits')
      .select('slug, title, summary, branch, thinkers, kind, embed_url, sort_order')
      .eq('status', 'gallery')
      .order('sort_order', { ascending: true }),
    // Before the migration that adds it, this table is missing: treat that
    // as no next steps rather than failing the page.
    supabase
      .from('exhibit_next_steps')
      .select('exhibit_slug, course_id, session_id, session_title, cabinet_question, cabinet_counselor'),
    supabase.auth.getUser(),
  ]);

  const steps = new Map<string, NextStepRow>();
  for (const s of (stepsRes.error ? [] : stepsRes.data ?? []) as NextStepRow[]) {
    steps.set(s.exhibit_slug, s);
  }

  const cards: Card[] = [];
  for (const row of (exhibitsRes.error ? [] : exhibitsRes.data ?? []) as ExhibitRow[]) {
    const target = hrefFor(row);
    if (!target) continue;
    cards.push({ ...row, ...target, next: steps.get(row.slug) ?? null });
  }

  const adminEmail = process.env.ADMIN_EMAIL;
  const email = userRes.data?.user?.email;
  return { cards, isOwner: !!adminEmail && !!email && email === adminEmail };
}

function ExhibitCard({ card }: { card: Card }) {
  const { next } = card;
  const thinkers = (card.thinkers ?? []).join(', ');
  const hasSession = !!(next && next.course_id && next.session_id);

  return (
    <article className="pg-card pg-ex">
      {thinkers ? <p className="pg-card-kicker">{thinkers}</p> : null}
      <h2>
        {card.external ? (
          <a href={card.href} target="_blank" rel="noopener noreferrer">{card.title}</a>
        ) : (
          <a href={card.href}>{card.title}</a>
        )}
      </h2>
      {card.summary ? <p>{card.summary}</p> : null}

      {next ? (
        <div className="pg-ex-next">
          {hasSession ? (
            <a
              className="pg-ex-learn"
              href={`/dashboard/courses/${next.course_id}?session=${next.session_id}`}
            >
              <span className="pg-ex-label">Learn it</span>
              <span className="pg-ex-session">
                {courseCode(next.course_id!)}, session {next.session_id}: {next.session_title}
              </span>
            </a>
          ) : null}
          <div className="pg-ex-cabinet">
            <span className="pg-ex-label">For your Cabinet</span>
            <p className="pg-ex-question">{next.cabinet_question}</p>
            <AskCabinet question={next.cabinet_question} counselor={next.cabinet_counselor} />
          </div>
        </div>
      ) : null}

      <a className="pg-card-go" href={card.href} {...(card.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        Open it →
      </a>
    </article>
  );
}

export default async function PlaygroundHub() {
  const { cards, isOwner } = await loadCards();

  return (
    <main className="pg">
      <header className="pg-hero">
        <p className="pg-eyebrow">Arete Academy</p>
        <h1>The Playground</h1>
        <p className="pg-lede">
          Pieces you can play with, each built on a passage from the sources.
          Learn the lesson behind one, then take its question to your Cabinet.
        </p>
      </header>

      <div className="pg-grid">
        <Link className="pg-card pg-wayin" href="/stoic-week">
          <p className="pg-card-kicker">Start here</p>
          <h2>How Stoic is your week?</h2>
          <p>
            Eighteen everyday scenes. Find your strongest and weakest
            discipline, then come back here to play with the ideas behind them.
          </p>
          <span className="pg-card-go">Take the quiz →</span>
        </Link>
      </div>

      {BRANCHES.map((b) => {
        const inBranch = cards.filter((c) => c.branch === b.key);
        if (inBranch.length === 0) return null;
        return (
          <section key={b.key} className="pg-branch" aria-labelledby={`pg-branch-${b.key}`}>
            <header className="pg-branch-head">
              <h2 id={`pg-branch-${b.key}`}>{b.label}</h2>
              <p>{b.line}</p>
            </header>
            <div className="pg-grid">
              {inBranch.map((c) => (
                <ExhibitCard key={c.slug} card={c} />
              ))}
            </div>
          </section>
        );
      })}

      {isOwner ? (
        <section className="pg-branch" aria-labelledby="pg-branch-bench">
          <header className="pg-branch-head">
            <h2 id="pg-branch-bench">The bench</h2>
            <p>Only you see this: pieces not in the public list yet.</p>
          </header>
          <WorkshopCards />
        </section>
      ) : null}
    </main>
  );
}
