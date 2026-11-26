# Spotly: Plan for this week (rethink, new decision logic)

Time box: one week (started Mon 16 Nov 2026). If day 5 ends and it is not finished, stop and show what works. Do not extend the week.

Goal: the new decision logic works, and it gives better answers than the first version on the same test questions.

Rules for the work:
- Small steps. One feature per branch. Commit at the end of each step.
- Do not touch what is not in this plan (no taste/memory, no payments, no new cities).
- Before each step: read CLAUDE.md and the last PROGRESS.md entry. After each step: update PROGRESS.md and tick the box here.

## Decisions (already made)
1. Must-haves (layer 1): open now, budget, not outdoors in rain, not shown recently to this visitor, not too far.
2. Situation (layer 2): the AI reads the words and uses the place tags. Sockets, Wi-Fi and food are NOT ranking rules; they are only shown on the card.
3. Taste (layer 3): NOT this week.
4. Tie-breakers (layer 4): closer first, then higher rating. A rating counts only with enough reviews (for example, over 50).
5. Location: try GPS first. If the user says no, show area buttons. The location is used for this one answer only and is not stored.
6. One click question: how will you go? On foot / bus / taxi / my car, plus a Skip button. Skip uses the taxi distance.
7. Distance limits (straight line, first guesses, to be tested): on foot 1.5 km, bus 4 km, taxi 7 km, car 10 km. If no place is left, widen a little and say so.
8. Variety: the browser remembers the last 5 places shown and the code skips them, unless nothing else fits. Nothing is stored on the server.

## Questions answered (16 Nov)
- [x] The visit ID is in sessionStorage and changes when the tab closes. data.browser (localStorage) stays the same across days, but it exists only since 15 Nov. So the variety rule (step 8) keeps its history in the browser, not on the server.
- [x] Every place has reviewCount and rating. Only 2 places have 50 or fewer reviews, so the "over 50" rule is fine.
- [x] The 15 real requests: 10 Home chips and 5 written by friends (from Supabase, 41 messages, 23 visits). Not run yet, see step 0.

## Steps
- [ ] 0. Before/after script: scripts/before-after.ts runs the 15 requests with a fixed time (Friday 20:30), fixed weather and a fixed location. It saves the main pick, the alternatives and the reply to data/eval/before.json. Use lite Gemini requests. Run it now, BEFORE any other change.
- [x] 1. Card info (not ranking): 13 places (12 work places plus cafe-stamba). Add an `outlets` field: yes / no / unknown. Never guess. Start values from web search (16 Nov): yes = coffee-lab-kazbegi, caffeine-by-workin, cafe-stamba; all other 10 = unknown. The app only SHOWS this on the place card (for example "Sockets: yes") when the value is yes. It never changes the ranking. Unknown shows nothing. Wi-Fi: show it on the card only if existing amenities data already says it. Food: same, only from existing data.
- [x] 2. Distance helper: a small function that gives the distance between two points (haversine). Test it with 3 known pairs.
- [x] 3. Transport table: map each button (foot, bus, taxi, car) to a maximum distance. One place in the code, easy to change.
- [x] 4. Layer 1: remove places beyond the limit. If none are left, widen a little and tell the user.
- [x] 5. Layer 4: sort ties by distance, then by rating (only with enough reviews).
- [x] 6. Location input: GPS first, area buttons as a fallback. Do not store the location.
- [x] 7. Transport buttons with Skip (UI).
- [x] 8. Variety: the browser (localStorage) remembers the last 5 main places and sends them with each message. The code skips them, unless nothing else fits. Nothing is stored on the server. It must work with ?notrack=1.
- [x] 9. Retest: the AI answers differently each time (found on 19 Nov: 7 of 15 picks changed with no change in the request). So run the 15 requests 3 times with the old code and 3 times with the new code. Count only differences that show up in all runs, or count how often each place appears. If a request fails because the model is busy, run it again. Write the results in PROGRESS.md.
- [x] 11. Luza fix, option A (24 Nov): keep the AI's activity only when the user's own words name it (lib/said-activity.ts, English, Georgian, Latin-letter Georgian), plus one prompt line "Only write an activity if the user said it." The final check then widens to find a place that fits the occasion (no new code needed there).
- [x] 12. The Zeche case (26 Nov): past ×2, take everything up to 1.5 × the closest place's distance and rank it by score (lib/reach.ts, FAR_MARGIN); the farther line says the real distance and, on foot, suggests a taxi or a bus.

## Stretch (only if time is left)
- [ ] 10. Add about 40 new places to data/places.json, in batches of 10. For each place: all the same fields as the current places (kind, occasions, vibe, setting, view, dirtPath, goodInEvening, lat, lng, mapsUrl, hours, price, amenities), and the new yes/no tags. After each batch: check the file is valid, check every pin on the map, and run the retest again.
- Note: the AI gets up to 60 places per request today. With about 100 places, the code must filter first (the layers above do this), so the AI still sees at most 60.

## Later (not this week)
- Luza follow-up (24 Nov): on foot in Dighomi, a date at 20:40 widens to Lisi Lake Green Zone (a park, about 5 km), past the ×2 step. Is a park 5 km away a good date answer? Not fixed by the ×1.5 margin (26 Nov): it is the only date place within 8.9 km.
- Check the Lisi Lake path lighting with a second source (lit in the evening: from a Google summary, read by Luka on 26 Nov, one source, not verified on site; so not in places.json yet).
- Retest (22 Nov): from Saburtalo with Skip (taxi, 7 km) no main pick was within walking distance. Decide: a smaller Skip distance, or ask the transport before the first answer.
- One Gemini call hung for 35 min in the retest (after a timeout). Check the timeout in lib/ai.ts (AbortSignal.any + AbortSignal.timeout) and add a hard limit per answer.
- Check the Gemini free limits (requests and tokens).
- In Georgian chat, when the code uses its own top place, the card has no "why" text. Fix this.
- Pins: all 60 checked against OpenStreetMap on 15 Nov and look right. Optional: a second check on Google Maps.
- Accept the AI's pick only if it is in the code's top 5? Measure first.
- Step 1b (new branch): when the user asks for sockets, Wi-Fi, laptop-friendly or food, the AI uses these facts. Prefer "yes" places. Never remove "unknown" places. Never say "has sockets" for an unknown place; say "I am not sure". Our own default ranking still ignores them. After this step, results of some of the 15 requests may change; that is allowed.
- Mobile app (idea from Guja: React Native with Expo). Decide after this week. First ask Guja why: web app, PWA (web app on the home screen) and a real app are different choices. Expo can send code and screen updates over the air without store review; new phone features or an Expo update need a new store build. Check store costs and rules before deciding (Apple about $99 per year, Google Play one-time about $25, stores take 15 to 30% of payments). Keep the logic in plain TypeScript files in lib/ so it can be reused.
- Photo idea: a vision AI checks place photos for sockets. It can only prove "yes", never "no". Check Google's photo terms first. Test it on the 3 known "yes" places before trusting it. Another idea: ask visitors "Does this place have sockets?".
