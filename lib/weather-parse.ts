import type { WeatherNow } from "./rules.ts";

// Turns Open-Meteo's raw numbers into what Spotly cares about.
// Pure functions (no fetching), so they're easy to test. Fetching lives in lib/weather.ts.

/** The parts of Open-Meteo's response we ask for (see the URL in lib/weather.ts). */
export type OpenMeteoResponse = {
  current: {
    time: string; // local Tbilisi time, e.g. "2026-11-01T23:30"
    temperature_2m: number; // °C
    precipitation: number; // mm in the last 15 minutes
    weather_code: number; // WMO code, see describe() below
    wind_speed_10m: number; // km/h
    wind_gusts_10m: number; // km/h
    is_day: number; // 1 = day, 0 = night
  };
  hourly: {
    time: string[];
    precipitation: (number | null)[]; // mm per hour
  };
  // Today's sunrise and sunset, local time like "2026-11-05T07:31" (first entry = today)
  daily?: { sunrise: string[]; sunset: string[] };
};

export type WeatherKind = "clear" | "partly-cloudy" | "cloudy" | "fog" | "rain" | "snow" | "storm";

export type Weather = {
  temperature: number; // rounded °C
  label: string; // "Sunny", "Rainy"...
  kind: WeatherKind; // which icon to show
  isDay: boolean;
  sunrise: number | null; // minutes after midnight, Tbilisi time (e.g. 451 = 07:31), null if unknown
  sunset: number | null;
  now: WeatherNow; // what lib/rules.ts uses
};

// Thresholds. Tweak here if they feel wrong in real life.
const STRONG_WIND_KMH = 35; // around "strong breeze": umbrellas and napkins fly away
const STRONG_GUSTS_KMH = 55;
const WARM_ENOUGH_C = 18;
const MUDDY_AFTER_MM = 2; // total rain in the last 48 h that leaves paths muddy

export function parseWeather(data: OpenMeteoResponse): Weather {
  const c = data.current;
  const { kind, label } = describe(c.weather_code, c.is_day === 1);

  const isRaining = kind === "rain" || kind === "snow" || kind === "storm" || c.precipitation > 0.1;
  const isWindy = c.wind_speed_10m >= STRONG_WIND_KMH || c.wind_gusts_10m >= STRONG_GUSTS_KMH;
  const isSunnyAndWarm = c.is_day === 1 && kind === "clear" && c.temperature_2m >= WARM_ENOUGH_C;

  return {
    temperature: Math.round(c.temperature_2m),
    label,
    kind,
    isDay: c.is_day === 1,
    sunrise: toMinutes(data.daily?.sunrise[0]),
    sunset: toMinutes(data.daily?.sunset[0]),
    now: {
      isRaining,
      isWindy,
      isSunnyAndWarm,
      rainedInLast48h: rainInLast48h(data) >= MUDDY_AFTER_MM,
    },
  };
}

/** Total rain (mm) in the 48 hours before the current time. */
export function rainInLast48h(data: OpenMeteoResponse): number {
  // Times are local strings like "2026-11-01T23:00". Same format, so we can compare them as dates.
  const now = toMs(data.current.time);
  const from = now - 48 * 60 * 60 * 1000;

  let total = 0;
  data.hourly.time.forEach((time, i) => {
    const t = toMs(time);
    if (t > from && t <= now) total += data.hourly.precipitation[i] ?? 0;
  });
  return Math.round(total * 10) / 10;
}

// "2026-11-05T07:31" → 451 (minutes after midnight). null if missing.
function toMinutes(localTime: string | undefined): number | null {
  const match = localTime?.match(/T(\d{2}):(\d{2})/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

// Both times are in the same zone, so pretending they're UTC is fine for differences.
const toMs = (localTime: string) => new Date(`${localTime}Z`).getTime();

/** WMO weather code → our icon kind and a short label. */
export function describe(code: number, isDay: boolean): { kind: WeatherKind; label: string } {
  if (code === 0) return { kind: "clear", label: isDay ? "Sunny" : "Clear" };
  if (code === 1) return { kind: "clear", label: isDay ? "Mostly sunny" : "Mostly clear" };
  if (code === 2) return { kind: "partly-cloudy", label: "Partly cloudy" };
  if (code === 3) return { kind: "cloudy", label: "Cloudy" };
  if (code === 45 || code === 48) return { kind: "fog", label: "Foggy" };
  if (code >= 51 && code <= 57) return { kind: "rain", label: "Drizzle" };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { kind: "rain", label: "Rainy" };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { kind: "snow", label: "Snowy" };
  if (code >= 95 && code <= 99) return { kind: "storm", label: "Stormy" };
  return { kind: "cloudy", label: "Cloudy" }; // unknown code: a safe, neutral guess
}
