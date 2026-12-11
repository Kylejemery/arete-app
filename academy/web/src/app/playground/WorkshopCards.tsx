import Link from 'next/link';
import { perspectives } from '@/content/perspectives';
import { situations } from '@/content/playground/situations';

/**
 * The owner's bench: pieces that are not in the public list, either because
 * they are unreleased (not in RELEASED_PLAYGROUND) or because their exhibits
 * row is still a workshop row. Rendered only for ADMIN_EMAIL; see page.tsx.
 * A piece moves out of here when its row goes to gallery.
 */
export default function WorkshopCards() {
  const featured = perspectives[0];

  return (
    <div className="pg-grid">
      {featured ? (
        <Link className="pg-card" href={`/playground/perspectives/${featured.slug}`}>
          <p className="pg-card-kicker">Perspectives</p>
          <h2>{featured.title}</h2>
          <p>{featured.standfirst}</p>
          <span className="pg-card-go">Read &amp; discuss →</span>
        </Link>
      ) : null}

      <Link className="pg-card" href="/playground/situations">
        <p className="pg-card-kicker">The Situations Game</p>
        <h2>What would the school say?</h2>
        <p>
          {situations.length} everyday situations, each with the response the
          tradition would give. Then argue it out with the corpus.
        </p>
        <span className="pg-card-go">Play →</span>
      </Link>

      {/* Released at its URL, but its exhibits row is a workshop row (no
          source citation yet), so it is not in the public list. */}
      <Link className="pg-card" href="/playground/happiness-scale">
        <p className="pg-card-kicker">The Scale of Happiness</p>
        <h2>Κλίμακα Εὐδαιμονίας</h2>
        <p>
          Locate yourself from Ataraxia to Epithumia, read the zones, and see
          where the philosophers land. Then pressure test your own.
        </p>
        <span className="pg-card-go">Find your zone →</span>
      </Link>

      <Link className="pg-card" href="/playground/the-passage">
        <p className="pg-card-kicker">The Passage</p>
        <h2>What the crossing costs</h2>
        <p>
          The Long Filter asks whether anybody gets through. This one asks what
          it is like from inside: set the two clocks, then drag the centuries
          and watch which institutions dissolve, and when.
        </p>
        <span className="pg-card-go">Cross it →</span>
      </Link>

      <Link className="pg-card" href="/playground/themata">
        <p className="pg-card-kicker">The Themata Project · Draft</p>
        <h2>Chrysippus&apos;s themata, machine checked</h2>
        <p>
          Which reconstructions of the Stoic reduction rules derive exactly
          what the sources accept? The Phase 5 findings, for specialist
          review. Not released.
        </p>
        <span className="pg-card-go">Read the findings →</span>
      </Link>

      <Link className="pg-card" href="/playground/themata-machine">
        <p className="pg-card-kicker">The Themata Project · Explorer</p>
        <h2>The Themata Machine</h2>
        <p>
          Every candidate reconstruction against every formal item, under
          each reading of the connectives, with the derivations the Lean
          harness found. Not released.
        </p>
        <span className="pg-card-go">Open the machine →</span>
      </Link>
    </div>
  );
}
