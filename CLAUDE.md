@AGENTS.md

# Spotly — instructions for Claude Code

## Session ritual (every session)
1. **Start:** read this file and the last entry in `PROGRESS.md`, then say what the next step is (from `PLAN.md`).
2. **Work:** small steps, one feature per git branch (`feature/<name>`). Explain what you change and why.
3. **End:** add an entry to `PROGRESS.md`, tick finished boxes in `PLAN.md`, commit, merge the branch.

## Who you work with
- Luka, a first-year IT student, solo developer. New to React, Next.js and TypeScript, learning as he builds.
- **Talk to him in simple English** (short sentences, plain words; changed from Georgian on 2026-12-12, his wish).
  Code, comments, commit messages and file names stay in English.
- He wants to learn the terminal: when he must run a command, show it and explain each part.
- Prefer simple, readable code over clever code. Ask before adding a library or making a big structural change.
- **Zero budget.** Everything must be free (free tiers only, no paid APIs, no card on file). If something would cost money, say so and offer a free option.

## The product
Spotly answers one question: **"Where should I go right now?"** in Tbilisi.
The user talks (voice) or types their mood, plans and who they're with. Spotly either suggests places right away
or asks a short follow-up question first. The user can refine ("not quite, I want something with food") and get
a better pick. It should feel like talking to a friend, not filling in a form.

**The answer: 1 main pick + 2 alternatives** (decided 2026-11-01).
- Main pick: the big card (photos, map, a short "why this place"). Spotly stands behind it, like a friend would.
- Under it, 2 small alternative cards ("Also worth a look"), each with one line on how it differs
  (e.g. "livelier, with food"). Tapping one makes it the main pick.

**Follow-up questions: as few as possible, each one on target.**
- Decided 2026-11-06: Spotly picks right away whenever it can. If something important wasn't said, it still shows a
  place and adds a short friendly line that gets the user to say more ("nudge"). A real question is rare, hard limit 1.
- One question per message, with quick-reply chips so the user can answer with one tap.
- Budget (decided 2026-11-03): Spotly doesn't ask about money, but if the user says money is tight it drops
  pricey places and says the rough price. Cards show the price per person; on a date, the total "for two".
  20–50 ₾ per person counts as normal, not expensive. Unknown price → show nothing, never guess.

This week's build is a **proof of concept** to show friends. English UI, but the AI replies in the language
the user writes in (Georgian in → Georgian out).

**Niche (from market research):** Google Maps' "Ask Maps" is the big competitor, but in Georgia it's English-only,
returns lists and ignores weather. Spotly wins by being a friend for young people in Tbilisi: one confident main pick
(plus two alternatives, not a long list),
weather- and occasion-aware, local details (muddy paths after rain, closures), honest "good to know" notes.

**What the occasions mean** (decided 2026-11-06): date = two people, talking face to face; fun = an activity or lively
entertainment; relax = calm; work = a laptop, sitting for a long time; friends = a group. Each place has a `kind`
(`lib/occasions.ts`) that limits its occasions: games and sport are only friends/fun; park and viewpoint never work.
Exceptions go in `data/occasion-overrides.json`, each with its reason.
How WELL a place fits is a score 0–3 (decided 2026-11-07): the kind's starting score + vibe/view, exceptions in
`data/occasion-scores.json`. It only decides when the user didn't say what they want to do: a date → a calm cafe
before a park. A said activity (coffee, a walk, games, sport) beats the occasion, even its rules ("board games on a
date" → yes). "Coffee, then a walk": the main pick is the cafe, and our code adds the nearest open park within a
20-minute walk under the card ("After this") and in the reply. The AI never names that second place.

**Which places belong in Spotly** (decided 2026-11-03): places you can walk into tonight, without a ticket or a plan,
and have a good time. An event there is a bonus, never the reason the place is listed. So: Fabrika, Zeche, Wine
Factory yes; ticketed clubs like Bassiani or KHIDI no (people check their own sites and Instagram for line-ups).
Big spaces with several venues inside (Fabrika, Zeche: a bar, a pizza place, a stage, shops...) list those venues,
so Spotly can say which one inside fits the request best.

## Stack
- Next.js 16 (App Router) + TypeScript + Tailwind CSS
- Data: `data/places.json` (60 places, no database)
- Events (decided 2026-11-10): `data/events.json`, made by `scripts/collect-events.ts` from yolo.ge (no free events API
  exists; robots.txt allows reading). Run by hand about once a week; only events whose venue is one of our places
  (exact names in its `VENUES` list) with a date and start time from the event's own page. Spotly never calls yolo.ge.
  When the user wants something going on (`wantsEvent`), places with an event today rank first and the AI names it
  (only from the "EVENT TODAY" fact); the card shows "On today" with a link to the source. No event → it says so.
- Weather: Open-Meteo forecast API (free, no key). Footer must show "Weather data by Open-Meteo.com" with a link.
- AI: Google Gemini API, free tier. Key in `.env.local` as `GEMINI_API_KEY`. Check the current official JS SDK
  and model names in Google's docs before changing the AI code. We call the REST API with plain `fetch` (no SDK).
  Models (checked 2026-11-09 in AI Studio → Rate limit): a chain of 6 (`lib/ai.ts`), each with its own free daily
  limit: flash 20/day (`gemini-3.5-flash`, `3.8-flash`, `3.7-flash`, `3-flash-preview`), lite 500/day (`3.5-flash-lite`,
  `3.1-flash-lite`). Thinking "low". A model silent for 8 s gets the next one started too; a failing one rests.
  One AI call per turn (two only when one is slow). Tests: `GEMINI_MODELS=` lite models only, to spare the flash limit.
  Voice answers: 4 TTS models × 10/day.
  Voice: live captions in the browser (Web Speech API). No language button (decided 2026-11-09): until the language is
  known, captions start with a guess (the phone's languages) and a recording runs next to them; Gemini then writes it
  down in the right language (`/api/transcribe`). After that, captions alone follow the last message's language. Where that can't work (Georgian on an iPhone), the recording
  becomes text first (`/api/transcribe`, 1-2 s) and goes on like a typed message; last resort: Gemini hears it in the chat call. Spotly answers aloud
  once the user speaks (until they type), and after a question it opens the mic by itself (two-way talk), always with Gemini TTS "Kore" (`/api/speak`, ~10/day per model); if that's used up,
  English falls back to a female browser voice (never the Mac joke voices), Georgian stays silent.
- Usage notes for friends' tests (decided 2026-11-08): Supabase free tier, table `events` (visit, type, data), written
  with plain `fetch` from the server only (`lib/usage-log.ts`, `SUPABASE_URL` + `SUPABASE_SECRET_KEY`), and only on the
  live site. Saved: what they say, what Spotly showed (place IDs), and taps marked `data-track` (`lib/track.ts`,
  `components/UsageTracker.tsx`). A visit is a random ID: no names, IP or device details. A second random ID stays in the browser
  (`spotly-browser`, localStorage, decided 2026-11-15) to count who comes back on another day (`scripts/usage-queries.sql`, 4–5). Read it in Supabase's Table Editor: the view
  `friends_activity` (`scripts/usage-view.sql`) shows it in plain words.
  `?notrack=1` once switches the notes off in that browser (Luka's own tests), `?notrack=0` back on.
  Bad answers are found by `scripts/check-visits.ts` (checks in `lib/visit-checks.ts`: wrong language, reply names
  another place or not the pick, closed place shown, sorry texts, slow, daily limit hit...). It only lists them.
- Hosting: Vercel Hobby (free). The same `GEMINI_API_KEY` is set as an environment variable there.

## Architecture rules (do not break these)
1. **AI never invents places.** Code filters and ranks places from `places.json` with plain rules; the AI only
   gets a short list of candidates and may only return IDs from that list.
2. **Structured output only.** The AI returns JSON in a fixed shape, e.g.
   `{ preferences, followUpQuestion | null, mainPick: { placeId, why }, alternatives: [{ placeId, difference }] (max 2), reply }`.
   Anything that doesn't match is discarded.
3. **All AI calls live in one module** (`lib/ai.ts`), so the provider can be swapped (e.g. to Claude Haiku) by
   changing one file.
4. **Guardrails:** the system prompt says Spotly only helps find places in Tbilisi; off-topic messages get a friendly
   one-line reply that steers back. Cap message length, turns per conversation and requests per minute.
   Gemini safety filters stay on.
5. **Secrets stay on the server.** API keys are only used in route handlers / server code, never in client components,
   never committed. `.env*` is git-ignored — keep it that way.
6. **Weather logic:** rain or strong wind at the chosen time → drop `outdoor` places. Sunny and warm → boost outdoor
   and `view`. Rained in the last 48 h → push down places with `dirtPath: true`. Evening → boost `goodInEvening`.
   Fetch the forecast on the server and cache it ~30 minutes.

## Data: `data/places.json`
Array of places. Key fields: `id`, `name`, `category`, `district` (often null), `address`, `lat`, `lng`, `mapsUrl`,
`rating`, `reviewCount`, `priceLevel` (text like "20–30 ₾" or null), `hours` (mon–sun strings or null),
`busyPattern`, `amenities[]`, `photos[]` (Google image URLs, may expire), `setting` (indoor|outdoor|both),
`kind` (cafe|restaurant|bar|hangout|park|viewpoint|games|sport|amusement), `occasions[]` (work|friends|date|relax|fun; final ones = marks ∩ kind's rules + overrides), `vibe` (calm|moderate|lively), `view`, `dirtPath`, `goodInEvening`,
`summary`, `pros[]`, `cons[]`, `recentReviews` (optional: latest reviews clearly worse than the rating, always shown on the card), `collectedAt`.
Never add facts to this file that didn't come from the source. If a photo URL fails, show a neutral placeholder.
Prices: Google's `priceLevel`, plus `data/budget.json` for places without one (from menu photos, reviews or
Luka himself; each entry names its source). `lib/budget.ts` combines both.

## Design
Mobile-first, minimal, modern, youthful but not childish. Designs exist for phone (Home, Conversation, Pick)
and browser (Home, Conversation + Pick side by side).
- Background `#F5F5F3`, text `#121212`, muted text `#5C5C58`, borders `#E2E1DC`, cards `#FFFFFF`,
  chip background `#F0EFEB`, accent `#FF6A3D` (text on the accent is dark, never white).
- Dark theme (Device / Dark / Light, button on Home): background `#0F0F10`, text `#F2F2EF`, muted `#A6A69F`, borders `#2C2C2F`,
  cards `#1B1B1D`, chips `#252528`. Colors live in `app/globals.css`; never write a color in a component.
- Fonts: Inter Tight (headings, wordmark "spotly" + accent dot), Inter (body).
- Rounded pills (999px) for inputs, chips and buttons; cards 24–28px radius; soft shadows only.
- Home: big "Where to, right now?", one wide input, a big talk button, suggestion chips.
- Touch targets ≥ 44px, real `<button>`/`<input>`/`<label>`, icons as inline SVG (no emoji).

## Commands
- `npm run dev` — local dev server at http://localhost:3000
- `npm run build` — production build (run before deploying)
- `npm run lint` — lint
