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

## 1. Static UI (from the design)
- [ ] Global styles: colors, fonts (Inter, Inter Tight), base layout
- [ ] Home screen: wordmark, weather chip (static for now), headline, input, talk button, suggestion chips
- [ ] Place card component (photo, name, rating, tags, "why this place", map link, buttons)
- [ ] Conversation layout (messages, quick-reply chips); browser layout puts conversation and pick side by side
- [ ] Check it on a phone-sized window and a wide window

## 2. Data + rules
- [ ] TypeScript type for a place; load `places.json`
- [ ] Check early: do the Google photo URLs load on the site? If not, decide on a fallback
- [ ] Filter function (occasion, indoor/outdoor, weather)
- [ ] Score function (vibe, view, evening, dirtPath after rain) + "why" reasons from the rules that matched

## 3. Weather
- [ ] Server function: Open-Meteo forecast for Tbilisi (now / chosen hour + last 48 h of rain), cached ~30 min
- [ ] Real weather in the weather chip
- [ ] Open-Meteo attribution in the footer

## 4. AI conversation
- [ ] `lib/ai.ts`: one Gemini call → structured JSON (preferences, follow-up question or picks, reply)
- [ ] Route handler `/api/chat` (server only), with the guardrails from `CLAUDE.md`
- [ ] Flow: message → rules pick candidates → AI chooses + explains → show the pick
- [ ] "Show another" and "Not quite? Tell me why…" refine the next pick
- [ ] Off-topic test: it politely steers back to places
- [ ] AI replies in the user's language (Georgian in → Georgian out); the UI stays English

## 5. Voice
- [ ] Talk button records audio (MediaRecorder), sends it to Gemini
- [ ] Spotly reads its reply aloud (browser `speechSynthesis`), with a mute option
- [ ] Works in Chrome; check Safari on iPhone
- [ ] Check: does Gemini understand spoken Georgian? Is there a Georgian browser voice? If not, Georgian voice → v2

## 6. Ship
- [ ] Test with 2–3 people, fix the worst issues
- [ ] Ask testers: "Next time, would you open Spotly or Google Maps?"
- [ ] Deploy to Vercel (connect GitHub, add `GEMINI_API_KEY`)
- [ ] README with screenshot, stack and how to run
- [ ] LinkedIn + GitHub post (weekly challenge, week 1)

## Later (v2, not now)
Gemini Live real-time voice · phone location · Google Places API (live photos, hours) · history · Georgian UI ·
better TTS voice · user accounts
