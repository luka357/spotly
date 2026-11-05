"use client";

import { useEffect, useState } from "react";
import { tbilisiTime } from "@/lib/hours";
import type { WeatherKind } from "@/lib/weather-parse";

// The waiting scene: a room with a window onto Tbilisi, shown where the place card will appear.
// (Idea: Luka, 2026-11-05.) It tells the story of what Spotly does while the user waits:
//   idle      - someone stands at the window, the city is calm (before the first message)
//   thinking  - lights in the city go on and off: Spotly is "looking around"; the person puts a jacket on
//   found     - one light turns orange (the pick), the person heads to the door, the scene zooms into
//               that light and the card takes its place (under a second, never holding the answer back)
// The window shows the real time of day and weather. Plain SVG + CSS (keyframes in globals.css), no library.
// People who turned on "reduce motion" see the same picture, without movement.

export type SceneStage = "idle" | "thinking" | "found";
// isDay null: no weather data. Then the browser's clock decides (Tbilisi evening = night in the window).
export type Sky = { isDay: boolean | null; kind: WeatherKind | null };

// Short lines under the scene while Spotly works. All true: these are the steps our code really takes.
const STEPS = [
  "Checking what's open right now...",
  "Looking at the weather...",
  "Thinking about what you said...",
  "Picking the best spot...",
];

// Lit windows in the city: [x, y] inside the 480×360 picture. CHOSEN is the one that turns orange.
const LIGHTS: [number, number][] = [
  [172, 238], [184, 246], [203, 232], [216, 244], [236, 236], [262, 248], [281, 240], [300, 250],
  [318, 236], [338, 246], [352, 232], [371, 244], [392, 238], [408, 250], [424, 240], [196, 256],
  [248, 258], [330, 258], [386, 256], [416, 258],
];
const CHOSEN = 9;

export function WaitingScene({ stage, sky }: { stage: SceneStage; sky: Sky }) {
  const [clockNight, setClockNight] = useState(false);
  useEffect(() => {
    if (sky.isDay === null) {
      const { minutes } = tbilisiTime(new Date());
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the clock is only known in the browser
      setClockNight(minutes < 7 * 60 || minutes >= 18 * 60); // dark from 18:00 to 7:00
    }
  }, [sky.isDay]);
  const night = sky.isDay === null ? clockNight : !sky.isDay;
  const rain = sky.kind === "rain" || sky.kind === "storm";
  const snow = sky.kind === "snow";
  const grey = rain || snow || sky.kind === "cloudy" || sky.kind === "fog";

  const colors = {
    wall: night ? "#2a2a2f" : "#ebeae5",
    floor: night ? "#222226" : "#e2e1dc",
    skyTop: night ? "#1b2140" : grey ? "#c3c8cf" : "#bcd8ee",
    skyBottom: night ? "#3b3f63" : grey ? "#e4e4e1" : "#f3efe6",
    hills: night ? "#2a3050" : grey ? "#a9b0b8" : "#a8bccb",
    city: night ? "#141728" : grey ? "#5d636c" : "#55606d",
    river: night ? "#252b4a" : grey ? "#c9ced4" : "#c6dbe9",
    frame: night ? "#3a3a40" : "#ffffff",
    person: night ? "#0d0d0f" : "#121212",
    light: night ? "#ffd59a" : "#fff4dc",
  };

  // Rotate through the step lines while thinking
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (stage !== "thinking") return;
    const timer = setInterval(() => setStep((s) => (s + 1) % STEPS.length), 2_200);
    return () => clearInterval(timer);
  }, [stage]);

  const [cx, cy] = LIGHTS[CHOSEN];

  return (
    <div
      className="relative h-full min-h-[260px] w-full overflow-hidden rounded-[28px]"
      style={{ background: colors.wall }}
      role="img"
      aria-label={stage === "thinking" ? "Spotly is looking around Tbilisi for you" : "A window with a view of Tbilisi"}
    >
      <svg
        viewBox="0 0 480 360"
        preserveAspectRatio="xMidYMid slice"
        className={`scene h-full w-full scene-${stage}`}
        // The zoom at the end goes into the orange light
        style={{ transformOrigin: `${(cx / 480) * 100}% ${(cy / 360) * 100}%` }}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="scene-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={colors.skyTop} />
            <stop offset="1" stopColor={colors.skyBottom} />
          </linearGradient>
          <clipPath id="scene-window">
            <rect x="150" y="48" width="290" height="226" rx="6" />
          </clipPath>
          <radialGradient id="scene-glow">
            <stop offset="0" stopColor="#ff6a3d" stopOpacity="0.9" />
            <stop offset="1" stopColor="#ff6a3d" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Floor */}
        <rect x="0" y="318" width="480" height="42" fill={colors.floor} />

        {/* The door on the left: at "found" warm light comes through it */}
        <rect x="18" y="128" width="58" height="190" rx="3" fill={night ? "#1d1d21" : "#d9d8d2"} />
        <polygon className="scene-door-light" points="76,128 76,318 150,360 118,128" fill="#ff6a3d" opacity="0" />

        {/* The view: sky, hills, Tbilisi, river - all inside the window */}
        <g clipPath="url(#scene-window)">
          <rect x="150" y="48" width="290" height="226" fill="url(#scene-sky)" />
          {night ? (
            <circle cx="398" cy="88" r="13" fill="#f4eedd" opacity="0.9" />
          ) : !grey ? (
            <circle cx="398" cy="90" r="16" fill="#ffd27a" opacity="0.9" />
          ) : null}

          {/* Hills, with Narikala's walls on the left one */}
          <path d="M150 214 Q205 176 262 204 T360 196 Q404 182 440 200 L440 274 L150 274Z" fill={colors.hills} />
          <path
            d="M172 196 l0 -10 l5 0 l0 4 l5 0 l0 -4 l5 0 l0 4 l5 0 l0 -4 l5 0 l0 10 l12 -6 l0 -8 l5 0 l0 4 l5 0 l0 -4 l5 0 l0 8 l8 4Z"
            fill={colors.city}
          />
          {/* Mtatsminda TV tower */}
          <path d="M392 196 L398 120 L400 104 L402 120 L408 196Z" fill={colors.city} />
          <rect x="393" y="146" width="14" height="3" fill={colors.city} />
          {/* Sameba cathedral */}
          <rect x="318" y="196" width="22" height="22" fill={colors.city} />
          <path d="M320 196 Q329 178 338 196Z" fill={colors.city} />
          <rect x="328" y="168" width="2" height="12" fill={colors.city} />

          {/* Old town houses */}
          <path
            d="M150 274 L150 236 L166 228 L182 236 L182 226 L200 226 L200 240 L214 232 L228 240 L228 228 L246 228 L246 250 L300 250 L300 232 L314 226 L328 232 L328 242 L346 242 L346 226 L362 220 L378 226 L378 240 L398 240 L398 230 L416 230 L416 244 L440 244 L440 274Z"
            fill={colors.city}
          />

          {/* The river Mtkvari in front, with the Bridge of Peace over it */}
          <path d="M150 266 Q260 260 330 265 T440 263 L440 274 L150 274Z" fill={colors.river} />
          <path d="M246 266 Q258 256 270 266 Q282 256 294 266 Q306 256 318 266" stroke={colors.river} strokeWidth="2.5" fill="none" opacity="0.9" />

          {/* Lit windows. While thinking they go on and off one by one; the chosen one turns orange. */}
          {LIGHTS.map(([x, y], i) => (
            <rect
              key={i}
              x={x}
              y={y}
              width="4"
              height="5"
              rx="0.6"
              fill={colors.light}
              className={i === CHOSEN ? "scene-light scene-chosen" : "scene-light"}
              style={{ animationDelay: `${(i * 0.37) % 2.4}s`, opacity: night ? 0.85 : 0.35 }}
            />
          ))}
          <circle className="scene-glow" cx={cx + 2} cy={cy + 2.5} r="16" fill="url(#scene-glow)" opacity="0" />

          {/* Rain or snow on the window */}
          {(rain || snow) &&
            Array.from({ length: 26 }, (_, i) => {
              const x = 156 + ((i * 53) % 280);
              const delay = `${((i * 0.29) % 1.2).toFixed(2)}s`;
              return snow ? (
                <circle key={i} cx={x} cy="40" r="1.6" fill="#ffffff" className="scene-snow" style={{ animationDelay: delay }} />
              ) : (
                <line key={i} x1={x} y1="30" x2={x - 3} y2="42" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1.2" className="scene-rain" style={{ animationDelay: delay }} />
              );
            })}
        </g>

        {/* Window frame */}
        <rect x="150" y="48" width="290" height="226" rx="6" fill="none" stroke={colors.frame} strokeWidth="8" />
        <line x1="295" y1="48" x2="295" y2="274" stroke={colors.frame} strokeWidth="5" />
        <rect x="140" y="272" width="310" height="8" rx="2" fill={colors.frame} />

        {/* The person: stands at the window; puts a jacket on while Spotly thinks; walks to the door at the end */}
        <g className="scene-person" fill={colors.person}>
          <g className="scene-breathe">
            <circle cx="112" cy="179" r="14" />
            <path d="M92 318 L94 250 Q90 206 112 192 Q134 206 130 250 L132 318 L119 318 L114 262 L110 262 L105 318Z" />
          </g>
          {/* The jacket appears while thinking (a lighter coat over the body) */}
          <path
            className="scene-jacket"
            d="M95 252 Q91 210 112 196 Q133 210 129 252 L127 280 L97 280Z"
            fill={night ? "#3d3d44" : "#5c5c58"}
            opacity="0"
          />
          {/* The arm: hangs down, and swings up into a sleeve while thinking */}
          <path className="scene-arm" d="M126 206 Q140 230 134 262" stroke={colors.person} strokeWidth="9" strokeLinecap="round" fill="none" />
        </g>
      </svg>

      {/* What Spotly is doing, in words */}
      <p
        className={`absolute inset-x-0 bottom-4 text-center text-sm font-medium transition-opacity ${
          stage === "thinking" ? "opacity-100" : "opacity-0"
        } ${night ? "text-white/80" : "text-muted"}`}
        aria-live="polite"
      >
        {STEPS[step]}
      </p>
    </div>
  );
}

/** How long the "found" ending plays before the card shows (0 if the user prefers less motion). */
export function foundSceneMs(): number {
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return 0;
  return 900;
}
