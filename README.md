# Spotly

**Where should I go right now?** Tell Spotly your mood and who you're with, in Georgian or English, by voice or text. It picks **one** place in Tbilisi that is open now and fits the weather, and tells you why.

**Live:** [spotly-bay.vercel.app](https://spotly-bay.vercel.app)

<p>
  <img src="docs/screenshots/home.jpg" alt="Home screen: Where should we go?" width="200">
  <img src="docs/screenshots/thinking.jpg" alt="Animated Tbilisi scene while Spotly thinks" width="200">
  <img src="docs/screenshots/pick.jpg" alt="The pick: Oxygen Bar with photos, price and tags" width="200">
  <img src="docs/screenshots/details.jpg" alt="Why this place, reviews, map, directions and two alternatives" width="200">
</p>

Project #1 of my one-project-a-week challenge. Built in 9 days (Oct 31 – Nov 8, 2026).

## What it does

- **Talk or type**, in Georgian or English. Spotly answers in your language and can read its answer aloud.
- **One main pick + two alternatives**, each with a short line on how it differs.
- **Real-world checks:** live Tbilisi weather (rain, wind, muddy paths after rain), opening hours, late-night rules, budget, food or drinks, part of town.
- **A card you can act on:** photos, price per person, "why this place", an honest "good to know", reviews summary, map and directions.
- **Refine it:** "Show another" or "Not quite? Tell me why…".

## How it works

**Rules first, AI second.**

```
You ──► Code filters 60 places ──► Gemini picks 1 + 2 ──► Answer is checked ──► Place card
        (open now, weather,         (only from what's        (unknown IDs
         occasion, budget)           left, explains why)       are dropped)
```

The AI never sees closed places or places that don't fit the weather, and any place ID it returns that isn't in the list is dropped. It can't suggest a closed or made-up place.

**Guardrails:** 500 characters per message, 10 messages per conversation, 5 requests a minute per visitor, off-topic and prompt-injection attempts steered back, API keys only on the server.

## Stack

| Part | Choice |
| --- | --- |
| App | Next.js 16 (App Router), TypeScript, Tailwind |
| AI | Google Gemini API (free tier), with a fallback chain of models |
| Voice | Gemini transcription and text-to-speech |
| Weather | [Open-Meteo](https://open-meteo.com), cached 30 minutes |
| Data | `data/places.json`: 60 places collected from Google Maps |
| Usage notes | Supabase table, anonymous (random visit ID, no names, no IP) |
| Hosting | Vercel |

All AI calls live in `lib/ai.ts`, so switching provider means changing one file.

## Project structure

```
app/            pages and API routes (chat, transcribe, speak, event)
components/     UI: chat screen, place card, photos, map, voice
lib/            rules (hours, weather, occasions, budget), AI, chat flow
data/           places and photo choices
scripts/        prompt evaluation on real requests, data tools
docs/           MVP doc, pitch, presentation
```

## Run it locally

```bash
npm install
cp .env.example .env.local   # then add your keys
npm run dev                  # http://localhost:3000
```

Environment variables:

| Name | Needed for |
| --- | --- |
| `GEMINI_API_KEY` | AI answers and voice ([Google AI Studio](https://aistudio.google.com), free) |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | Optional: anonymous usage notes |
| `USAGE_LOG=on` | Optional: turn usage notes on locally |

## Tests

```bash
npm test     # 98 unit tests: hours, weather, rules, budget, AI answer parsing
```

`scripts/eval-prompt.ts` runs 15 real requests through the real rules and AI to catch regressions in the prompt (uses about 15 free AI requests per run).

## Results

5 of 5 testers said Spotly is useful and they'd use it again. A tester from Kutaisi said it's exactly what visitors to Tbilisi need. The main complaint was speed, which comes from the free AI tier.

## How it was built

I built Spotly with AI coding tools (Claude Code). My part was the product: the idea and scope, collecting and cleaning the data, the rules the AI must follow, the design, testing with real people, and deciding what to cut. `CLAUDE.md`, `PLAN.md` and `PROGRESS.md` show how the work was planned and tracked, session by session.

## Next

1. Faster answers (paid AI tier)
2. Georgian interface
3. Distance from the user
4. More places and live data from the Google Places API
5. Real-time voice conversation

---

Made by Luka in Tbilisi.
