# Course deepening

Rewrites the briefing and main-session prose of an Academy course from the
whole Arete corpus, one session at a time, with Claude Fable 5.2. Nothing it
does is live: drafts land in `drafts/<course>/` for review, and the site only
changes when a PR carrying `apply.js`'s output merges.

What it keeps fixed: session titles, quizzes and practice assignments. The new
prose has to teach everything the quiz asks.

## How a session is written

1. The writer gets the course outline, the session's current draft, its quiz
   (with reference answers), its practice assignment, its assigned reading
   (corpus passages read from the Library link on), and a catalog of the whole
   corpus.
2. It researches with two read-only tools: `search_corpus` (semantic search,
   `match_rag_corpus`, fenced: no synthesis, concordance, modern philosophy of
   mind or counterpositions) and `read_passage` (a passage with its
   neighbours).
3. It submits the session with every paragraph's cited passage ids. The
   checker (`lib/verify.js`) sends back anything wrong and the writer fixes it,
   up to four submissions:
   - every cited id was actually retrieved in this session;
   - every quotation of six words or more appears word for word in a cited
     public-domain passage (primary or scholarship), at most 60 words;
     summaries of copyrighted scholarship are paraphrased, never quoted;
   - "Meditations 4.3" style references match a cited passage's locator;
   - no em or en dashes, no `{{term}}` markup;
   - briefing 300 to 750 words, main session 2,400 to 4,600 words in 3 to 5
     parts, at least 8 distinct passages cited.
4. Each session is saved as `session-N.json` (with the full text of every cited
   passage) and `session-N.md` (for reading on GitHub, sources numbered).

On the site, the session's "Sources cited" list links every passage to the
Library. The phone app gets the same list in the lesson API's `sources` field.

## Running it

From a checkout of this branch, with the server's keys in `server/.env`
(`CLAUDE_API_KEY`, `OPENAI_API_KEY`, `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY`). Supabase is only read.

```sh
cd academy/course-deepening
npm install
node deepen.js --course phil-702 --dry-run          # builds prompts, no model calls
node deepen.js --course phil-702 --session 1        # one session (about $2 to $3)
node deepen.js --course phil-702                    # the rest; skips sessions already drafted
node apply.js --course phil-702                     # writes academy/web/src/data/phil702_deepened.ts
```

`--max-usd` stops the run before it spends more (default 40). `--force`
rewrites a session that already has a draft. Each call is logged with its
token use and cost in `drafts/<course>/run-log.jsonl`.

The model is Claude Fable 5.2 at effort high, with server-side fallbacks on
(`fallbacks: "default"`), so a request the model declines is retried on
another model instead of failing; `models_used` in each draft says which ran.
Fable because Kyle asked for the most capable model for this rewrite; at
$8 / $40 per million tokens a session costs roughly $2 to $3.
