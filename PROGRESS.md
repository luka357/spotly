# Spotly — progress log

Newest entry at the top.

## 2026-12-12 — Good to know as a practical tip: step 1 of 4 done (branch `feature/goodtoknow-rules`, not merged)
Stopped here because this Mac goes back to its owner. Pick up on this branch.

**Why (8 Dec):** a check of the 15 real requests (`scripts/check-prices-times.ts`, lite models, Friday 20:30) found
no wrong price or time in any "why", but goodToKnow broke lines 448–449 of the prompt in `lib/ai.ts`. It was filled in
9 of 15 answers and copied cons word for word: money (See360 "100 lari", Stamba "not cheap"), service, wheelchair access.
Reasons: the AI sees every con labeled as a downside, the schema requires the field, the "don't count" list is easy to
skip, and no code checks goodToKnow.

**Decided with Luka (8 Dec):** goodToKnow becomes one practical tip from the place's own data, filled on almost every
card. Booking is allowed, and "fills up fast" counts as a tip (come early or book). Never money (the card shows the
price), service, parking, cleaning, wheelchair access or quality complaints, unless the user asked.

**Done (step 1):** `lib/tips.ts` `tipFacts(place, { now, closesInMinutes, rainedInLast48h })`: practical cons (allow
list), "takes reservations", closing soon (the same 120 min the AI already gets), muddy path after rain. 42 of 60
places have a tip. `lib/tips.test.ts`: 9 tests, 179 in total pass. Not used by the AI yet.

**Next steps:**
- Step 2: add `tips: ...` to each place line (`describeCandidate`, `lib/ai.ts`); rewrite line 449: goodToKnow = one
  tip from "tips" only, in the user's language, "" only if there are none, never money.
- Step 3: a code check that empties goodToKnow if it talks about money, service, crowds, parking, cleaning or
  wheelchair access (English and Georgian words) and the user didn't. Booking words stay allowed. Numbers and times
  must be in that place's tips.
- Step 4: retest with `scripts/check-prices-times.ts` (about 15 lite calls). Goal: a tip on about 12 or more of 15
  cards, 0 bad ones. Then `npm test`, tick, merge.
- Add the Good to know rule to CLAUDE.md (Luka asked for it, 8 Dec).
- Open question: many cafes only get "takes reservations". Keep it, or drop it as filler?

**Known gap:** when our rules replace the AI's pick, the card has no goodToKnow, because only the AI writes the tip in
the user's language. Left as is for now (Luka, 8 Dec).

**Expo app research (29 Nov, read only, nothing built):**
- The API routes have no CORS or origin check. A native app in Expo Go can call the Vercel URL directly
  (CORS only applies in browsers).
- The server keeps no chat: the app must send the whole conversation, plus `shownIds`, `lastPickId`, `excludeIds`,
  `recentIds` (AsyncStorage), location (`expo-location`, memory only) and transport.
- When the Gemini daily limit is used up, `/api/chat` still returns 200 with the "used up today's free answers" text;
  `/api/speak` and `/api/transcribe` return 503.
- Voice: `expo-audio` (record with `RecordingPresets.HIGH_QUALITY` = m4a; play the WAV from `/api/speak`) and
  `expo-file-system` (`File.base64()`); both work in Expo Go. `expo-av` is deprecated. Live captions probably need a
  development build, so record first, then `/api/transcribe`.
- Plan in 4 steps: typed chat → pick cards → location and transport → voice. Decide first with Guja why an app and not
  a PWA (see PLAN-week "Later").

## 2026-11-26 — Lisi Lake: one honest downside
- `data/places.json`, `lisi-lake-green-zone` cons: added "Very quiet late at night; plan a taxi back". Source: from a Google summary, read by Luka on 26 Nov, one source, not verified on site
  (the summary cited Tripadvisor and other pages). English only, like every other con in the file.
- Not added: "the path is lit in the evening" (one source only). In PLAN-week "Later": check it with a second source.

## 2026-11-26 — The Zeche case: past ×2, the best fit near the closest place, and the real distance
- The case: "dinner date nice view", on foot, Didi Dighomi. Only LUZA is within 1.5 km, nothing for a dinner date within
  3 km, so the old last step took the single closest place: Zeche, 9.2 km, a lively hangout with no view (date score
  1 of 3), and no alternatives. Five date places with a view and food (score 14 vs 7) were only 2–4 km farther.
- `lib/reach.ts`: past ×2, everything up to the closest place's distance × `FAR_MARGIN` (1.5), best score first, same
  tie-breakers. Note: at this step all places fall in one distance band, so equal scores go by rating.
  This also runs for the AI's list when nothing open is within ×2, so the AI then sees more than one place.
- `lib/language.ts` `fartherLine`: the real distance, never "a bit farther". On foot it adds "so a taxi or a bus may
  be easier" / "ამიტომ ტაქსით ან ავტობუსით წასვლა ჯობია". Bus, taxi, car or Skip: only the distance.
- Margin chosen with a fake AI (fixed wishes, no AI calls): the 3 cases plus 12 saved requests from 5 points
  (Didi Dighomi, Dighomi, Saburtalo, Vera, Freedom Sq.) × foot / bus / Skip, 183 turns. 163 are the same for every
  margin (Saburtalo, Vera and Freedom never reach this step). The changes:

| Request (on foot) | Old | ×1.25 | ×1.5 (chosen) | ×2 |
|---|---|---|---|---|
| Zeche case, Didi Dighomi | Zeche 9.2 | Rolling Stone 11.0 | See360 12.8 | Rolling Stone 11.0 |
| Lisi Lake case (date, no food) | Lisi Lake 5.9 | Lisi Lake 5.9 | Lisi Lake 5.9 | CITYHIKERS 11.5 |
| Luza case, Dighomi | Lisi Lake 5.0 | Lisi Lake 5.0 | Lisi Lake 5.0 | CITYHIKERS 10.0 |
| Late drinks, Didi Dighomi | Beer Time 7.8 | ISHVI 8.7 | ISHVI 8.7 | ISHVI 8.7 |
| Warm café, Dighomi | Coffee Lab 6.6 (no alts) | Coffee Lab 6.6 | Lui Coffee 8.4 | Lui Coffee 8.4 |
| Quiet work, Dighomi | Coffee Lab 6.6 (no alts) | Coffee Lab 6.6 (1 alt) | Cafe Mziuri 8.3 | Cafe Mziuri 8.3 |

  ×1.5: always 2 alternatives at this step (the old code gave none). ×2 also fixes the Lisi Lake case, but sends
  people twice as far as the closest place; not chosen.
- Not fixed: the Lisi Lake case. A dark park at 5.9 km is the only date place within 8.9 km, so it stays (see Later).
- Dropped (26 Nov): the idea "after dark, a park doesn't count as a date place". "Dark" was my assumption, not data: Lisi Lake has goodInEvening true, and a source says its path is lit in the evening and good for a late walk, but it can feel isolated late at night, so people should plan a taxi back (from a Google summary, read by Luka on 26 Nov, one source, not verified on site).
- Tests: reach (best fit beyond the closest, tie-breakers), wording (foot / bus / Skip, Georgian), the Zeche case with
  real places. 170 tests pass.

## 2026-11-24 — Luza fix, option A: an activity counts only if the user said it
- `lib/said-activity.ts` (new): `saidActivity(text, activity)`. English words must START a word ("walk", not
  "sidewalk"); Georgian stems (Georgian or Latin letters) may sit inside a word, because Georgian verbs add letters
  before and after (ვი+თამაშ+ოთ, ბილიარდ+ზე). Look-alikes are taken out first: parking, walking distance, პარკინგ.
  Games words now include pool (only "play pool", "pool table"..., never "swimming pool"), ping pong, table tennis,
  foosball. Left out (not sure of the spelling people use): Georgian foosball, Latin-letter coffee (kava/yava),
  Latin-letter football.
- `lib/chat.ts`: before the final check, the AI's activity is dropped unless the user's own words in the
  conversation (or what Spotly heard) name it. Then the occasion applies again, and the final check widens
  (×1.5, ×2, then the closest fitting place) as before, with the "farther" line. Scoring and tie-breakers unchanged.
- `lib/ai.ts`: one prompt line, "Only write an activity if the user said it."
- Tests (fake AI, real places): the Luza case (Dighomi point, on foot, invented "games") → not LUZA, widened,
  "farther" line; "let's play billiards on a date" (and Georgian) → LUZA passes; Freedom Square → nothing changes;
  same input → same answer. One old test faked a "walk" the user never said: it now says it. 166 tests pass.
- Supabase (counts only, no messages printed): 48 friends' messages with text: 12 in Georgian letters, 0 in Latin-letter
  Georgian, 36 English. The list finds an activity word in 4 (coffee 3, walk 1). Misses can't be counted: the AI's
  activity isn't stored.
- Real AI (`scripts/activity-count.ts`, Dighomi on foot, 10 runs of 3 requests, about 70 lite calls):

| | old prompt and code | new prompt and code |
|---|---|---|
| AI invented an activity (answers that came back) | 8 of 27 | 3 of 25 |
| … "Cheap date idea" | 4 of 9 | 2 of 7 |
| … friends request | 4 of 9 | 0 of 9 |
| LUZA as the final date answer | **4 of 9** | **0 of 7** |

  The prompt line helps, but alone it isn't enough (still 3 inventions); the word check catches them. Dates now end
  at Lisi Lake Green Zone (about 5 km, with the "farther" line), as the old code did whenever the AI didn't invent
  "games". 8 answers were "busy" (both runs at once): not counted.

## 2026-11-23 — Retest extras: foot runs, variety test, objective checks (scripts only, no product code)
- Gemini limit checked first in AI Studio (Rate Limit, 1 day): lite models 0 of 500 used today. About 100 lite calls used.
- **Why new-freedom had 3 answers without a place:** all 3 were the AI asking (request 10 "is there an event soon?",
  and twice request 11, a message cut off halfway). No busy model, no error, not the filter.
- **Foot runs** (`scripts/before-after.ts <name> saburtalo|vera foot`, summary `scripts/foot-summary.ts`):

| | Saburtalo, Skip (22 Nov) | Saburtalo, on foot | Vera, on foot |
|---|---|---|---|
| got a place (of 45) | 44 | 45 | 42 |
| AI asked instead | 1 | 0 | 3 |
| real failures | 0 | 0 | 0 |
| main pick within 1.5 km | 0 | 33 | 42 |
| avg distance | 3.8 km | 0.9 km | 0.8 km |
| different main places | 14 | 6 | 13 |

  On foot from Saburtalo the other 12 picks are 2–2.4 km (the final check widened ×1.5/×2 for a date or a park walk:
  Mziuri Park, Cafe Mziuri, Le Marais de Mome), with the "farther" line. Saburtalo has few places, so the same few
  come back (Beer Time for 7 of 15 requests, Coffee Lab Kazbegi for 4).
- **Variety test** (`scripts/variety-test.ts`): one browser taps "Somewhere cozy" on 5 visits, each a new
  conversation that sends the last-5 memory, from Freedom Square. Old code (c8506d1): Beletage 4 times + 1 question
  = 3 repeats. New code: Beletage, Cafe Mziuri, Cafe Natra, Bistro Conili, Brasserie Buvette = 0 repeats.
- **1.7 vs 1.8 km for the old code** (`retest-distance.ts` vs `retest-compare.ts`): checked, only rounding. The
  real average is 1.75 km; one script rounds each pick first (1.752 → 1.8), the other doesn't (1.747 → 1.7).

## 2026-11-22 — What the Luza case taught us (investigation only, no code changed)
- Case: "cheap date idea", on foot, Sunday about 20:40, GPS in the north (Dighomi). Spotly picked The Billiard Club LUZA.
- The distance filter runs before the AI knows the occasion, so the pool can be too small: on foot in Dighomi only
  2 places are within 1.5 km (alagiori and Luza), both games places for friends/fun, none fits a date.
- The AI then added an activity the user never said (`activity: "games"`), and "a said activity beats the occasion"
  let a non-date place through the final check. Luza's tags (friends, fun) are correct: the data is not the problem.
- No area button can lead to Luza on foot (it is 7.4–12 km from every area point).
- Also from the saved retest runs (`scripts/retest-shares.ts`, no new AI calls): main picks within the limit
  old 98%, new 100%; open at the test time 100% in all groups. (A "same pick as the previous request" count was
  removed on 23 Nov: the retest ran 15 unrelated one-message conversations and never sent the last-5 memory, so it
  said nothing about variety. The real variety test is in the 23 Nov entry.)
- **Next week, first priority (not built yet):**
  1. If no place that fits the occasion is within reach, widen the distance before calling the AI.
  2. Ignore an activity the AI sets when the user didn't actually say it.

## 2026-11-22 — Week plan, step 9: retest
- Same 15 requests (Friday 20:30, cloudy 12°C, no events, lite models), 3 runs each, mixed in time:
  **old** = main before step 1 (c8506d1, run from a side folder); **new** = today's main, from **Freedom Square**
  and from **Saburtalo** (the area button, Kazbegi Ave), transport Skip (= taxi, 7 km), no recent places.
  Files: `data/eval/old-1..3.json`, `new-freedom-1..3.json`, `new-saburtalo-1..3.json`;
  compare: `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/retest-compare.ts old new-freedom new-saburtalo`.

| | old | new, Freedom Sq. | new, Saburtalo |
|---|---|---|---|
| got a place (of 45) | 44 | 42 | 44 |
| same main pick in all 3 runs (of 15) | 9 | 8 | 8 |
| different main places | 15 | 12 | 14 |
| main pick within 1.5 / 4 km | 21 / 43 | 21 / 42 | **0** / 21 |
| avg distance of the main pick | 1.8 km | 1.4 km | 3.8 km |
| avg seconds per answer (incl. retries) | 6.1 (15.3) | 5.7 (18.0) | 5.5 (16.4) |

- **Stable differences** (in all 3 runs): only 2 requests. "Cold out, a warm café": old and Freedom always Cafe
  Stamba, Saburtalo always Cafe Mziuri (2.0 km instead of ~5). Georgian "friends + event": old always Crossroads
  Bar, Saburtalo never (Fabrika / Wine Factory).
- **From Freedom Square the new code ≈ the old code**: the centre is where most places are, and with taxi
  (7 km) nearly every place is in reach. Only noise-level changes (Rike Park 2 of 3 for the park walk, 1.5 km
  closer on average).
- **From Saburtalo, the location barely matters with Skip/taxi**: 0 of 44 main picks within walking distance,
  half farther than 4 km (See360 5.8 km for a date, Crossroads 5.5 km for late drinks), although places like
  Coffee Lab Kazbegi are 0.2 km away. Distance is only a tie-breaker, and 7 km covers almost all of Tbilisi.
  This is a question for the next plan (not changed during the retest): a smaller Skip distance, or asking the
  transport before the first answer.
- The AI's own variation is as big as the code's effect: 6–7 of 15 requests change between identical runs in
  every group. The vague Georgian requests (10, 11, 15) change most.
- Speed: no difference (5.5–6.1 s per answer). Google was busy: 23 of 135 requests needed a retry.
- Found on the way: in the first try one AI call never came back (35 min, after a model timed out). The retest
  script now has a 60 s watchdog (it never fired in the real runs). The app itself has no such guard: a friend
  would wait until Vercel stops the request at 60 s. Not fixed (no code changes during the retest): see PLAN Later.

## 2026-11-22 — Week plan, step 7: transport buttons
- Once Spotly knows where (GPS or an area), the picker asks "<Near you / area>. How will you go?" with one tap:
  On foot · Bus · Taxi · My car, and a quieter Skip. Then the pill shows e.g. "Near you · On foot" with the ×
  (which forgets both). Same look and place as the location pill; on Home the row is swipeable like the areas.
- The choice lives in page memory with the point (`components/where.ts`, `transportNow()`); not answered or Skip
  → the server uses the taxi distance. The server reads it with `readTransport()`; the limits stay in
  `lib/transport.ts` (foot 1.5, bus 4, taxi 7, car 10 km). Not logged, not stored.
- Tested by hand (localhost, `?notrack=1`): area → transport row → "Saburtalo · On foot"; Skip → "Near you";
  Bus → the chat request carried `transport: "bus"` and the point; after the answer neither the point nor the
  transport was in localStorage or sessionStorage. Home fits without scrolling with the row open (4 phone sizes).
- Tests: 156 pass (1 new: each button gives its limit, Skip = taxi). Type check, lint, build pass.

## 2026-11-22 — Week plan, step 8: variety
- The browser remembers the last `RECENT_MAX` = 5 main places it was shown (`lib/recent-picks.ts`, localStorage
  `spotly-recent`, place ids only) and sends them with each message as `recentIds`. Independent of `?notrack=1`.
- `lib/chat.ts`: those places are left out of the AI's candidates (if anything else is left) and out of the final
  pick and alternatives, **unless nothing else fits** (then they're used again). Not skipped: the place on screen
  now (`lastPickId`: they may be asking about it) and a place the user names in their message ("back to ...").
  "Show another" still counts them as left (`noMoreLeft` is counted before the variety step).
- Privacy: not stored on the server, not in `describeTurn()`, so never in the usage notes or Supabase.
  Blocked storage (private mode): an empty list, Spotly works as before.
- Tested by hand (localhost, `?notrack=1`): "First date, nice view" twice → See360, then Tiffany; the second
  request carried `["see360-restaurant"]`.
- Tests: 155 pass (8 new: skipped and hidden from the AI; used again when nothing else fits; on-screen and named
  places stay; no list = same pick; only the last 5, newest last; works without localStorage). Type check, lint,
  build pass.

## 2026-11-22 — Week plan, step 6: location input
- A "Use my location" pill: on Home it's the first suggestion chip, in the chat it sits above the input. Nothing is
  asked when the page opens. GPS first (`GPS_TIMEOUT_MS` = 8000); denied, slow/failing, or more than
  `MAX_KM_FROM_CENTER` = 25 km from Freedom Square → a short line ("Location is off / Couldn't find you / You seem
  to be outside Tbilisi. Pick your area:") and 6 area buttons. Chosen → "Near you" (or the area name) with an ×.
- Areas (`START_AREAS` in `lib/location.ts`, each point checked on OpenStreetMap): Old Town (Gorgasali Square),
  Rustaveli (Freedom Square), Vera (Vasil Barnov St), Vake (Chavchavadze Ave), Saburtalo (Kazbegi Ave),
  Marjanishvili (Marjanishvili Square). (`lib/areas.ts` is a different, older file: which area a PLACE is in.)
- **Privacy:** the point lives in page memory only (`components/where.ts`, a variable, kept from Home to the chat,
  gone on reload). Not in localStorage, not in sessionStorage (the saved chat doesn't include it), no `data-track`.
  The server checks it (`readFrom()`: numbers, in Tbilisi), uses it for that answer and forgets it: it's not in
  `describeTurn()`, so it never reaches the usage notes or Supabase.
- No transport choice yet (step 7): with a location the taxi limit (7 km) is used.
- Phones: Home still fits on one screen (checked 390×844, 375×667, 375×553, 320×568): phones now show 4 chips next
  to the pill (3 on very short screens), and fewer while the area buttons are open; the area buttons are one
  swipeable row.
- Tested by hand in Chrome (localhost, the GPS answer faked in the page): allowed → "Near you", the point goes with
  the chat request and is in neither storage; denied → areas; slow → areas after 8.1 s; Kutaisi → "outside
  Tbilisi"; an area button → its name with ×; × → back to "Use my location". Real GPS on a phone: not tested yet.
- Tests: 147 pass (3 new). Type check, lint and build pass.

## 2026-11-19 — Distance bands follow the transport limit
- The tie-breaker's distance band is no longer a fixed 0.5 km: band = the limit really used ÷ `BANDS_PER_LIMIT` (3),
  so foot 0.5 km, bus ~1.33, taxi ~2.33, car ~3.33 km. Widened → the widened limit; Skip → taxi.
- Closer-first moved into `withinReach()` (`lib/reach.ts`), the only place that knows which limit was used;
  `compareTies()` gets the band from there. `rankPlaces()` alone orders ties by rating only. The rest of the order
  is unchanged (band, then rating with more than 50 reviews, then 50 or fewer by id, then id).
- Date wish from Freedom Square: foot unchanged; taxi now puts Oxygen Bar and Rolling Stone (★4.7, 1.2–1.3 km)
  before Tiffany (★4.7, 0.9 km) and 144 Stairs (★4.6, 0.7 km): a taxi user doesn't care about 400 m.
- Tests: 144 pass (foot 0.5 km bands; a better rated place 0.4 km farther wins by taxi, not on foot; widened bands;
  same order every time). Type check, lint and build pass.

## 2026-11-19 — Week plan, step 5: tie-breakers
- **The rating left the score completely**: the score now only measures fit (occasion, vibe, view, food, weather,
  evening, event, budget). Layer 1 (the filters) and the distance filter are unchanged.
- Places that fit equally well are ordered by `compareTies()` in `lib/rules.ts`: closer first, in bands of
  `DISTANCE_BAND_KM` = 0.5 km (only with a location); in the same band, places with more than
  `MIN_REVIEWS_FOR_RATING` = 50 reviews, highest rating first; then places with 50 or fewer, by id (never ranked
  by rating, never removed); last the id, so the same input always gives the same order.
- Both uses of `rankPlaces()` (the shortlist before the AI and the final check) follow it: `Conditions.from` comes
  from `reach` in `lib/chat.ts`.
- **The order before the AI changed on purpose.** Before the AI, Spotly doesn't know the wishes yet, so the
  shortlist is the same for every request: **all 15 test requests** get a new shortlist order (no location yet).
  It has the same 51 places (Friday 20:30); only 6 of 51 keep their position. Before, the rating counted for
  every place, so a 4.9 could pass a better-fitting 4.5; now fit decides first.
- With hand-made wishes (no AI): "Quiet spot to work" unchanged with and without a location; "First date, nice
  view" and "Something fun with friends" change below the top 2 when Freedom Square is the location (closer
  places move up, e.g. Cloud 9 and Dedaena Bar before Terrace Bar).
- Tests: 141 pass (6 new). Type check, lint and build pass.

**Next step**
- Step 6: location input (GPS first, area buttons as a fallback; never stored).

## 2026-11-19 — Week plan, step 4: "not too far" in layer 1
- `lib/reach.ts`: `withinReach(ranked, reach)` keeps the places within the transport limit (lib/transport.ts),
  in the same order. Nothing left → ×1.5, then ×2, then the closest one. It only gets places that already passed
  every other must-have (open, weather, budget, not shown), so it never skips one of them to find a closer place.
- `lib/chat.ts`: used twice: on the AI's candidates (it never sees places beyond the limit), and in `checkPick`
  once the AI's wishes are known (budget...), so "only pricey places nearby" widens to a cheap one farther away.
  `TurnInput.reach` is optional: **no location = no filter, exactly as before** (the request to Gemini is the
  same, character for character, for all 15 test requests).
- Widened → `pick.farther`, our own line, never the AI's: "Nothing that close; this one is a bit farther (about
  2.1 km in a straight line)." / Georgian. Both in `fartherLine()` in `lib/language.ts`. Shown and read aloud
  after the reply. The AI prompt is unchanged: the AI doesn't know about the widening.
- Tests: 135 pass (9 new: beyond the limit removed; ×1.5 / ×2 / closest; no location = no filter; Skip = taxi;
  the line in both languages; closed, pricey and already shown places stay out when widened).

**Next step**
- Step 5: tie-breakers (closer first, then rating with enough reviews). Step 6 brings the location (GPS / areas).

## 2026-11-19 — Week plan, step 3: transport table
- `lib/transport.ts`: `MAX_KM` = foot 1.5, bus 4, taxi 7, car 10 km (straight line, first guesses: change them only
  there). `maxKmFor(transport)`: Skip / no answer = taxi. `readTransport(raw)` lets only these 4 in from the browser.
- Not used anywhere yet. Tests: 126 pass (3 new). Type check and lint pass.

## 2026-11-19 — Week plan, step 2: distance helper
- `lib/distance.ts`: `distanceKm(a, b)`, the straight-line distance between two points in km (haversine,
  the Earth as a ball). Not used anywhere yet: ranking is unchanged.
- Tests (`lib/distance.test.ts`), against the exact Vincenty distance (WGS84, what map tools use), 2% allowed:
  Fabrika → Dedaena Bar 0.941 km (real 0.940, +0.12%), Rike Park → Vake Park 5.365 km (real 5.377, −0.23%),
  Tbilisi Sea → Turtle Lake 9.102 km (real 9.101, +0.01%). Same point = 0; swapped points = the same result.
- Tests: 123 pass. Type check and lint pass.

**Next step**
- Step 3: transport table (foot 1.5 km, bus 4 km, taxi 7 km, car 10 km). Then step 4: distance filter in layer 1.

## 2026-11-18 — "What people say" on the right (wide screens)
- Wide screens: "What people say" moved to the right column, under Directions / "Show other places", so the two
  columns end at about the same height. Phones: unchanged (inside the card, above Directions).
  Checked in the browser: wide window (closed and opened) and 390 px.

## 2026-11-18 — Week plan, step 1: benefits on the card
- New optional field `outlets` ("yes" | "no" | "unknown") on 13 places (the 12 work places + Cafe Stamba):
  yes = Coffee Lab Kazbegi, Caffeine by WorkIn, Cafe Stamba (web search, 16 Nov); the other 10 = unknown.
- `lib/benefits.ts`: at most 3 labels from data we already had: "Wi-Fi" (amenities: free wi-fi / wifi / wi-fi,
  18 places), "Sockets" (outlets = yes, 3 places), "Food" (offers: food, 17 places). "no" and "unknown" show
  nothing; a place with none gets no row. The card shows them as outlined chips under the tags.
- Card info only: ranking, scores, the AI prompt and guardrails are untouched. Checked: the exact request body that
  would go to Gemini is the same, character for character, with and without the change, for all 15 test requests.
- `scripts/before-after.ts step1` (a run can now have its own name; a saved run is never overwritten):
  7 of 15 main picks are the same as "before", 7 differ, 1 failed (model busy). Since the AI's input didn't change,
  that is the AI answering differently from run to run, not this step. For step 9: one run each isn't a fair
  before/after comparison.
- Tests: 120 pass (3 new). Type check and lint pass.
- `npm run build` ended with exit code 1 because of two security advisories for Next.js 16.2.0–16.4.4
  (GHSA-mfr8-8qww-v76h, GHSA-vc7v-qv4w-wrv8: cache leaks in `'use cache'`; first fixed in 16.4.5). Luka said yes:
  Next.js updated 16.4.3 → 16.4.6 (only `next` and its own @next/* parts; eslint-config-next stays 16.4.3, the
  advisory doesn't name it). Build passes again (exit code 0).

**Next step**
- Step 2: distance helper (haversine) with 3 known pairs.

## 2026-11-16 — Week plan, step 0: the "before" result
- `PLAN-week.md` (this week's plan: new decision logic) is now in the project.
- `scripts/before-after.ts` runs the 15 real first messages from the friends' notes (9 Home chips, 6 friends' own
  words; "მოიცა" and "hello hello..." left out) with a fixed Friday 20:30, cloudy 12 °C, no events, and a fixed
  location (Freedom Square), and saves what Spotly showed to `data/eval/before.json` (or `after.json` in step 9).
  Lite models only: it refuses to run without `GEMINI_MODELS=...lite...`.
- Before result: 14 of 15 got a place, 1 got a question back (the garbled voice message about an event).
  Distance from Freedom Square (the current code doesn't use location): 1.3 km on average, at most 2.2 km.
  BNKR came up twice (work, warm café), See360 twice (both view dates), Fabrika twice, Beletage twice.
  "sherloki" (not one of our places): says it doesn't know it and suggests Crossroads Bar.
- 13 answers by gemini-3.1-flash-lite, 2 by 3.5-flash-lite (it was busy: HTTP 503 four times).

**Next step**
- Step 1: clean yes/no tags (food, Wi-Fi, outlets) for the 12 work places and the cafes.

## 2026-11-15 — Who comes back
- Every browser now gets a second random ID (`browserId()` in `lib/track.ts`, saved in localStorage, so it stays
  after the tab closes). It's sent with every usage note and saved as `data.browser`. Still no name, IP or device details.
- New queries 4 and 5 in `scripts/usage-queries.sql`: one row per browser (days, visits, messages, first/last time),
  and one line: how many browsers, how many came back on another day.
- `friends_activity` view: new `browser` column at the end (re-run `scripts/usage-view.sql` in Supabase).
- Limits: phone + laptop = 2; private mode, cleared data, or an iPhone unused for 7 days = a "new" browser.
  Only visits from today on can be linked.

## 2026-11-11 — Voice hears better; Home always starts a new chat

**Done (from Luka's phone test)**
- Voice cut off mid-sentence ("...წასვლა სადმე, რომ" in the usage notes): the recorder measured "the room's noise"
  as the loudest moment of the first 0.3 s, so starting to talk right after the tap set the bar so high that normal
  talking counted as quiet. Now: the quietest moment, and the bar is capped. The pause that means "I'm done" is
  2 s instead of 1.5 s (recorder and live captions).
- Words heard wrong: the transcription (`/api/transcribe`) now tells Gemini what the talk is about (where to go in
  Tbilisi), gives it our 60 place names, says never to finish or reword the sentence, temperature 0.
- Back to Home, then the talk button, brought back the OLD chat and place: Next.js 16 (`cacheComponents`) keeps a page
  you leave alive, hidden. `components/FreshChat.tsx` keys the chat on `useRouter().bfcacheId`: a link or button
  starts a new chat, the browser's back button still brings the last one back. Checked in the browser.
- Tests: 116 pass. Build passes.
- Luka tried voice again on the phone: it heard everything much better.
- Phones: Directions under the card, the whole width; "Show other places" (was "Show another") under the
  alternatives, the whole width. Plural on purpose: it changes the main pick and the alternatives, not just those two.
  Wide screens: both stay inside the card. Checked at 390 px and on a wide window.
- At 1 a.m. Luka saw no alternatives and no button on desktop: only one bar fit and was open, and the note saying
  so sat under the card, out of sight. The note now takes the button's place (under Directions).

**Next step**
- Luka: try voice on the iPhone again. If a word is still wrong, note what you said and what showed up
  (the usage notes keep what Spotly heard).
- Then PLAN.md section 7: My places.

## 2026-11-10 — Events at our places

**Done**
- No free events API exists for Tbilisi (yolo.ge, tkt.ge, biletebi.ge and the places' Instagram are pages, not APIs;
  the only API is paid). yolo.ge lists most events with the venue and an exact schedule, and its robots.txt allows reading.
- `scripts/collect-events.ts` (run by hand, ~weekly): reads yolo.ge's listing pages one by one, a second apart, keeps only
  events whose venue is one of our places (`VENUES`, exact names), reads the date, start time and price from each
  event's own page, writes `data/events.json` (next 14 days). First run: 7 events (Dedaena Bar jam sessions every
  Tuesday and Nino Katamadze on 15.11, Crossroads Bar open mic on Thursdays, a play at Wine Factory N1).
- `lib/events.ts`: an event counts "today" until 2 hours after it starts. `preferences.wantsEvent` (the AI sets it for
  "anything going on", live music, a concert, "ივენთი"...) gives places with an event today +8 points.
- The AI sees "EVENT TODAY: 22:00 Jam Session (Concerts, 20 ₾)" on those places, names the event, time and price in
  "why", keeps names as written, prefers music or a party over a play for a night out with friends, and says plainly
  when none of our places has one (never "look elsewhere", never an invented event).
- The card shows "On today: 22:00 · Jam Session · 20 ₾" with "Details and tickets" (the yolo.ge page). The usage
  notes log the event shown and taps on that link (`scripts/usage-view.sql`: run it again in Supabase).
- Eval: 3 new event cases pass on the lite models; no event-related failures in the full run.
- Tests: 115 pass.

**Next step**
- Run `scripts/collect-events.ts` again around 2026-11-17. Fabrika and Zeche post most events only on Instagram:
  a second source for them is still open.

## 2026-11-10 — Bad answers found by a script

**Done**
- `scripts/check-visits.ts` reads the friends' notes from Supabase and lists bad answers, grouped by problem
  (checks in `lib/visit-checks.ts`, 9 tests). Run:
  `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --env-file=.env.local scripts/check-visits.ts [2026-11-10]`
- Checks: answered in the other language; reply names another place; English reply doesn't name the pick (Georgian
  replies write names in Georgian letters, so not checked; only since the rule came in on 2026-11-08 evening);
  a closed place shown (by today's hours); our "sorry" texts; a card after a "listening" line; "Show another"
  bringing back the same place; slower than 15 s; a model hitting its daily limit.
- First run over all 28 answers: one real problem, the Cafe Madeleine line (fixed on 2026-11-09).
- Found on the way: a name made only of common words ("Mtatsminda Park") never counted as named, in the live
  wrong-name check too. Now the whole name counts.
- Tests: 110 pass.

## 2026-11-10 — Opening hours re-checked

**Done**
- All 60 places re-checked on Google Maps (the Claude browser extension read each place's hours table).
  58 matched what we collected on 2026-10-31. Two changed, now fixed in `data/places.json`:
  - Coffeeshop Company Garden: Sunday now opens 08:30 (was 10:00).
  - Process Craft Beer Bar: every day 16:00–02:00 (was 18:00–03:00).
- Tbilisi Sea has no hours on Maps (open area), stays `null`.
- How to repeat it: open each `mapsUrl` with `?hl=en`, read the rows of the hours table (some places hide it behind
  "See more hours"; the first 7 rows are the main hours). Coordinate-only links don't open the place: search
  "name + address" instead.

## 2026-11-10 — More free answers a day

**Done**
- Real free limits, from AI Studio → Rate limit (Luka's key): flash models 20 a day each, lite models 500 a day each,
  voices 10 a day each. So chat can't really run out (2 × 500 lite), but voice answers can (it was 2 × 10 = 20 a day).
- Voice: 4 models now (+ `gemini-3.1-flash-tts-preview`, `gemini-2.5-flash-preview-tts`) = 40 spoken answers a day.
  These two return raw sound (PCM); `pcmToWav` adds the WAV header (checked: plays as speech, 24 kHz mono).
- Chat: + `gemini-3-flash-preview` (its own 20 a day of the better model).
- Our own tests no longer eat the friends' flash answers: `GEMINI_MODELS=` lite models only (eval script note).
- Tests: 101 pass.

## 2026-11-09 — Why the wrong name, faster answers, model and seconds in the notes

**Done**
- Why "Cafe Madeleine" sat above the Cafe Mziuri card: Gemini writes the answer's fields in the schema's order, and
  `reply` came after `alternatives` (Madeleine was alternative 1). So the reply was written right after the
  alternatives and named one. Since 2026-11-08 the reply must name the place, which made this possible. Now `reply`
  comes right after `mainPick`, and the check (reply or "why" names another place → next model; still wrong → our own
  line) stays as a net.
- Slow answers (26-34 s): traced locally, two models ran out of time (15 s each), the third answered in 2 s.
  1. `thinkingLevel: "low"` (works on all five models, "minimal" doesn't): a normal answer 8 s → 6 s.
  2. No waiting for a slow model: after 8 s without an answer the next model starts too (2 at most), first good answer
     wins, the other is stopped ("not needed"). Tested with a fake Gemini: a stuck first model → answer in 8.1 s.
- Usage notes: every turn now has `seconds`, `model` and `tries` ("gemini-3.5-flash busy 15.0s, ..."). The view
  `friends_activity` has 3 new columns: Luka runs `scripts/usage-view.sql` once more.
- Tests: 100 pass. Eval: cheap date, drinks (ka), first date with a view all pass with the new order.
- Note: today's tests used up the daily limit of 3.5-flash and 3.8-flash; answers come from flash-lite until it resets.

**Next**
- PLAN.md section 7: events, my places, history of places (after the friends' tests).

## 2026-11-09 — The reply names the card's place

**Done**
- From the usage notes (16:15): "A budget date? Cafe Madeleine works." above the Cafe Mziuri card. The AI mixed up the
  two in its own answer; nothing checked the reply line.
- `replyNamesOtherPlace` (`lib/language.ts`): the reply clearly names another place from the list (every distinctive
  word of its name; "cafe", "bar", parts of town like "Vake" don't count) and not the main pick. Then the next model
  tries (`lib/ai.ts`); if the final reply is still wrong, or our rules swapped the main pick, a plain "Try X." /
  "სცადე X." with the right name (`lib/chat.ts`).
- Checked on every real reply so far (27): only that one is caught. Tests: 100 pass.
- Also seen: chip answers took 26-34 s today (8 s yesterday). No server logs here to say why; worth noting the model
  and time in the usage notes.

## 2026-11-09 — Georgian with English words stays Georgian

**Done**
- Luka: people mix ("მინდა რამე chill ადგილი, vibe-ით, date-ზე"). Spotly should answer in the main language.
- `isMainlyGeorgian` (`lib/language.ts`): counts words; a word with any Georgian letter ("date-ზე") is Georgian;
  Georgian wins unless the Latin words are more than twice as many. Before, one Georgian letter anywhere meant Georgian,
  so "Where can I get good ხაჭაპური tonight?" got a Georgian answer. Used for the prompt, the wrong-language retry,
  Spotly's own texts and the mic's language.
- Prompt: a mixed message gets a note (slang and names don't change the language). Transcribing keeps English words
  in English letters.
- Tests: 99 pass (new: mixed messages). Eval: Georgian with slang → Georgian; English with ხაჭაპური → English.

## 2026-11-09 — Live words and the right language

**Done**
- Luka wanted the words to show while talking again (the first voice message only showed "Listening...").
- Now the captions start with a guess (Georgian if the phone or browser lists Georgian, otherwise English) and show
  the words live, while a recording runs next to them (`recordAlongside` in `components/voice.ts`). When the user is
  done, Gemini writes the recording down in the right language; if Gemini can't (limit, error), the captions' words go.
- Phones that can't share the mic between the two: the captions fail, and the chat records only (Gemini listens), as before.
- To check on Luka's phones: English and Georgian as the first voice message, on iPhone and Android.

## 2026-11-09 — The mic finds the language by itself

**Done**
- Luka: tapping the mic on Home opened the chat listening in Georgian, so English speech was misheard and he had to
  switch ქა/EN and say it again. The browser's live captions can't guess a language, Gemini can.
- Now: the first voice message of a chat is recorded and Gemini writes it down in whatever language it was. After that
  the live captions listen in the language of the last message (typed or said). If they catch nothing, or Spotly can't
  make a request of what they caught, the next voice message goes to Gemini again. The ქა/EN button is gone.
- Cost: one extra Gemini call per chat that starts with voice (plus one after a misheard switch).

## 2026-11-09 — Honest when the pick misses a wish

**Done**
- From the usage notes: at 02:25 "First date, nice view" got Lui Coffee with no word about the view. Strong wind
  (gusts ~86 km/h) had rightly left out the terraces and rooftops, but the AI didn't know about the wind and didn't say it.
- The weather text for the AI now says "strong wind: terraces, rooftops and other outdoor places are left out".
- New prompt rule "a wish the pick doesn't have": say so plainly with the real reason, then why this place anyway, from
  its facts ("...but Lui Coffee is open all night, a quiet place to talk").
- Eval: "view date at 02:25" in English and Georgian (windy night), both pass; older view and rain cases still pass.


**Done**
- README rewritten for GitHub: what Spotly does, real screenshots (`docs/screenshots/`), how it works
  (rules first, AI second), guardrails, stack, how to run, tests, an honest note that it was built with AI coding tools.
- `.env.example` added (and allowed in `.gitignore`); `.env.local` stays ignored.
- `docs/`: MVP doc, pitch, Georgian presentation with speaker notes, LinkedIn carousel (8 slides) and post text.
- Checked before going public: no keys in the files or the git history; 98 tests pass.

**Next step**
- Make the repo public on GitHub, push, post on LinkedIn with the carousel.

## 2026-11-08 — "Back to ..." and replies that answer the user

**Done**
- Friends' evening (18:51–18:57, 3 visits): one got Fabrika, tapped "Show another" (Wine Factory), then typed
  "fabrika" to get it back. Almost every reply was the same "Check this out." / "Here it is."
- "Back to <place>" above the card whenever a new pick replaced one: brings back the earlier card as it was
  (alternatives, "after this"), with no AI call; Spotly says "Sure, back to Fabrika." Back and forth works; it
  survives a reload. Tap noted as `back`.
- The reply line now picks up what the user said and names the pick ("Fun with friends? Fabrika.",
  "A first date with a view? See360, then."); generic lines are banned in the prompt. Eval: two new general
  checks (names the place, no generic line). Ran 6 cases on real Gemini, all good after fixing the check itself
  (a Georgian reply may write the name in Georgian letters). Stopped there: 3 of 5 models had hit their daily limit.
- "Back to ..." moved out of the card's scroll box: its round corner cut the button.
- The cat on phones too: a sill along the bottom of the phone view, the cat smaller on its left end (never over
  the windows the dot checks); the line under the scene sits on the sill, below the cat.
- Home scrolled on laptops with a low window (needed ~648 px; a 1366×768 screen leaves ~625). New `low:` variant
  (wide and under 700 px tall): less empty space, a slightly smaller headline. Measured in frames of many sizes:
  no scroll from 1280×580 to 1536×730, phones unchanged.
- Luka's iPhone screenshots (Safari, larger page zoom): the whole pick slid left, title and buttons cut, an empty
  strip on the right. Cause: an "Also worth a look" card with a long name was wider than the screen (a grid item
  grows to its text), so the card's box could scroll sideways and swiping photos carried on into it. Fixed: those
  cards shrink and cut the name with "...", and the box never scrolls sideways. Checked at 314 px wide.
- Phones (Luka): the map is taller (92 → 140 px), easier to see where the place is at a glance. "Show another"
  broke into two lines on a narrow card: below a 352 px card it says just "Another" (a container query, so it
  follows the card, not the screen). Checked at 314 px ("Another") and 393 px ("Show another").
- Usage notes: Luka's own two iPhone visits (20:50–21:10, 18 rows) deleted with his OK; 83 friends' rows left.
  New `scripts/usage-view.sql`: a view `friends_activity` (Tbilisi time, the action in words, what they said,
  Spotly's reply, the place) for the Table Editor. `security_invoker` + no API access, so it stays private.

## 2026-11-08 — Big screens: animations with "less motion" on, the real TV tower, the whole window

**Done**
- Luka's PC (Windows, Chrome, 1920 px): the logo's dot and the waiting scene looked dead. Cause: Windows' "Animation
  effects" were off, so the browser asks for less motion (`prefers-reduced-motion`), and we switched off EVERY
  animation; the hopping dot and the pin then sat in a corner. Now with less motion: nothing moves or bounces, but
  things still fade in, lights blink, the windows Spotly checks light up one by one, the pin stands on the chosen window.
- The TV tower redrawn from photos (a friend: "needs polishing"): one upright shaft, short splayed feet, two long
  slanted legs leaning in to the round pod, the square platform, cables, then the mast with a ring and the antenna.
- Bigger screens show the whole balcony window (it used to be cut at the sides on tall boxes: the plant, the tea);
  the space around it is the room's wall. Phones unchanged.
- The card's info line never ends in a lone "·" when it wraps.
- Checked: the content is already 1200 px wide on big screens; kept (wider makes the photo taller than the screen).
- Luka: the glowing strip next to the tower (the funicular station) removed. The "found" lean-in spilled the city
  past the window onto the wall on tall boxes; the view is now clipped to the picture.
- A black cat lies on the left of the sill (Luka's idea): paws stretched out side by side, tail over the edge.
  Slow and calm: breathes, head sways, blinks, an ear twitches, the tail swings. Window light catches its top edges
  so it shows at night. With less motion on, it lies still (it still blinks).
- The cat doesn't always stare at you (Luka): a slow 24 s routine. It looks at you, turns to look out of the
  window, then lowers its head, shuts its eyes and rubs a front paw over its ear a few times, and later glances
  the other way. Checked frame by frame (animations paused at set times in Chrome).

## 2026-11-08 — Honest note for bad recent reviews, usage notes for friends' tests

**Done**
- Padel Academy of Georgia stays (Luka), but its card always shows "Recent reviews: mostly about booking problems
  and unfriendly administration." New optional field `recentReviews` in `places.json` (only from the reviews).
  The AI sees it too, doesn't repeat it in "Good to know", and never praises what those reviews complain about.

- No login yet (it would stop friends at the door). Instead, usage notes in Supabase (free, Luka's account):
  every turn (what they said, voice or typed, reply, question, main + alternatives, "after"), page opens and taps on
  Directions, the map, alternatives, "What people say", Google reviews, "After this", Home chips and the talk button.
  Saved after the answer is sent (`after()`), so nobody waits; errors never break Spotly. Only the live site writes.
  Tested locally (curl + Chrome), test rows deleted. No notice on the site (Luka); he tells friends himself.
- Luka's own tests stay out: open the site once with `?notrack=1` and that browser is never noted (`?notrack=0` undoes it).

- First real use (a friend, by voice): "მოიცა" (wait) got "I'm listening" AND a wine bar, then a second nudge. Fixed:
  - Not a request yet ("wait", "hmm", "მოიცა", just "hi"): no place, a short "I'm listening" line, and in a voice
    chat the mic opens again. Our word list catches the usual ones without an AI call (`isNotARequestYet`);
    the AI's new `listening` field catches the rest ("ერთი წამით, ვფიქრობ").
  - One nudge or question per conversation: once Spotly has asked anything, no more nudges.
  - 4 tests, 3 eval cases; all pass on real Gemini (one re-run after a Google timeout).

- More friends (14:30–14:51, 9 on phones): 6 of 8 chats started with a Home chip; one tapped Directions (144 Stairs);
  one tried the mic with "hello hello გამარჯობა" (the fix above worked: no place). Found a bug: back from Google
  Maps, the iPhone reloaded the page, the chat sent its first message again and showed a different place.
  - Fixed: the chat is remembered in the tab (`lib/chat-memory.ts`, sessionStorage). A reload brings back the same
    chat and place with no new AI call; Home forgets it (`<ForgetChat />`), so a chip there starts fresh.
    Checked in Chrome: reload → same place, one AI call in total.
  - A greeting ("hello hello გამარჯობა", "hey there spotly") gets one back: "გამარჯობა! მე Spotly ვარ. მითხარი…"
    (`notARequestYet`: "greeting" or "filler"; our text for a recording too, the AI greets back otherwise).

- The mystery desktop pairs (two "open"s in the same second) came ~20 s after every deploy: Vercel's screenshot
  robot, not Luka. Robots (headless browsers, bots, previews, no user agent) are no longer noted (`isRobot`).

**Next step**
- Send the link to friends, read `events` in Supabase after a few days. Then the presentation and the MVP.
  Re-check all hours.

## 2026-11-07 — Bigger logo, no preview pages, occasion scores, "After this", chips tried and removed

**Done**
- Letter spacing: logo 28px with 0.05em, place name 0.05em, Home headline 0.037em, body text 0.04em. Home still fits one
  phone screen (checked 320–430 px wide). Only at 320 px with the longest weather label does the logo touch the chip.
- Deleted the temporary `/preview` pages (`/preview`, `/preview/rules`, `/preview/scene`, `/preview/photos`), the photo
  save route and `PhotoReview`. `data/photo-choices.json` stays as the record of the chosen photos.

- Occasion scores 0–3 (`occasionScore`, `data/occasion-scores.json`): the kind's starting score + vibe/view. With no
  activity said, only the best-fitting places stay (`bestForOccasion`): a date → a calm cafe, restaurant or rooftop
  bar, not a park.
- What they want to do (`activity`: coffee, walk, games, sport) beats the occasion and its rules: a walk on a date →
  parks; board games on a date → board games.
- "Coffee, then a walk" (`after`): the main pick is a place with a park within 20 min on foot; our code finds the
  nearest one (`findAfterPlace`, `walkMinutes`), shows "After this: Mziuri Park · 4 min walk" under the card (walking
  directions on tap) and adds the line to the reply and the spoken answer. The AI never names that place.
- Facts from another place (a floor, a part of town) → the next model tries (`mixesUpFacts`). So does a "why" that's
  only a fragment. Empty alternative lines get a few words from the place's facts ("მშვიდი კაფე, ხედით").
  An AI alternative that takes the main spot shows "In short", not "Why this place".
- Eval: 22/25 on the first run; the 3 misses fixed and re-run: all pass. Google was slow today (timeouts, 503s).

- Van Goghi: date score 3 (Luka: art, feels special).
- Changeable options (chips above the card) built and tried, then removed (Luka: not for now, keep it light).
  It's in git history (`feature/refine-chips`) if we want it back.

- Two new places from Luka, collected from Google Maps with the Chrome extension: cafe Madeleine (calm Sololaki cafe,
  homemade cakes; "Wine" left out so it doesn't count as a drinks place) and GG Spot (beer, homemade cognac, khinkali,
  BBQ; kind bar). 60 places. 8 photos each for now. Internet Cafe (listening bar, Uznadze 54) is "Temporarily
  closed" on Google with no hours and no reason found online: not added until Luka knows it's open.

- Review of all 60 places against their own summaries: 5 places that serve food weren't marked HAS FOOD (Coffee Lab
  Kazbegi, Terrace Bar, Sky7, Rum Roof, Rolling Stone); every kind "bar" is now a drinks place (Cloud 9); score
  exceptions with reasons: Wine Factory date 2, Mtatsminda Park date 2, Dighomi Park relax 1.

- Luka: Stamba date 3, Le Marais stays 3.
- Card: "What people say" (closed by default): rating, 3 pros and 2 cons from the reviews in our own words, and
  "All reviews on Google Maps". Google's terms don't allow copying review texts, and the Places API needs a card.
- Real map: OpenStreetMap tiles (free, no key, no library) with our pin in the middle, darkened in the dark theme,
  "© OpenStreetMap" credit; tap still opens Google Maps.

**Next step**
- Luka decides on Padel Academy (recent bad reviews). Then the presentation and the MVP. Re-check all hours.

## 2026-11-06 — iPhone polish and two-way talk

**Done**
- Phones: Home fits one screen; the messages and the place card scroll inside. Locking the page (overflow hidden) was
  tried and removed: on phones it also kills pull-to-refresh. Input hints answer the random headline; chips are short.
- Voice on iPhone: a recording becomes text first (`/api/transcribe`) and sends as a normal message. No live words
  while speaking in Georgian there: Gemini Live gave none either, and got more words wrong.
- Georgian question with an English text in the answer → the next model tries (`answersInWrongLanguage`).
- Two-way talk: once you speak, Spotly reads its questions aloud and then opens the mic by itself, until there's a pick.
- Waiting scene: on phones it only unfolds while Spotly thinks (closer to the tower, no frame, small caption); no typing
  dots beside it. Soft edges tried and reverted: the rounded card looks cleaner.
- Moon/sun next to the time on Home; no dead "No more for now" button.
- Opening animation: the parts of Home rise in softly one after another, the logo's dot lands last (under 1 s, CSS).

- Dark mode: Device / Dark / Light, follows the device by default, no white flash on load (`ThemeToggle`, script in layout).

- AI prompt rewritten, measured with `scripts/eval-prompt.ts` (15 real requests, about 15 free requests per run): 4/15 before.
  Friend's tone ("შენ", no sales words), picks right away, a nudge for more instead of a question (max 1 question), closed
  places by name, closes-soon, areas named by the user, amenities (dogs, wi-fi, laptop), wants food = must serve food.
- Areas: every place has a part of town from its coordinates (`lib/areas.ts`, rough); a named area filters, nothing open
  there → the same wishes elsewhere. No area list or GPS yet.
- Reacting to a pick: the AI now knows what's on screen. "Food too" keeps the feel (`refine: add`); "something different"
  drops what was shown. Food + drinks includes restaurants. AI and rules see the same HAS FOOD / DRINKS PLACE facts.
- Open: the small models sometimes mix facts between places (18th floor for a 37th-floor bar).

- Occasion rules: each place has a `kind`; final occasions = marks ∩ `lib/occasions.ts` + `data/occasion-overrides.json`. Eval: 18/20.

**Next step**
- Luka shows the scene to the supervisor (keep or remove). Then changeable options (with the area as a chip), later GPS with a walking/driving range. Earlier note: the shorter
  conversation: chips up front, max 1 question, varied texts, changeable options.

**Open questions**
- Spoken answers come ~6 s after the text, and Gemini's voice limit is about 20 a day for everyone together.
- Re-check all hours before the demo.

## 2026-11-05 (late) — Live on Vercel; scene and Home chips

**Done**
- Live: https://spotly-bay.vercel.app (Vercel Hobby, every push to main redeploys). Checked on the live site: pages,
  Tbilisi time, weather, chat in Georgian and English, speech, photos, no console errors.
- Waiting scene: minimal view (only the real-shaped TV tower, softly lit white), morning/day/sunset/night from
  today's sunrise and sunset, all weathers; the card rises in. On phones it shows on top from the start.
- Home chips fit the moment: time, weekend, weather (`lib/suggestions.ts`).

**Next step**
- Luka tests on his iPhone (mic, sound, layout). Then the shorter conversation (chips up front, max 1 question,
  varied texts, changeable options).

**Open questions**
- Answers took 20-38 s on the live site when Google was busy. Look at the model order if it stays slow.
- `/preview` pages are still public: delete before showing it widely.

## 2026-11-05 — Voice (section 5) and free-tier fix

**Done** (branch `feature/voice`)
- Talk to Spotly: live captions in the browser (Web Speech API, words show while you talk, ქა/EN switch),
  sends by itself 1.5 s after you stop. Fallback when captions can't work: the recording goes to Gemini.
- Spotly answers aloud only when the user spoke, with Gemini TTS "Kore" in both languages (`/api/speak`);
  female browser voice for English if Gemini's voice limit is used up (never the Mac's joke voices). Mute works.
- Free tier: 5 chat models in a row, each with its own daily limit; a failing model rests 1 min; clear
  "today's free answers are used up" text; "Taking longer than usual..." after 8 s.
- Fixed: Home mic → chat said "I didn't hear anything" (React dev runs effects twice; now a quiet cancel).
- GitHub token expired; Luka made a new fine-grained token (Contents read/write, spotly only).

**Next step** (from Luka + supervisor Guja)
- Shorter, less boring conversation: preference chips up front, max 1 question, varied texts,
  "changeable options" (the understood preferences as chips you tap to change the pick).
- A themed waiting animation in the card area.

## 2026-11-05 (night) — Review, browser tests, voice research

**Done** (branch `feature/review-fixes`, merged)
- Code review of the whole project. Fixed: Spotly's own texts (busy, error, limits, nothing left) now in Georgian
  for Georgian chats (`spotlyText` in `lib/language.ts`); "wants food" also counts Google's "food" offering;
  `maxDuration = 60` on `/api/chat` (two 25 s model tries); a tapped alternative shows "In short", not "Why this place".
- Browser tests at phone width (390px iframe), real AI: Georgian drinks request → Zeche + KAOS Bar named in "why";
  alternative tap, "Show another" to the end, off-topic, work at 00:20 — all fine.
- Night check over all 58 places: from 02:30 until morning only 2–3 places are open (Lui Coffee, Weather Report).

**Voice research**
- Chrome on Luka's Mac has no Georgian voice (199 voices, none `ka`), so `speechSynthesis` can't read Georgian.
- `gemini-3.8-flash-lite-tts` speaks Georgian and works on our free key (~4.5 s for one sentence). Luka liked it.
  Endpoint: `POST v1beta/interactions` (not `generateContent`, that gives 404), returns WAV 24 kHz.
- Newer chat models exist on the key (`gemini-3.6/3.7/3.8-flash`); maybe a bigger daily limit than 3.5-flash.

**Next step** (agreed with Luka)
- `feature/voice`: mic → `MediaRecorder` → audio to `/api/chat`, Gemini hears it in the same call and returns
  what it heard; `/api/speak` reads the reply + "why" aloud with Gemini TTS; mute button works and is remembered;
  max 30 s recording; iPhone needs the audio unlocked on the tap. Then deploy to Vercel.

**Open questions**
- TTS free-tier limit unknown (check https://aistudio.google.com/rate-limit).
- Tbilisi Sea has no hours → never shown. Tennis club shows in rain ("indoor & outdoor" on Google).
- `wantsDrinks` drops restaurants ("wine with dinner on a date"): decide after AI scenario tests.

## 2026-11-04 — Hangout places, drinks, venues inside, strict hours

**Done** (branches `feature/hangouts`, `feature/strict-open`)
- Alternative tapped → photos start again at photo 1.
- 10 new walk-in hangouts (58 places now): Zeche, Fabrika, Wine Factory N1, Cafe Stamba, Dedaena Bar, Process,
  Beer Time, Crossroads, Vuokša, ISHVI. Collected with the Chrome extension; photos ranked by Gemini, chosen by Luka.
  Rule written in CLAUDE.md: walk-in places only, no ticketed clubs (Bassiani, KHIDI); events are a bonus.
- `offers` (Google "Offerings") and `spots` (venues inside big spaces). The card shows "Inside" chips; the AI
  names the one venue that fits best (checked against the list in code).
- `wantsDrinks`: "to drink" keeps only bars/pubs/wine places/spaces serving drinks (no more billiards), max 60 candidates.
- **Strict hours:** unknown hours → never suggested; closes within 60 min → skipped. Only code decides "open".
- Fabrika has no hours on Google; Luka: venues are open until at least midnight → `12:00–00:00`, with `hoursNote`.

**Next step**
- Re-check all places' hours and "closed" status on Google Maps right before the demo.
- Then section 5 (voice) or straight to section 6 (ship).

**Open questions**
- Events (`data/events.json` from Resident Advisor / venue pages): after the first deploy.
- The lite model writes odd Georgian sometimes and doesn't always name the venue in "why".

## 2026-11-03 (late) — Polish after Luka's review

**Done** (small branches, all merged)
- Photo arrows: soft white chevrons, no background.
- Pick scroll box rounded like the card (no hard straight cut), scrollbar hidden.
- "That's everything that fits..." and Spotly's line above the card (phones) are centered.
- "Good to know": the AI picks at most one downside from the place's cons, only if it matters now
  (e.g. steep walk on a date), in the user's language; usually none. Before, the first two cons always showed.
- Phones show the same content as computers: Good to know, hours chip, all 5 Home chips, "in Tbilisi".

**Next step**
- Luka has more things to check/clarify (tomorrow). Then section 5 (voice).

## 2026-11-03 — 4c: budget and night rule

**Done** (branch `feature/budget`)
- `lib/budget.ts`: price per person from Google's `priceLevel` or `data/budget.json` (menu photos read by
  Gemini with `scripts/read-menus.ts`, or reviews; each entry has its source). 33 of 48 places have a price.
  Levels by the middle of the range: ₾ under 30 ₾, ₾₾ 30–70 ₾, ₾₾₾ above.
- Rules: `lowBudget` drops ₾₾₾, boosts free/cheap, unknown price a bit lower.
- AI: sets `lowBudget` only if the user says money is tight; then names the rough price (for two on a date).
  Never calls an unknown price free (it did once in testing, fixed in the prompt).
- Card: "~10–20 ₾ per person · a cocktail", or "for two" on a date. Alternatives show ₾ signs.
- Home: "Cheap date idea" chip.
- Night rule: 00:00–06:00 no outdoor places that are "Open 24 hours" or have unknown hours.

**Learned**
- Google lists most parks as "Open 24 hours"; the waterfall's source even says the path closes ~18:00.

**Next step**
- Luka sends prices for the 15 places without one; then section 5 (voice).

## 2026-11-03 — 4b: better photos

**Done** (branch `feature/photos`)
- Claude collected 8–10 Google Maps photo links per place with the Chrome extension (`data/new-photos.json`, 472).
- `scripts/rank-photos.ts`: one-time local script; Gemini (free tier) scores every photo 1–10 and names what it
  shows (menu, food, view...). Result in `data/photo-ranking.json`. 31 menus found and pushed down.
- `/preview/photos` (temporary): tap to choose and order photos, "Save" writes `data/photo-choices.json`
  (dev only). Luka chose 4–8 photos per place; they're now the `photos` in `places.json`.
- Card photos: one big photo, swipe (phones) or arrows (wide), dots; 4:3 on phones, 2:1 wide; `srcSet`.

**Learned**
- `gemini-3.5-flash` free tier is only **20 requests per day**; `flash-lite` has more. The app falls back to lite.
- Corrupted files in `.next/dev/types/` break `next build` and can make `next dev` serve old code:
  delete them and restart `npm run dev`.

**Decisions**
- Budget matters (e.g. a date on a small budget). Price per person on the card; for a date the AI may add
  "for two". AI doesn't ask about budget, but uses it when the user mentions it.
  20–50 ₾ per person counts as cheap/normal, not expensive.

**Next step**
- Budget: a price level for as many places as possible (from the source only), on the card and in the rules.

## 2026-11-02 — Section 4 done: AI conversation

**Done** (branch `feature/ai`)
- `lib/ai.ts`: one Gemini call per turn with plain `fetch` (no SDK), JSON schema for the answer,
  hand-written checks (IDs not in our list are dropped). `gemini-3.5-flash`, fallback `gemini-3.5-flash-lite`.
- `lib/chat.ts`: one turn = rules keep possible places (open, weather, not shown) → AI asks one question
  or picks main + 2 alternatives → rules check the pick (wrong occasion → AI's fitting alternative → our best fit).
- `/api/chat`: 500 chars per message, 10 user messages per chat, 5 requests per minute per visitor.
- Chat UI: Home form/chips open `/chat?q=…`, typing dots, quick-reply chips, "Also worth a look" cards
  (tap = swap), "Show another" (excludes everything shown), "No more for now" when nothing else fits.
- Language: guessed from the alphabet of the user's own words (Georgian stays Georgian after "Show another").
- Logo links to Home. Sharper photos: we ask Google for a bigger size (`lib/photos.ts`).
- Old `/preview/question` and `/preview/pick` removed. 51 tests.

**Learned**
- `gemini-2.5-flash` is gone for new keys; free tier is ~5 requests per minute, and models are sometimes overloaded.
- In zsh, `$m:generateContent` is read as a "modifier"; write `${m}:generateContent`.
- Deleting pages while `next dev` runs can leave it serving old code: restart it.
- Our occasion tags are strict (e.g. Oxygen Bar is date/relax, not friends); the rules then swap the AI's pick.

**Decisions**
- One AI call per turn (not two), to fit the free limit and stay fast.
- Zero budget: free tiers only (written into CLAUDE.md).

**Next step**
- PLAN.md → 4b: Luka re-collects places + more photos; then the photo-picking script and card photo layout.

## 2026-11-02 — Section 3 done: real weather

**Done** (branch `feature/weather`)
- `lib/weather.ts`: Tbilisi forecast from Open-Meteo, cached 30 min with `"use cache"` + `cacheLife`.
  Returns null if Open-Meteo can't be reached; the site keeps working without weather.
- `lib/weather-parse.ts`: turns the raw response into `WeatherNow` for the rules:
  raining (code or precipitation), windy (≥ 35 km/h or gusts ≥ 55), sunny and warm (day, clear, ≥ 18°),
  muddy (> 2 mm rain in the last 48 h). All thresholds at the top of the file.
- Weather chip shows real data with an icon (sun / moon / cloud / rain / snow / storm).
- Home shows the real day and part of day in Tbilisi time ("Sunday night").
- `/preview/rules` got a "Use live weather" checkbox.
- 9 new tests (31 in total, `npm test`).

**Learned**
- A test caught a bug: unknown weather code 999 was shown as "Stormy". Storm codes are only 95–99.
- `rainedInLast48h: false` while raining was correct: only 1.7 mm had fallen, the threshold is 2 mm.

**Next step**
- PLAN.md → section 4: AI (`lib/ai.ts`, `/api/chat`, follow-up questions, 1 main pick + 2 alternatives).

## 2026-11-01 — Section 2 done: open-now and rules

**Done** (branch `feature/rules`)
- `lib/hours.ts`: "Open till 23:00" / "Opens at 09:00" / "Open 24 hours" from `hours`, always in Tbilisi time.
  Handles after-midnight ranges ("19:00–05:00"), split ranges, "Closed", and unknown (null → no badge).
- `lib/rules.ts`: `rankPlaces(places, preferences, conditions)`.
  Filter: closed now, already shown, wrong occasion, wrong indoor/outdoor, outdoor-only in rain or wind.
  Score: vibe, view, food, sun, evening, mud after rain; each matched rule adds a reason or a warning.
  All weights in one `POINTS` object.
- Tests: `npm test` (Node's built-in runner, no library), 22 tests.
- `/preview/pick?id=...` shows the real open status; `/preview/rules` is a playground to try the rules by hand.
- Design scenario (calm + view, sunny after rain, Sat 15:00) ranks CITYHIKERS first, like in the design.

**Decisions**
- Answer = 1 main pick + 2 alternatives (small cards, one-line difference). Written into CLAUDE.md.
- Follow-up questions: only when the answer would change the pick; usually 0–1, max 2; chips for one-tap answers.
- "Wants food" is a boost, not a filter: only restaurants / food amenities count (no food field in the data).
- `Place.hours` day values can be null (Tbilisi Sea has no hours).

**Learned**
- Node 24 runs `.ts` files directly; test imports need the `.ts` extension (`allowImportingTsExtensions`).

**Next step**
- PLAN.md → section 3: Open-Meteo forecast on the server (cached ~30 min) → `WeatherNow`, real weather chip,
  real day / time of day on Home.

## 2026-11-01 — Section 1 done: static UI

**Done** (branch `feature/static-ui`)
- Global styles: design colors as Tailwind tokens (`bg-accent`, `text-muted`…), Inter + Inter Tight via `next/font`.
- Home screen matching the phone and browser designs. Main content sits at the "optical center"
  (spacers 2:3 between header and talk button).
- Random headline on each page load: 10 short variants in `components/Headline.tsx`
  (`connection()` + `<Suspense>`, needed because `cacheComponents` is on).
- Place card (`PlacePick`): swipeable photos with counter on phones, photo grid on wide cards, tags built only
  from `places.json` facts, "Why this place", "Good to know" (from `cons`), drawn map, Directions / Show another.
  Uses container queries (`@container`, `@2xl:`), so it adapts to its own width.
- Conversation screen (`ChatScreen`): phones show messages or the pick; browser shows both side by side.
- `Place` type in `lib/places.ts`. Footer with Open-Meteo attribution on every screen.
- Design images copied to `design/`.
- Temporary pages: `/preview`, `/preview/question`, `/preview/pick` (delete before shipping).

**Decisions**
- Map stays a drawn placeholder that opens Google Maps (no library for now; real map → v2).
- "min away" dropped for now: needs the user's location (v2). The map shows the district instead.
- Plain `<img>` for Google photos, not `next/image` (avoids Vercel image-optimization usage).
- Footer shown on phones too (Open-Meteo requires attribution wherever we show their data).

**Learned**
- Headless Chrome can't make a window narrower than 500px; check phone layouts in a 390px iframe.
- ESLint's React rule forbids `Math.random()` directly inside a component; call it from a helper function.

**Open questions**
- Google photos load locally. Recheck on Vercel.
- Inter has no Georgian letters; Georgian text falls back to the system font. Fine for now.

**Next step**
- PLAN.md → section 2: "Open now" from `hours`, then the filter and score functions.

## 2026-11-01 — Setup done, ready to code

**Done**
- Product idea narrowed to one question: "Where should I go right now?" — talk or type, get a fitting place.
- 48 Tbilisi places collected from Google Maps with the Claude browser extension into `data/places.json`
  (work cafés, rooftops, romantic spots, parks, fun: billiards / board games / padel / tennis).
- Phone and browser designs made (light, minimal, orange accent).
- Next.js 16 project created with TypeScript + Tailwind; pushed to a private GitHub repo.
- Gemini free-tier API key created, saved in `.env.local`, tested (model list returned).
- Decisions: Gemini free tier behind one swappable module; AI only picks from our list; structured JSON output;
  guardrails from day one; Vercel Hobby for hosting.

- Market research done (main competitor: Google Maps "Ask Maps", English-only in Georgia). Added to the plan:
  AI answers in the user's language, check Georgian voice, ask testers "Spotly or Google Maps?".

**Next step**
- PLAN.md → section 1: global styles, then the Home screen from the design.

**Open questions**
- Do Google photo URLs load when shown on our site? Check early in section 2.
