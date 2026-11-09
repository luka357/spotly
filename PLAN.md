# Spotly — proof of concept plan

Goal: a working site on Vercel that a friend can open, talk or type to, and get a fitting place in Tbilisi.

## 0. Setup ✅
- [x] MVP plan and product vision
- [x] 48 places collected into `data/places.json`
- [x] Phone and browser designs
- [x] Next.js project (TypeScript + Tailwind)
- [x] Git + private GitHub repo
- [x] Gemini API key in `.env.local`
- [x] `CLAUDE.md`, `PLAN.md`, `PROGRESS.md`

## 1. Static UI (from the design) ✅
- [x] Global styles: colors, fonts (Inter, Inter Tight), base layout
- [x] Home screen: wordmark, weather chip (static for now), headline, input, talk button, suggestion chips
- [x] Random headline on each page load (10 variants in `components/Headline.tsx`)
- [x] Place card component (photo, name, rating, tags, "why this place", map link, buttons)
- [x] Conversation layout (messages, quick-reply chips); browser layout puts conversation and pick side by side
- [x] Check it on a phone-sized window and a wide window

## 2. Data + rules ✅
- [x] TypeScript type for a place; load `places.json` (`lib/places.ts`)
- [x] Check early: do the Google photo URLs load on the site? Yes, locally (fallback: grey placeholder). Recheck on Vercel.
- [x] "Open now" / "Open till 00:00" from `hours` and the current Tbilisi time (`lib/hours.ts`)
- [x] Filter function (occasion, indoor/outdoor, weather, closed now, already shown) (`lib/rules.ts`)
- [x] Score function (vibe, view, food, sun, evening, dirtPath after rain) + "why" reasons and warnings
- [x] Tests: `npm test` (Node's built-in test runner, 22 tests)

## 3. Weather ✅
- [x] Server function: Open-Meteo forecast for Tbilisi (now + last 48 h of rain), cached 30 min (`lib/weather.ts`)
- [x] Raw numbers → `WeatherNow` for the rules (`lib/weather-parse.ts`, 9 tests)
- [x] Real weather in the weather chip (icon per weather kind; hidden if Open-Meteo is down)
- [x] Real day and time of day on Home ("Saturday afternoon")
- [x] Open-Meteo attribution in the footer (done in section 1, on every screen)

## 4. AI conversation ✅
- [x] `lib/ai.ts`: one Gemini call → structured JSON (preferences, follow-up question or
      1 main pick + 2 alternatives, reply)
- [x] Follow-up questions: only when the answer would change the pick; usually 0–1, max 2; chips for one-tap answers
- [x] Alternatives UI: 2 small cards under the main pick ("Also worth a look" + one-line difference);
      tapping one makes it the main pick
- [x] Route handler `/api/chat` (server only), with the guardrails from `CLAUDE.md`
- [x] Flow (one AI call per turn): rules keep places that are open, fit the weather and weren't shown (max 30)
      → AI asks or picks main + 2 alternatives → rules check the pick → show them
- [x] "Show another" and "Not quite? Tell me why…" refine the next pick
- [x] Off-topic test: it politely steers back to places
- [x] AI replies in the user's language (Georgian in → Georgian out); the UI stays English

## 4b. Better places and photos
- [x] 8–10 photo links per place collected from Google Maps (Claude via the Chrome extension, 472 photos)
- [x] New places: 10 walk-in hangouts (Zeche, Fabrika, Wine Factory N1...) with venues inside (2026-11-04)
- [x] Drinks filter (`wantsDrinks`), venue inside named by the AI
- [x] Strict hours: unknown hours or closing within the hour → never suggested
- [ ] Re-check all hours and "closed" status on Google Maps right before the demo
- [x] Script (run once, locally): Gemini looks at each place's photos and orders them, best first
      (atmosphere/view first; no menus, price boards, dark or blurry shots). Free tier, ~1 request per place
- [x] Temporary `/preview/photos` page: tap to choose and order photos, save to `data/photo-choices.json`
- [x] Card photos: one big photo you swipe through instead of the 3-photo grid on wide screens; taller on phones
- [x] Luka's chosen photos (4–8 per place) are in `places.json`
- [ ] "Show another" with nothing left: re-check once the list is bigger

## 4c. Budget and night
- [x] Price per place (`lib/budget.ts`, `data/budget.json`): Google price, menu photos (Gemini), reviews
- [x] Rules: low budget drops pricey places, boosts free/cheap; AI detects it, never asks, never guesses prices
- [x] Card: price per person, "for two" on a date; ₾ signs on alternatives; "Cheap date idea" chip on Home
- [x] Late night (00:00–06:00): no parks/viewpoints that are "Open 24 hours"
- [ ] Later: prices for the 15 places without one (8 parks, BNKR, billiards, tennis, padel). Left as unknown for now (2026-11-03)

## 5. Voice
- [x] Talk button records audio (MediaRecorder), sends it to Gemini (it hears it in the same call, max 30 s)
- [x] Spotly reads its reply aloud with Gemini TTS (`/api/speak`; browsers have no Georgian voice), with a mute option
- [x] Works in Chrome (live captions, Georgian and English)
- [x] Check Safari on iPhone: works, Luka tested (no live Georgian captions there; the recording becomes text)
- [x] Two-way talk: Spotly reads questions aloud and opens the mic by itself
- [x] Check: Gemini understands spoken Georgian; no Georgian browser voice, so Gemini TTS speaks it

## 5b. Feel (Luka + supervisor Guja, 2026-11-05)
- [x] Waiting scene v2 (designed on a Claude Design canvas, Luka approved): Tbilisi through a carved balcony window,
      Spotly's dot hops over the city, a pin drops on the pick, the card rises in. Morning / day / sunset / night from
      today's sunrise & sunset; clear, clouds, rain, snow, fog; TV tower softly lit.
- [x] Chat scrollbar no longer covers the messages
- [ ] Shorter conversation: preference chips up front, max 1 question
- [ ] Varied texts (no repeated lines)
- [x] Occasion scores 0–3, "what they want to do" beats the occasion, "After this" place nearby (2026-11-07)
- [ ] Changeable options: chips to change the pick (tried 2026-11-07, removed for now: keep it light)

## 6. Ship
- [x] Delete the temporary `/preview` pages
- [ ] Recheck Google photos on the live site
- [ ] Test with 2–3 people, fix the worst issues
- [ ] Ask testers: "Next time, would you open Spotly or Google Maps?"
- [x] Deploy to Vercel (connect GitHub, add `GEMINI_API_KEY`): https://spotly-bay.vercel.app
- [x] README with screenshot, stack and how to run
- [ ] LinkedIn + GitHub post (weekly challenge, week 1)

## 7. Next, after the friends' tests (Luka, 2026-11-09)
- [ ] Events: what's on tonight at the places we list (two friends already asked "is there an event at Fabrika?";
      today Spotly honestly says it doesn't know the schedule). Needs a free, honest source per place.
- [ ] My places: save a place you liked
- [ ] History of places: the places Spotly showed you before

## Later (v2, not now)
Gemini Live real-time voice · phone location ("12 min away") · Google Places API (live photos, hours) · history ·
Georgian UI · Georgian font (e.g. Noto Sans Georgian) · real map (e.g. Leaflet + OpenStreetMap) ·
headlines tied to time of day · better TTS voice · user accounts
