import { cacheLife } from "next/cache";
import { parseWeather, type OpenMeteoResponse, type Weather } from "./weather-parse";

// Tbilisi city center
const LATITUDE = 41.7151;
const LONGITUDE = 44.8271;

const URL =
  "https://api.open-meteo.com/v1/forecast" +
  `?latitude=${LATITUDE}&longitude=${LONGITUDE}` +
  "&current=temperature_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,is_day" +
  "&hourly=precipitation&past_days=2&forecast_days=1" + // last 48 h of rain, for muddy paths
  "&daily=sunrise,sunset" + // for the waiting scene's window: morning, day, sunset, night
  "&timezone=Asia%2FTbilisi";

/**
 * Tbilisi weather right now, or null if Open-Meteo can't be reached.
 *
 * "use cache" + cacheLife: Next.js keeps the result and calls Open-Meteo again at most
 * every 30 minutes, no matter how many people open the site. Weather doesn't change faster than that,
 * and it keeps us well inside Open-Meteo's free limits.
 */
export async function getWeather(): Promise<Weather | null> {
  "use cache";
  cacheLife({ stale: 5 * 60, revalidate: 30 * 60, expire: 60 * 60 });

  try {
    const response = await fetch(URL);
    if (!response.ok) return null;
    return parseWeather((await response.json()) as OpenMeteoResponse);
  } catch {
    // No internet, Open-Meteo down, unexpected format... Spotly still works, just without weather.
    return null;
  }
}
