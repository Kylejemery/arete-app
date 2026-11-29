# Know Thyself for Even Realities G2

An Even Hub plugin. The lens shows a short answer; everything else happens on
the phone, in the Even app's WebView: sign-in, the microphone buffer, calls to
the Arete API, and the list of sources.

## On the glasses

| Where | Input | Does |
|---|---|---|
| Home | hold (or tap) | record a question; release (or tap) to send |
| Heard question | scroll + tap | numbered choice: `1 Aurelius`, `2 Epictetus`, `3 Library` (answers from every book, naming each author), `4 Memory` (answers only from your own second brain, with dates) |
| Answer | tap | next page (`2/3 · tap: more`); after the last page, back home. Usually one page of three rows, up to twelve rows when the question needs it, or "The sources don't answer this." |
| Home | double-tap | listen mode: pick a counselor, then the room is heard |
| Listening | ask any question, then pause | answered at the pause, no tap needed; the last thing heard shows dimly on the lens |
| Listening | say "Epictetus, …" / "Marcus, …" | asks him directly, answered at once (the name alone waits 10 s for the question) |
| Listening | "what did I decide about…", "remind me…", "Memory, …" | answered from your own memories and last 7 days of words, never the texts |
| Listening | (nothing) | chimes in when the room says something his texts speak to: at most once per 45 s, after 8 new words |
| Listening | tap | dismiss a chime-in (it also clears itself after 20 s) |
| Any screen but home | double-tap | back home: stops the mic and drops any answer still on its way |
| Reading | tap / hold | next page / previous page; folios load as you go and your place is saved |
| Any screen | glasses menu → Continue reading | reopens the last book at your place (pick a book under Library on the phone first) |
| Any screen | glasses menu → Home | back home (also a Home button on the phone) |

Sources (author, work, section, an excerpt, a link) appear on the phone under
each answer, marked primary or secondary.

## How an answer is made

Backend: `server/routes/g2.js` on the Railway API.

1. `/api/g2/transcribe` turns the glasses' 16 kHz PCM into text (OpenAI
   transcription; nothing stored).
2. `/api/g2/ask` retrieves on the counselor fence: up to 4 of the chosen
   counselor's own passages and 2 from scholarship / Mode 2 summaries, each
   above a similarity floor. None above the floor: "the sources don't answer",
   no model call.
3. Claude answers from the numbered passages only, as JSON, naming the
   passages it used. The server drops citations to anything it did not
   supply; an answer left with none is replaced by "the sources don't
   answer". An answer longer than three lens rows gets one shorter retry,
   never truncation.
4. `/api/g2/chime` does the same for listen mode, with a stricter floor and an
   instruction to stay silent unless the latest exchange makes a philosophical
   claim the passages speak to directly. The phone allows one chime a minute,
   and only after 20 new words.

All three need an Arete sign-in (Bearer JWT) and are capped per user per day.

## Run it

```powershell
cd glasses/know-thyself-g2
copy .env.example .env.local   # fill VITE_API_BASE and VITE_SUPABASE_ANON_KEY
npm install
npm run dev                    # serves on the LAN at :5173
npx @evenrealities/evenhub-cli qr --port 5173   # scan with the Even app (dev mode)
```

Simulator: `npx @evenrealities/evenhub-simulator http://localhost:5173`.

Package: `app.json` whitelists the production API
(`arete-app-production.up.railway.app`) and Supabase; if the API moves, change
it there and in `.env.local`. Then `npm run pack` (needs `evenhub` installed and
`evenhub login`). This uses the public Even Hub SDK and public firmware; the
Enterprise SDK alpha is not needed.

## Tests

`npm test` (audio segmenter and recorder) and, in `server/`,
`node --test tests/g2.test.js` (lens wrapping, WAV header).
