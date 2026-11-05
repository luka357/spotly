// Which part of the day it is in Tbilisi, for the waiting scene's window (components/WaitingScene.tsx).
// Uses today's real sunrise and sunset from Open-Meteo when we have them, otherwise rough fixed hours.

export type DayPart = "morning" | "day" | "sunset" | "night";

const MORNING_MINUTES = 2 * 60; // the first 2 hours after sunrise look like morning
const SUNSET_MINUTES = 90; // the last 1.5 hours before sunset look like sunset
const AFTER_SUNSET_MINUTES = 20; // dusk: still a sunset sky just after the sun is gone

/** minutes: Tbilisi time, minutes after midnight. sunrise/sunset: same, or null if unknown. */
export function dayPart(minutes: number, sunrise: number | null, sunset: number | null): DayPart {
  const rise = sunrise ?? 7 * 60;
  const set = sunset ?? 18 * 60;
  if (minutes < rise || minutes >= set + AFTER_SUNSET_MINUTES) return "night";
  if (minutes < rise + MORNING_MINUTES) return "morning";
  if (minutes >= set - SUNSET_MINUTES) return "sunset";
  return "day";
}
