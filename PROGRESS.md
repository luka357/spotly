# Spotly — progress log

Newest entry at the top.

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
