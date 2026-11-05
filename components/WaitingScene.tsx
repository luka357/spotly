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

// Where the dot hops while thinking (the keyframes in globals.css use the same points)
const HOPS: [number, number][] = [
  [168, 312], [234, 286], [300, 318], [366, 280], [432, 300], [497, 268], [562, 312], [616, 284], [668, 306],
];
const CITY_WINDOWS: [number, number][] = [
  [18, 304], [54, 296], [98, 300], [150, 292], [190, 310], [240, 296], [290, 300], [342, 298],
  [384, 306], [436, 286], [480, 296], [530, 274], [584, 296], [634, 306], [688, 304], [736, 302],
];
const STARS: [number, number][] = [[62, 48], [140, 92], [228, 38], [312, 78], [404, 44], [478, 104], [702, 58], [548, 30], [96, 140]];

// `forcePart`: only for the /preview/scene page, to see every part of the day at once
export function WaitingScene({ stage, sky, forcePart }: { stage: SceneStage; sky: Sky; forcePart?: DayPart }) {
  // The part of the day needs the clock, which is only read in the browser (not while the page is built)
  const [clockPart, setPart] = useState<DayPart>(sky.isDay === false ? "night" : "day");
  const part = forcePart ?? clockPart;
  // Unique names for this scene's gradients (two scenes on one page must not share them)
  const uid = useId().replace(/:/g, "");
  const ref = (name: string) => `url(#${uid}-${name})`;
  useEffect(() => {
    const { minutes } = tbilisiTime(new Date());
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the clock is only known in the browser
    setPart(sky.isDay === false ? "night" : dayPart(minutes, sky.sunrise, sky.sunset));
  }, [sky.isDay, sky.sunrise, sky.sunset]);

  const [step, setStep] = useState(0);
  useEffect(() => {
    if (stage !== "thinking") return;
    const timer = setInterval(() => setStep((s) => (s + 1) % STEPS.length), 2_200);
    return () => clearInterval(timer);
  }, [stage]);

  const rain = sky.kind === "rain" || sky.kind === "storm";
  const snow = sky.kind === "snow";
  const fog = sky.kind === "fog";
  const overcast = rain || snow || fog || sky.kind === "cloudy";
  const clouds = overcast || sky.kind === "partly-cloudy";
  const p: Palette = { ...PALETTES[part], ...(overcast ? OVERCAST[part] : {}) };
  const night = part === "night";
  const towerLit = night || part === "sunset";
  const caption = stage === "found" ? "Found it" : STEPS[step];

  return (
    <div
      className={`relative h-full min-h-[260px] w-full overflow-hidden rounded-[28px] scene-${stage}`}
      style={{ background: p.frame }}
      role="img"
      aria-label={stage === "thinking" ? "Spotly is looking around Tbilisi for you" : "A view of Tbilisi through a window"}
    >
      <svg viewBox="0 0 760 480" preserveAspectRatio="xMidYMid slice" className="block h-full w-full" aria-hidden="true">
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
            <rect x="560" y="52" width="80" height="80" fill="#fff" />
            <circle cx="610" cy="85" r="17" fill="#000" />
          </mask>
          <radialGradient id={`${uid}-accent`}>
            <stop offset="0" stopColor={ACCENT} stopOpacity="0.9" />
            <stop offset="1" stopColor={ACCENT} stopOpacity="0" />
          </radialGradient>
        </defs>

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
              <circle cx="600" cy="92" r="60" fill={ref("halo")} />
              {/* A crescent: the moon with a circle cut out of it */}
              <circle cx="600" cy="92" r="20" fill="#f4ecd8" mask={`url(#${uid}-moon)`} />
            </g>
          )}
          {!overcast && part === "day" && <Sun x={604} y={96} r={24} color="#ffd98a" halo={ref("halo")} />}
          {!overcast && part === "morning" && <Sun x={150} y={196} r={26} color="#ffe2a6" halo={ref("halo")} />}
          {!overcast && part === "sunset" && <Sun x={560} y={206} r={32} color="#ffb070" halo={ref("halo")} />}

          {/* Clouds drift slowly */}
          {clouds && (
            <g fill={night ? "#2c3150" : "#ffffff"} opacity={overcast ? 0.75 : 0.6}>
              <Cloud x={120} y={86} s={1.2} delay={0} />
              <Cloud x={430} y={60} s={1} delay={-14} />
              <Cloud x={650} y={120} s={0.9} delay={-28} />
            </g>
          )}

          {/* Far: Mtatsminda ridge with the funicular station and the TV tower.
              The tower as it really is: a wide lattice base with legs curving in, two platforms,
              a thinner lattice shaft, a small top platform and a thin antenna. Softly lit white at night. */}
          <path fill={p.far} d="M330 236 C380 214 420 206 470 210 C520 214 560 196 610 192 C660 188 700 200 760 206 L760 330 L330 330Z" />
          <rect x="598" y="186" width="30" height="7" rx="1" fill={p.mid} />
          {towerLit && <rect x="600" y="188" width="26" height="2.4" rx="1" fill="#fff4d6" opacity={night ? 0.8 : 0.45} />}
          {towerLit && <ellipse cx="648" cy="140" rx="30" ry="70" fill={ref("tower")} opacity={night ? 1 : 0.5} />}
          <TvTower color={towerLit ? "#f1f3ff" : p.near} lit={towerLit} night={night} />
          <circle className="ws-beacon" cx="648" cy="70" r="2.2" fill="#ff4a3a" />

          {/* Narikala: hill, fortress walls (floodlit at night) and Mother of Georgia */}
          <path fill={p.far} d="M0 250 C60 236 110 214 170 206 C220 200 260 212 300 228 C320 236 340 248 360 262 L360 330 L0 330Z" />
          {p.gold > 0 && <ellipse cx="170" cy="214" rx="120" ry="34" fill={ref("gold")} opacity={p.gold} />}
          <path
            fill={p.gold > 0 ? "#ffb85c" : p.mid}
            opacity={p.gold > 0 ? p.gold : 1}
            d="M92 228 L92 214 L98 214 L98 218 L104 218 L104 214 L110 214 L110 222 L130 214 L130 202 L136 202 L136 206 L142 206 L142 202 L148 202 L148 210 L176 206 L176 196 L183 196 L183 200 L189 200 L189 196 L196 196 L196 206 L222 208 L222 200 L228 200 L228 204 L234 204 L234 210 L246 216 L246 226 L92 236Z"
          />
          <g fill={p.far}>
            <rect x="281" y="198" width="5" height="26" />
            <circle cx="283.5" cy="195" r="3.2" />
            <path d="M286 204 L298 196 L299 198 L287 207Z" />
            <path d="M281 206 L272 214 L271 212 L280 204Z" />
          </g>

          {/* An old town church with a Georgian conical dome, floodlit at night */}
          <path fill={p.mid} d="M360 262 C420 246 470 244 520 250 C560 254 600 262 640 270 L640 330 L360 330Z" />
          {p.gold > 0 && <ellipse cx="509" cy="214" rx="30" ry="26" fill={ref("gold")} opacity={p.gold * 0.8} />}
          <g fill={p.mid}>
            <rect x="490" y="228" width="38" height="30" />
            <path d="M486 230 L509 218 L532 230Z" />
            <rect x="502" y="204" width="14" height="22" />
            <path d="M499 205 L509 184 L519 205Z" />
            <rect x="508.2" y="176" width="1.6" height="9" />
            <rect x="505.5" y="178.5" width="7" height="1.6" />
          </g>
          {p.gold > 0 && (
            <g fill="#ffcf8a" opacity={p.gold * 0.7}>
              <rect x="505" y="209" width="2" height="7" rx="1" />
              <rect x="511" y="209" width="2" height="7" rx="1" />
            </g>
          )}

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
            {HOPS.map(([x, y], i) => (
              <rect key={i} className="ws-cand" x={x - 2} y={y - 3} width="6" height="8" rx="1.5" style={{ animationDelay: `${i * 0.4}s` }} />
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

          {/* The Bridge of Peace: a footbridge with a long, wave-shaped glass roof, lit with small lights at night */}
          <g>
            <path d="M296 354 C350 348 410 348 458 352" fill="none" stroke={p.bridge} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M336 351 V366 M418 350 V366" stroke={p.bridge} strokeWidth="2" opacity="0.6" />
            <path
              d="M296 352 C310 338 328 334 348 340 C370 347 392 330 414 330 C432 330 448 338 458 350 C440 346 420 345 400 345 C370 346 330 348 296 352Z"
              fill={p.bridge}
              fillOpacity={night ? 0.22 : 0.15}
              stroke={p.bridge}
              strokeWidth="1.4"
            />
            {night &&
              [[306, 344], [322, 338], [340, 338], [358, 342], [376, 340], [394, 334], [412, 331], [430, 333], [446, 340]].map(([x, y], i) => (
                <circle key={i} className="ws-towerlight" cx={x} cy={y} r="1.1" fill="#ffffff" style={{ animationDelay: `${i * 0.3}s` }} />
              ))}
            <path d="M300 372 C350 368 410 368 454 372" fill="none" stroke={p.bridge} strokeWidth="1.2" opacity="0.25" />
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
      </svg>

      {/* What Spotly is doing, in words */}
      {stage !== "idle" && (
        <p
          className="absolute bottom-[22px] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3.5 py-2 text-[13px] font-medium backdrop-blur"
          style={{ color: p.caption, background: p.captionBg }}
          aria-live="polite"
        >
          {caption}
        </p>
      )}
    </div>
  );
}

/** Tbilisi's TV tower on Mtatsminda, drawn as lattice lines. Lit: white lines with a soft glow. */
function TvTower({ color, lit, night }: { color: string; lit: boolean; night: boolean }) {
  // Left and right outer legs, inner legs, cross braces between the legs, platforms, the upper shaft, the antenna
  const lines = [
    "M630 194 C638 176 642 160 645 140", "M666 194 C658 176 654 160 651 140",
    "M638 194 C642 178 644 162 646 140", "M658 194 C654 178 652 162 650 140",
    "M630 194 L660 180 M666 194 L636 180", "M636 180 L656 166 M660 180 L640 166",
    "M640 166 L653 152 M656 166 L643 152", "M643 152 L651 140 M653 152 L645 140",
    "M645 140 L646.5 110 M651 140 L649.5 110", "M645.5 132 L650 120 M650.5 132 L646 120",
    "M648 108 V68",
  ];
  return (
    <g fill="none" stroke={color} strokeLinecap="round">
      {lit && (
        <g strokeWidth="3.2" opacity={night ? 0.18 : 0.1}>
          {lines.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
      )}
      <g strokeWidth="1.1" opacity={lit ? (night ? 0.85 : 0.55) : 1}>
        {lines.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      {/* Platforms: a wide one low on the base, a smaller one higher, a little one at the top of the shaft */}
      <g fill={color} stroke="none" opacity={lit ? (night ? 0.9 : 0.6) : 1}>
        <rect x="634" y="170" width="28" height="3" rx="1" />
        <rect x="640.5" y="146" width="15" height="2.6" rx="1" />
        <rect x="644" y="107" width="8" height="3.4" rx="1" />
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
