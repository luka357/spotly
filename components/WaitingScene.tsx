"use client";

import { useEffect, useId, useState } from "react";
import { tbilisiTime } from "@/lib/hours";
import { dayPart, type DayPart } from "@/lib/sky";
import type { WeatherKind } from "@/lib/weather-parse";

// The waiting scene: a view of Tbilisi through an old carved wooden balcony window, shown where the place
// card will appear. (Idea: Luka; design approved on the Claude Design canvas, 2026-11-05.)
//   idle      - a calm view (before the first message)
//   thinking  - Spotly's orange dot hops across the city, lighting up the windows it checks
//   found     - the dot drops onto one window as a pin, the view leans in, then the card comes in
// The window shows the real part of the day (morning, day, sunset, night, from today's sunrise/sunset)
// and the real weather (clear, cloudy, rain, snow, fog). Plain SVG + CSS keyframes (globals.css).
// "Reduce motion" turned on: the same picture, standing still.

export type SceneStage = "idle" | "thinking" | "found";
// From the server (Open-Meteo). Any of it can be null: then the browser's clock decides.
export type Sky = { kind: WeatherKind | null; isDay: boolean | null; sunrise: number | null; sunset: number | null };

const ACCENT = "#ff6a3d";

type Palette = {
  sky: [string, string, string]; far: string; mid: string; near: string; river: string; shine: string;
  win: number; gold: number; bridge: string; frame: string; rail: string; leaf: string; caption: string; captionBg: string;
};

// Colors of the view for each part of the day
const PALETTES: Record<DayPart, Palette> = {
  night: {
    sky: ["#10152e", "#2b2a4d", "#5a3f55"], far: "#1b2040", mid: "#151a33", near: "#0d1022", river: "#18203d",
    shine: "#3a4a7a", win: 0.9, gold: 0.7, bridge: "#9fdcff", frame: "#07080f", rail: "#0c0d17", leaf: "#0a0d14",
    caption: "rgb(255 255 255 / 0.85)", captionBg: "rgb(255 255 255 / 0.08)",
  },
  morning: {
    sky: ["#a9c4e4", "#f1d9c6", "#ffd9a8"], far: "#9aa6c0", mid: "#7f88a0", near: "#4f566a", river: "#c4cfe0",
    shine: "#ffffff", win: 0.25, gold: 0, bridge: "#6b8fb0", frame: "#2a241f", rail: "#352d27", leaf: "#2c3a2e",
    caption: "rgb(18 18 18 / 0.8)", captionBg: "rgb(255 255 255 / 0.7)",
  },
  day: {
    sky: ["#8fbfe2", "#cfe0ea", "#f2e3cf"], far: "#9fb0c2", mid: "#7c889b", near: "#4c5566", river: "#a9c6dc",
    shine: "#e9f3fa", win: 0.15, gold: 0, bridge: "#5d8fb0", frame: "#2a241f", rail: "#352d27", leaf: "#2c3a2e",
    caption: "rgb(18 18 18 / 0.8)", captionBg: "rgb(255 255 255 / 0.7)",
  },
  sunset: {
    sky: ["#3c4a7d", "#d9837a", "#ffbf73"], far: "#4b4565", mid: "#3a3550", near: "#221f33", river: "#6b5a78",
    shine: "#ffcf9a", win: 0.6, gold: 0.5, bridge: "#ffd2a8", frame: "#1a1512", rail: "#221b17", leaf: "#1a1f1a",
    caption: "rgb(255 255 255 / 0.9)", captionBg: "rgb(18 18 18 / 0.25)",
  },
};

// Bad weather turns the sky grey (night stays dark)
const OVERCAST: Record<DayPart, Partial<Palette>> = {
  night: { sky: ["#151a2b", "#262a3f", "#3a3a4e"] },
  morning: { sky: ["#a4adb9", "#c6ccd3", "#dcdcd9"], far: "#9aa3ad" },
  day: { sky: ["#9aa4b0", "#bcc3cb", "#d9dbdc"], far: "#9aa3ad", river: "#aab4bf", shine: "#d6dde4" },
  sunset: { sky: ["#4a4f66", "#8a7680", "#b99a8a"] },
};

// Short lines under the scene while Spotly works. All true: these are the steps our code really takes.
const STEPS = [
  "Checking what's open right now...",
  "Looking at the weather...",
  "Thinking about what you said...",
  "Picking the best spot...",
];

const SLOW_AFTER_MS = 10_000;

// Where the dot hops while thinking (the keyframes in globals.css use the same points)
const HOPS: [number, number][] = [
  [168, 312], [234, 286], [300, 318], [366, 280], [432, 300], [497, 268], [562, 312], [616, 284], [668, 306],
];
const CITY_WINDOWS: [number, number][] = [
  [18, 304], [54, 296], [98, 300], [150, 292], [190, 310], [240, 296], [290, 300], [342, 298],
  [384, 306], [436, 286], [480, 296], [530, 274], [584, 296], [634, 306], [688, 304], [736, 302],
];
const STARS: [number, number][] = [[62, 48], [140, 92], [228, 38], [312, 78], [404, 44], [478, 104], [702, 58], [548, 30], [96, 140]];

// Windows the dot checks on the phone view (the part of HOPS it shows; keyframes: ws-hop-near in globals.css)
const NEAR_HOPS = HOPS.filter(([x]) => x >= 366 && x !== 562);

type SceneProps = {
  stage: SceneStage;
  sky: Sky;
  compact?: boolean; // phones: closer to the tower, no window frame or things on the sill (too small to read there), only the cat
};

export function WaitingScene({ stage, sky, compact = false }: SceneProps) {
  // The part of the day needs the clock, which is only read in the browser (not while the page is built)
  const [part, setPart] = useState<DayPart>(sky.isDay === false ? "night" : "day");
  // Unique names for this scene's gradients (two scenes on one page must not share them)
  const uid = useId().replace(/:/g, "");
  const ref = (name: string) => `url(#${uid}-${name})`;
  useEffect(() => {
    const { minutes } = tbilisiTime(new Date());
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the clock is only known in the browser
    setPart(sky.isDay === false ? "night" : dayPart(minutes, sky.sunrise, sky.sunset));
  }, [sky.isDay, sky.sunrise, sky.sunset]);

  const [step, setStep] = useState(0);
  const [slow, setSlow] = useState(false); // waiting long: say so, so nobody thinks it's stuck
  useEffect(() => {
    if (stage !== "thinking") return;
    const timer = setInterval(() => setStep((s) => (s + 1) % STEPS.length), 2_200);
    const slowTimer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => {
      clearInterval(timer);
      clearTimeout(slowTimer);
      setSlow(false);
    };
  }, [stage]);

  const rain = sky.kind === "rain" || sky.kind === "storm";
  const snow = sky.kind === "snow";
  const fog = sky.kind === "fog";
  const overcast = rain || snow || fog || sky.kind === "cloudy";
  const clouds = overcast || sky.kind === "partly-cloudy";
  const p: Palette = { ...PALETTES[part], ...(overcast ? OVERCAST[part] : {}) };
  const night = part === "night";
  const towerLit = night || part === "sunset";
  const caption = stage === "found" ? "Found it" : slow ? "Taking longer than usual..." : STEPS[step];

  return (
    <div
      className={`relative h-full w-full overflow-hidden rounded-[28px] scene-${stage} ${compact ? "scene-compact" : "min-h-[260px]"}`}
      // Bigger screens: wall above the window, the sill's wood continuing below it (the space the whole window leaves)
      style={{ background: compact ? p.frame : `linear-gradient(${p.frame} 50%, ${p.rail} 50%)` }}
      role="img"
      aria-label={stage === "thinking" ? "Spotly is looking around Tbilisi for you" : "A view of Tbilisi through a window"}
    >
      {/* Phones: the view fills the box (its edges may be cut, there's no frame there). Bigger screens: the whole
          window always shows, never cut at the sides; any space left around it is the room's wall (the box's color). */}
      <svg viewBox={compact ? "365 58 346 302" : "0 0 760 480"} preserveAspectRatio={compact ? "xMidYMid slice" : "xMidYMid meet"} className="block h-full w-full" aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-sky`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={p.sky[0]} />
            <stop offset="0.62" stopColor={p.sky[1]} />
            <stop offset="1" stopColor={p.sky[2]} />
          </linearGradient>
          <radialGradient id={`${uid}-halo`}>
            <stop offset="0" stopColor="#fff6e0" stopOpacity="0.35" />
            <stop offset="1" stopColor="#fff6e0" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-gold`}>
            <stop offset="0" stopColor="#ffb85c" stopOpacity="0.55" />
            <stop offset="1" stopColor="#ffb85c" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-tower`}>
            <stop offset="0" stopColor="#eef0ff" stopOpacity="0.28" />
            <stop offset="1" stopColor="#eef0ff" stopOpacity="0" />
          </radialGradient>
          <mask id={`${uid}-moon`}>
            <rect x="620" y="52" width="80" height="80" fill="#fff" />
            <circle cx="670" cy="85" r="17" fill="#000" />
          </mask>
          <radialGradient id={`${uid}-accent`}>
            <stop offset="0" stopColor={ACCENT} stopOpacity="0.9" />
            <stop offset="1" stopColor={ACCENT} stopOpacity="0" />
          </radialGradient>
          <clipPath id={`${uid}-view`}>
            {/* A little inside the frame's outer edge (no hairline seam there); the phone view sits inside it too */}
            <rect x="20" y="20" width="720" height="440" />
          </clipPath>
        </defs>

        {/* The view never spills past the picture, even while it leans in (found) on a box taller than the window */}
        <g clipPath={ref("view")}>
        <g className="ws-world">
          {/* Sky, stars, moon or sun */}
          <rect width="760" height="480" fill={ref("sky")} />
          {night && !overcast && (
            <g fill="#fff">
              {STARS.map(([x, y], i) => (
                <circle key={i} className="ws-star" cx={x} cy={y} r={i % 3 === 0 ? 1.3 : 1} style={{ animationDelay: `${(i * 0.6) % 2.4}s` }} />
              ))}
            </g>
          )}
          {night && !overcast && (
            <g>
              <circle cx="660" cy="92" r="60" fill={ref("halo")} />
              {/* A crescent: the moon with a circle cut out of it */}
              <circle cx="660" cy="92" r="20" fill="#f4ecd8" mask={`url(#${uid}-moon)`} />
            </g>
          )}
          {!overcast && part === "day" && <Sun x={664} y={96} r={24} color="#ffd98a" halo={ref("halo")} />}
          {!overcast && part === "morning" && <Sun x={compact ? 420 : 150} y={compact ? 150 : 196} r={26} color="#ffe2a6" halo={ref("halo")} />}
          {!overcast && part === "sunset" && <Sun x={560} y={206} r={32} color="#ffb070" halo={ref("halo")} />}

          {/* Clouds drift slowly */}
          {clouds && (
            <g fill={night ? "#2c3150" : "#ffffff"} opacity={overcast ? 0.75 : 0.6}>
              <Cloud x={120} y={86} s={1.2} delay={0} />
              <Cloud x={430} y={60} s={1} delay={-14} />
              <Cloud x={650} y={120} s={0.9} delay={-28} />
            </g>
          )}

          {/* Far: Mtatsminda with the funicular station and the TV tower, near the middle of the view
              (Luka, 2026-11-06: the tower alone says "Tbilisi"; minimal, and a phone screen never cuts it off).
              The tower as it really is: a wide lattice base with legs curving in, two platforms,
              a thinner lattice shaft, a small top platform and a thin antenna. Softly lit white at night. */}
          <path fill={p.far} d="M250 258 C330 236 410 216 470 204 C500 198 520 195 540 195 C570 195 610 204 650 214 C700 226 735 232 760 236 L760 330 L250 330Z" />
          <g transform="translate(-118 1)">
          {towerLit && <ellipse cx="648" cy="132" rx="30" ry="72" fill={ref("tower")} opacity={night ? 1 : 0.5} />}
          <TvTower color={towerLit ? "#f1f3ff" : p.near} lit={towerLit} night={night} />
          <circle className="ws-beacon" cx="654" cy="63" r="2.2" fill="#ff4a3a" />
          </g>

          {/* Soft hills on both sides */}
          <path fill={p.far} d="M0 262 C70 248 140 236 210 240 C260 243 300 252 340 266 L340 330 L0 330Z" />
          <path fill={p.mid} d="M360 262 C420 246 470 244 520 250 C560 254 600 262 640 270 L640 330 L360 330Z" />
          {/* Old town in the middle, with lit windows */}
          <path
            fill={p.mid}
            d="M0 330 L0 300 L22 288 L44 300 L44 286 L70 286 L70 296 L92 282 L114 296 L114 306 L140 306 L140 284 L160 274 L180 284 L180 300 L206 300 L206 290 L232 278 L258 290 L258 304 L280 304 L280 292 L304 292 L304 312 L330 312 L330 290 L352 280 L374 290 L374 298 L404 298 L404 276 L426 266 L448 276 L448 300 L470 300 L470 286 L496 286 L496 262 L520 254 L544 262 L544 300 L570 300 L570 290 L596 278 L622 290 L622 298 L650 298 L650 286 L676 286 L676 300 L700 290 L724 300 L724 292 L760 292 L760 340 L0 340Z"
          />
          <g fill="#ffcf8a" opacity={p.win}>
            {CITY_WINDOWS.map(([x, y]) => (
              <rect key={`${x}-${y}`} x={x} y={y} width="4" height="6" rx="1" />
            ))}
          </g>

          {/* Windows the dot checks while thinking: each lights up orange as it lands */}
          <g fill={ACCENT}>
            {(compact ? NEAR_HOPS : HOPS).map(([x, y], i) => (
              <rect key={i} className="ws-cand" x={x - 2} y={y - 3} width="6" height="8" rx="1.5" style={{ animationDelay: `${i * (compact ? 0.8 : 0.4)}s` }} />
            ))}
          </g>
          {/* The chosen window (found) */}
          <circle className="ws-chosen" cx="564" cy="316" r="34" fill={ref("accent")} />
          <rect className="ws-chosen" x="559" y="309" width="10" height="13" rx="2" fill={ACCENT} />

          {/* The Mtkvari: water between two embankments, the city's lights reflected in it */}
          <path fill={p.river} d="M0 342 C200 336 520 338 760 344 L760 398 L0 398Z" />
          <path d="M0 342 C200 336 520 338 760 344" fill="none" stroke={p.shine} strokeWidth="1" opacity="0.35" />
          {/* Reflections: short, broken streaks of warm light on the water */}
          <g fill="#ffcf8a" opacity={p.win * 0.7}>
            {CITY_WINDOWS.filter((_, i) => i % 2 === 0).map(([x], i) => (
              <g key={x} className="ws-shine" style={{ animationDelay: `${(i * 0.45) % 2.4}s` }}>
                <rect x={x - 1} y={350 + (i % 3) * 3} width="6" height="1.6" rx="0.8" />
                <rect x={x} y={355 + (i % 3) * 3} width="4" height="1.4" rx="0.7" />
                <rect x={x + 1} y={360 + (i % 3) * 3} width="3" height="1.2" rx="0.6" />
              </g>
            ))}
          </g>
          <g stroke={p.shine} strokeWidth="1.2" strokeLinecap="round" opacity="0.55">
            {[[30, 362, 80], [130, 378, 176], [520, 366, 572], [640, 382, 694], [236, 388, 280], [470, 384, 500]].map(([x1, y, x2], i) => (
              <path key={i} className="ws-shine" d={`M${x1} ${y} H${x2}`} style={{ animationDelay: `${(i * 0.7) % 2}s` }} />
            ))}
          </g>

          {/* Near: old balconied houses */}
          <path fill={p.near} d="M0 480 L0 372 L30 360 L64 372 L64 392 L96 392 L96 380 L128 380 L128 404 L150 404 L150 480Z" />
          <path fill={p.near} d="M600 480 L600 400 L626 400 L626 384 L660 372 L694 384 L694 396 L724 396 L724 376 L760 366 L760 480Z" />
          <g fill="#ffcf8a" opacity={p.win}>
            <rect x="20" y="382" width="8" height="10" rx="1.5" />
            <rect x="104" y="392" width="8" height="10" rx="1.5" />
            <rect x="640" y="392" width="8" height="10" rx="1.5" />
            <rect x="734" y="388" width="8" height="10" rx="1.5" />
          </g>

          {/* Fog: soft bands over the city */}
          {fog && (
            <g fill="#ffffff" opacity={night ? 0.12 : 0.35}>
              <rect className="ws-fog" x="-60" y="240" width="880" height="40" rx="20" />
              <rect className="ws-fog" x="-60" y="300" width="880" height="34" rx="17" style={{ animationDelay: "-6s" }} />
            </g>
          )}

          {/* Rain or snow */}
          {rain && (
            <g stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round">
              {Array.from({ length: 14 }, (_, i) => (
                <path key={i} className="ws-rain" d={`M${40 + i * 52} 0 l-6 16`} style={{ animationDelay: `${((i * 0.29) % 0.8).toFixed(2)}s` }} />
              ))}
            </g>
          )}
          {snow && (
            <g fill="#ffffff" opacity="0.85">
              {Array.from({ length: 16 }, (_, i) => (
                <circle key={i} className="ws-snow" cx={30 + i * 46} cy="0" r={i % 3 === 0 ? 2.2 : 1.6} style={{ animationDelay: `${((i * 0.7) % 5).toFixed(1)}s` }} />
              ))}
            </g>
          )}

          {/* The Spotly dot (thinking) and the pin (found) */}
          <g className="ws-dot">
            <circle r="16" fill={ref("accent")} opacity="0.7" />
            <circle r="5.5" fill={ACCENT} />
          </g>
          <circle className="ws-ring" r="14" fill="none" stroke={ACCENT} strokeWidth="2" />
          <g className="ws-pin">
            <path d="M0 0 C-9 -12 -11 -18 -11 -24 C-11 -31 -6 -36 0 -36 C6 -36 11 -31 11 -24 C11 -18 9 -12 0 0Z" fill={ACCENT} />
            <circle cx="0" cy="-24" r="4" fill="#121212" />
          </g>
        </g>
        </g>

        {!compact && (
          <>
          {/* The room: a carved wooden Tbilisi balcony window */}
          <path fill={p.frame} fillRule="evenodd" d="M0 0 H760 V480 H0Z M40 34 H720 V422 H40Z" />
          <rect x="374" y="34" width="12" height="388" fill={p.frame} />
          <rect x="40" y="168" width="680" height="7" fill={p.frame} />
          <rect x="0" y="422" width="760" height="58" fill={p.rail} />
          <path fill={p.frame} opacity="0.9" d={Array.from({ length: 14 }, (_, i) => `M${60 + i * 48} 438 l12 12 l-12 12 l-12 -12Z`).join(" ")} />
          {/* A plant on the left, a cup of tea and a phone on the sill */}
          <g fill={p.leaf}>
            <path d="M70 422 C62 380 40 360 18 352 C44 352 70 372 78 410Z" />
            <path d="M78 422 C80 372 96 338 126 318 C110 350 98 384 92 422Z" />
            <path d="M86 422 C98 392 120 376 146 372 C126 386 108 404 100 422Z" />
            <path d="M62 422 H104 L98 452 H68Z" />
          </g>
          <path d="M606 404 h26 l-3 18 h-20Z" fill={p.frame} />
          <path d="M632 408 c8 0 8 9 0 9" fill="none" stroke={p.frame} strokeWidth="3" />
          <g fill="none" stroke="#ffffff" strokeOpacity="0.6" strokeWidth="1.6" strokeLinecap="round">
            <path className="ws-steam" d="M614 398 c-4 -6 4 -10 0 -16" />
            <path className="ws-steam" d="M624 398 c-4 -6 4 -10 0 -16" style={{ animationDelay: "1.4s" }} />
          </g>
          <ellipse cx="676" cy="418" rx="40" ry="14" fill={ref("accent")} opacity="0.45" />
          <g transform="rotate(-6 676 417)">
            <rect x="654" y="412" width="44" height="10" rx="3" fill="#0b0b0f" stroke="#2b2b33" strokeWidth="1" />
            <circle cx="676" cy="416" r="2.4" fill={ACCENT} />
          </g>
          <BlackCat part={part} rim={`${uid}-cat-rim`} place="translate(150 424) scale(1.2) translate(-150 -424)" />
          </>
        )}

        {/* Phones: no window frame, so a thin sill along the bottom of the view, and the cat on its left end,
            smaller, so it never covers the windows the dot checks. The edges of the box may be cut (slice):
            the cat starts a bit inside the left edge. */}
        {compact && (
          <>
            {/* Tall enough that the line under the scene ("Checking what's open...") sits on it, below the cat */}
            <rect x="365" y="334" width="346" height="32" fill={p.rail} />
            <rect x="365" y="334" width="346" height="1.2" fill="#ffffff" opacity="0.06" />
            <BlackCat part={part} rim={`${uid}-cat-rim`} place="translate(408 335) scale(0.65) translate(-150 -424)" />
          </>
        )}
      </svg>

      {/* What Spotly is doing, in words */}
      {stage !== "idle" && (
        <p
          // Phones: small and low, over the river, so it never covers the city lights or the pin
          className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full font-medium backdrop-blur ${
            compact ? "bottom-1.5 px-2.5 py-0.5 text-[11px]" : "bottom-[22px] px-3.5 py-2 text-[13px]"
          }`}
          style={{ color: p.caption, background: p.captionBg }}
          aria-live="polite"
        >
          {caption}
        </p>
      )}
    </div>
  );
}

/**
 * Tbilisi's TV tower on Mtatsminda, as it really looks (checked on photos, 2026-11-08: a friend said the old
 * drawing, an Eiffel-like lattice, didn't look like it). From the ground up:
 *   - one straight upright shaft, off to the right
 *   - short splayed feet up to a horizontal frame (~1/5 of the height)
 *   - two long slanted legs from that frame, leaning in to meet the shaft under the round pod
 *   - a square platform hung on the legs (~2/5 of the height), with thin cables below it
 *   - the round drum-shaped pod (~2/3 of the height), then a thin mast with a small ring, up to the antenna
 * Lit (evening, night): white lines with a soft glow.
 */
function TvTower({ color, lit, night }: { color: string; lit: boolean; night: boolean }) {
  // [path, line width]
  const lines: [string, number][] = [
    ["M654 194 V108", 2.2], // the shaft
    ["M654 101 V80", 1.3], // the mast above the pod
    ["M654 80 V64", 0.8], // the antenna
    ["M634 165 L651 110", 1.5], // the two slanted legs
    ["M642 165 L652.5 110", 1.2],
    ["M626 194 L634 165 L642 194", 1.2], // the feet
    ["M636 194 L642 165 L648 194", 1],
    ["M631 165 H656", 1.2], // the frame on top of the feet
  ];
  // Thin cables between the legs and the shaft, under the platform
  const cables = "M637 160 L654 142 M641 151 L654 162 M645 141 L654 155 M647 135 L654 120 M649 125 L654 133";
  const shapes = (
    <>
      <path d="M635 136 H659 L657 141.5 H637Z" /> {/* the square platform */}
      <rect x="645.5" y="100.5" width="17" height="7.5" rx="3.5" /> {/* the round pod */}
      <path d="M648.5 107.5 L654 110.5 L659.5 107.5Z" /> {/* its tapered underside */}
      <rect x="651.5" y="83" width="5" height="2.4" rx="1" /> {/* the ring on the mast */}
    </>
  );
  const opacity = lit ? (night ? 0.88 : 0.6) : 1;
  return (
    <g fill="none" stroke={color} strokeLinecap="round">
      {lit && (
        <g strokeWidth="3.4" opacity={night ? 0.18 : 0.1}>
          {lines.map(([d]) => (
            <path key={d} d={d} />
          ))}
        </g>
      )}
      <g opacity={opacity}>
        {lines.map(([d, width]) => (
          <path key={d} d={d} strokeWidth={width} />
        ))}
        <path d={cables} strokeWidth="0.45" opacity="0.7" />
      </g>
      <g fill={color} stroke="none" opacity={opacity}>
        {shapes}
      </g>
    </g>
  );
}

/**
 * A black cat lying on the left of the sill (Luka, 2026-11-08), next to the plant: front paws stretched out neatly
 * side by side, head turned to us, tail hanging over the sill's edge. Slow and calm: it breathes, blinks, an ear
 * twitches now and then, the tail tip swings; and in a slow routine it looks out of the window, lowers its head to
 * wash its ear with a front paw, glances the other way. (Keyframes and the routine: ws-cat-* in globals.css.)
 * A thin rim of light around it so a black cat still shows against the night sky.
 */
const CAT = "#0b0b0e";
const CAT_RIM: Record<DayPart, string> = { night: "#4b5590", sunset: "#b0705a", morning: "#6a6058", day: "#6a6058" };
const CAT_EYES: Record<DayPart, string> = { night: "#ffc65a", sunset: "#ffc65a", morning: "#d9c45c", day: "#d9c45c" };

// `place`: where the cat lies and how big (an SVG transform): on the big window's sill, or the phone view's
function BlackCat({ part, rim, place }: { part: DayPart; rim: string; place: string }) {
  return (
    <g>
      <defs>
        {/* The rim: light from the window catching the top edges only (the cat's shape minus itself moved down) */}
        <filter id={rim} x="-10%" y="-10%" width="120%" height="120%">
          <feOffset in="SourceAlpha" dy="1.4" result="down" />
          <feComposite in="SourceAlpha" in2="down" operator="out" result="edge" />
          <feFlood floodColor={CAT_RIM[part]} floodOpacity="0.9" />
          <feComposite in2="edge" operator="in" result="light" />
          <feMerge>
            <feMergeNode in="SourceGraphic" />
            <feMergeNode in="light" />
          </feMerge>
        </filter>
      </defs>
      <g filter={`url(#${rim})`} transform={place}>
        {/* The tail, hanging over the front of the sill */}
        <path className="ws-cat-tail" d="M156 420 C146 430 143 446 150 456 C155 463 164 463 167 457" fill="none" stroke={CAT} strokeWidth="6.5" strokeLinecap="round" />
        {/* Body, breathing slowly */}
        <g className="ws-cat-body" fill={CAT}>
          {/* The back: round hip, a soft dip, the shoulder blades rising behind the head */}
          <path d="M150 424 C147 402 158 384 178 381 C194 379 206 386 218 385 C230 384 238 377 247 381 C256 387 260 404 258 424Z" />
          <ellipse cx="174" cy="405" rx="25" ry="19" /> {/* the curled back leg */}
          <ellipse cx="248" cy="404" rx="14" ry="18" /> {/* the chest */}
          {/* Front paws, side by side, stretched out on the sill: the far one a little higher and shorter */}
          {/* (this one lifts to wash the ear: it hides while the lifted paw below is shown) */}
          <path className="ws-cat-farpaw" d="M240 411 H276 C281 411 283.5 413.5 283.5 415.5 C283.5 417.5 281 419 276 419 H240Z" />
          <path d="M236 416 H280 C285.5 416 288 418.5 288 420.5 C288 422.8 285.5 424 280 424 H236Z" />
        </g>
        {/* Where the paws meet, and the toes: faint lines of light */}
        <g className="ws-cat-body" fill="none" stroke={CAT_RIM[part]} strokeOpacity="0.45" strokeWidth="0.6" strokeLinecap="round">
          <path d="M252 416 H279" />
          <path d="M279.5 412.5 V414.5 M281.8 413.2 V415" />
          <path d="M283.5 417.5 V419.8 M285.8 418.2 V420.4" />
        </g>
        {/* Head, turned to us, swaying a little */}
        <g className="ws-cat-head" fill={CAT}>
          <path className="ws-cat-ear" d="M241 367 L243 345 L257 357Z" />
          <path d="M260 357 L274 345 L276 367Z" />
          <ellipse cx="258" cy="371" rx="19" ry="16" />
          <ellipse cx="258" cy="377" rx="20.5" ry="11.5" /> {/* cheeks */}
          {/* Inside the ears */}
          <path d="M245 362 L246 350 L253 357Z" fill="#2a1c22" />
          <path d="M263 357 L271 350 L272 362Z" fill="#2a1c22" />
          {/* The face: shifts a little to the side when the head turns away */}
          <g className="ws-cat-face">
            {/* Eyes: round, with slit pupils. They close while washing, blink, and look around */}
            <g className="ws-cat-lids">
              <g className="ws-cat-eyes">
                <ellipse cx="251" cy="371" rx="3" ry="2.6" fill={CAT_EYES[part]} />
                <ellipse cx="265" cy="371" rx="3" ry="2.6" fill={CAT_EYES[part]} />
                <g className="ws-cat-gaze">
                  <ellipse cx="251" cy="371" rx="0.8" ry="2.1" fill={CAT} />
                  <ellipse cx="265" cy="371" rx="0.8" ry="2.1" fill={CAT} />
                  <circle cx="252.1" cy="370" r="0.55" fill="#fff" opacity="0.85" />
                  <circle cx="266.1" cy="370" r="0.55" fill="#fff" opacity="0.85" />
                </g>
              </g>
            </g>
            <path d="M256.3 378.5 H259.7 L258 380.6Z" fill="#3a2a30" /> {/* the nose */}
            {/* Whiskers */}
            <g stroke="#ffffff" strokeOpacity="0.28" strokeWidth="0.45" strokeLinecap="round">
              <path d="M252 381 L234 378 M252 382.5 L235 383.5" />
              <path d="M264 381 L282 378 M264 382.5 L281 383.5" />
            </g>
          </g>
        </g>
        {/* The washing paw: a front leg from the shoulder, lifted to the lowered head and rubbed over the ear */}
        {/* (a thin line of light around it, so the black paw shows in front of the black head) */}
        <g className="ws-cat-paw">
          <g fill="none" stroke={CAT_RIM[part]} strokeOpacity="0.7" strokeLinecap="round">
            <path d="M250 388 V369" strokeWidth="10" /> {/* only the upper leg: lower down it melts into the chest */}
            <ellipse cx="250" cy="366.5" rx="5.2" ry="4.4" strokeWidth="1.5" />
          </g>
          <path d="M250 401 V369" stroke={CAT} strokeWidth="8.5" strokeLinecap="round" />
          <ellipse cx="250" cy="366.5" rx="5.2" ry="4.4" fill={CAT} />
          <path d="M247.5 363.5 V365.5 M250 362.8 V364.8 M252.5 363.5 V365.5" stroke={CAT_RIM[part]} strokeOpacity="0.5" strokeWidth="0.5" strokeLinecap="round" />
        </g>
      </g>
    </g>
  );
}

function Sun({ x, y, r, color, halo }: { x: number; y: number; r: number; color: string; halo: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r * 2.8} fill={halo} />
      <circle cx={x} cy={y} r={r} fill={color} />
    </g>
  );
}

function Cloud({ x, y, s, delay }: { x: number; y: number; s: number; delay: number }) {
  return (
    <g className="ws-cloud" style={{ animationDelay: `${delay}s` }}>
      <g transform={`translate(${x} ${y}) scale(${s})`}>
        <ellipse cx="0" cy="10" rx="46" ry="14" />
        <ellipse cx="-16" cy="2" rx="20" ry="14" />
        <ellipse cx="12" cy="-2" rx="24" ry="18" />
      </g>
    </g>
  );
}

/** How long the "found" ending plays before the card shows (0 if the user prefers less motion). */
export function foundSceneMs(): number {
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return 0;
  return 1_100;
}
