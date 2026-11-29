# Arete Second Brain: spec

Status: draft for Kyle's sign-off, 2026-11-29. Nothing here is built yet.

## What it is

The G2 glasses listen all day. What you say is turned into **memories**:
insights, decisions, commitments, questions, people, facts. They are kept,
searchable and deletable, and they reach your Cabinet. Counselors remember
them, reflect on your day, answer "what did I decide about X?", and draw on
them when they chime in. The corpus stays the voice of the tradition; your
memories are a separate, private layer, and the two are never mixed.

## Decisions already made (Kyle, 2026-11-29)

| Question | Decision |
|---|---|
| Where does always-on listening run? | The G2 glasses first, through the existing plugin. The iPhone app gets the memory and Cabinet side, not an always-on mic. |
| What is kept? | Memories, not transcripts. Audio is never stored. Your own transcribed words are kept 7 days (for "what did I say this morning?"), then deleted. Memories persist until you delete them. |
| Other people's voices? | Heard live, so comments can respond to the conversation, but never stored. A conversation is stored in full only if you mark it "save" and confirm everyone agreed. This keeps you clear of two-party-consent recording laws by default. |
| Cabinet connection | All four: counselors remember, a daily reflection, ask your memory, and live comments that use memory. |

## Hard rules

1. **Memories never enter `rag_corpus`.** They live in their own tables, are
   never embedded alongside the corpus, never retrieved by any corpus fence,
   and never cited as a source of the tradition.
2. **Only your words are stored.** Utterances the glasses classify as `other`
   or `unknown` stay on the phone, in memory, for at most the live window
   (2.5 minutes), unless the session is a consented "save". When the
   classifier is unsure, treat it as not yours.
3. **Audio is never stored or sent anywhere but transcription.** That is
   already how the plugin works.
4. **Everything is yours to see and remove.** Every memory shows its source
   time and quote. You can delete one, delete a day, or delete everything; a
   delete is a real delete, not a deprecation (this is your data, not the
   corpus).
5. **Sensitive memories are kept but never pushed.** A memory touching
   health, grief, relationships or money is tagged sensitive. Counselors may
   use it when you are talking to them, but it never appears in a
   notification, a reflection preview, or anything shown without you asking.
6. **Only a verified sign-in reads memories.** The same rule as Know Thyself
   facts: a JWT-verified user id, never a body-supplied one.
7. **Measurement never reads memory content.** Counts only, through
   `measured_profiles`; no dashboards on what people said.
8. **Off is easy.** A visible "brain on" state on the lens and phone, one
   double-tap to pause, and pausing stops the mic.

## Data

New tables (one migration, RLS: owner reads and deletes; writes by the server
with the service role):

- `brain_sessions`: `id, user_id, started_at, ended_at, counselor, consented_save bool, consent_note`
- `brain_utterances` (7-day life): `id, user_id, session_id, spoken_at, speaker ('me'|'other'), text`.
  Rows with `speaker = 'other'` exist only inside a `consented_save` session.
  A daily pg_cron job deletes rows older than 7 days.
- `user_memories`: `id, user_id, kind (insight|decision|commitment|question|person|fact|feeling), text, quote, occurred_at, session_id, source ('g2'|'cabinet'|'manual'), importance 1..5, sensitive bool, people text[], tags text[], due_at, status ('open'|'done') for commitments, embedding vector(1536), created_at, updated_at`
- `brain_reflections`: `id, user_id, day, counselor, text, memory_ids uuid[], citations jsonb, delivered_at`

RPCs: `match_user_memories(user, embedding, k, since)` combining similarity and
recency, scoped to the caller.

## Pipeline

1. **Capture (glasses).** A new "Brain" mode is listen mode that stays on,
   resumes after the app is backgrounded, and shows `◉ brain on` dimly on
   the lens. Each utterance is transcribed as today. Your utterances are
   batched to `POST /api/brain/utterances` every minute or so.
2. **Extract (server).** When about 300 new words of yours have arrived, or a
   session ends, Claude Haiku 5.5 reads them with the most similar existing
   memories and returns new memories as JSON. Guardrails, in the style of
   `server/lib/profile-facts.js` (pure functions, tested):
   - each memory carries a verbatim quote from your own words; no quote, no memory
   - near-duplicates of an existing memory update it rather than add one
   - a commitment carries its due time only if you said one
   - sensitive categories set `sensitive = true`
3. **Recall.** `match_user_memories` retrieves memories for a query, and
   `brain_utterances` covers the last 7 days.

## The four Cabinet connections

1. **Counselors remember.** The counselor prompt gains a `[MEMORY CONTEXT]`
   block next to `[LONGITUDINAL CONTEXT]`: up to 6 memories relevant to your
   latest message, each with its date and quote. Counselors may refer to them
   ("on Tuesday you said ..."), and may not invent any.
2. **Daily reflection.** Each evening (in-process on the always-on server,
   not a Railway cron, which never runs on deploy), for a day with memories,
   one counselor writes a short reflection on the day. It is grounded in
   the corpus and cites the memories it draws on, then delivered to the
   Cabinet (likely as a `cabinet_offers` kind; confirm in phase 4) with an
   optional push. Sensitive memories may inform it but are never quoted in
   the push text.
3. **Ask your memory.** "What did I decide about the move?" On the glasses,
   a fourth choice, `4 Memory`, and in listen or brain mode, any question
   about your own past ("what did I say", "when did I", "remind me") goes to
   `POST /api/brain/ask`. It answers only from your memories and recent words,
   with dates and quotes, or says it has nothing on that.
4. **Live comments use memory.** Chime-ins get your top 3 related memories in
   a block labelled as your own past words, kept apart from the corpus
   passages. A comment may connect them ("you raised this last week;
   Epictetus: ..."), and both kinds of source are cited separately on the
   phone.

## Phases

Each phase is its own PR, tested and merged before the next.

| Phase | Delivers | Needs |
|---|---|---|
| 1 | Migration (tables, RLS, purge job), `/api/brain/utterances`, extractor with tested guardrails, Brain mode on the glasses, a Memories list on the plugin's phone page (view, delete, delete day, delete all) | Kyle wearing it for a day |
| 2 | Ask your memory (`4 Memory`, memory questions in listen mode) and live comments with memory | Phase 1 memories |
| 3 | Counselors remember: `[MEMORY CONTEXT]` in the Cabinet prompt (server only; the app needs no update) | Phase 1 |
| 4 | Daily reflection, delivered to the Cabinet with an optional push | Phase 3 |
| 5 | A Memories screen in the Arete iPhone app (and web), and the privacy page updated | Phases 1 to 4 |

## Cost and limits (estimates)

- Transcription only runs on speech (the plugin's energy gate), at about $0.003
  per minute. Two to four hours of speech a day is about $0.40 to $0.70 per
  user per day.
- Extraction with Haiku 5.5 is cents a day. Reflections are one larger call
  a day.
- The transcription daily cap (600 utterances) is too low for all-day use
  and becomes per-mode: about 5,000 in Brain mode.
- Battery: the G2 mic is on all day. Measure in phase 1 before promising
  all-day.

## Open questions (for phase 1 testing)

- Does the Even app keep the plugin alive with the phone locked for hours?
  The SDK claims keep-alive (0.0.10); verify on the glasses.
- How reliable is the speaker classifier (`self` and `other`) in a real
  conversation? If it mislabels often, storage of "mine" needs a fallback.
  One option is storing only when you hold to speak.
- Which counselor writes the daily reflection: a fixed one, or rotating
  through your Cabinet?
- The privacy page (`docs/privacy.html`) must describe the second brain
  before anyone but Kyle uses it.
