// The suggestion chips on Home: ready-made messages that fit right now (Luka, 2026-11-05: "Rainy day,
// somewhere cozy" when it isn't raining makes no sense). Plain rules on the time, the day and the weather.
// Each chip is only a message for the chat, so it never promises a place: the rules and the AI still decide.

import type { WeatherKind } from "./weather-parse.ts";

export type SuggestionInput = {
  minutes: number; // Tbilisi time, minutes after midnight
  dayIndex: number; // 0 = Sunday ... 6 = Saturday
  weather: { kind: WeatherKind; temperature: number; isDay: boolean } | null;
};

const COUNT = 5;

/** Five chips, the most fitting first: one about the weather, some about the time, then classics. */
export function suggestionsFor({ minutes, dayIndex, weather }: SuggestionInput): string[] {
  const hour = Math.floor(minutes / 60);
  const lateNight = hour < 6; // 00:00–05:59
  const morning = hour >= 6 && hour < 11;
  const daytime = hour >= 11 && hour < 17;
  const evening = hour >= 17 && hour < 21;
  const weekend = dayIndex === 0 || dayIndex === 6;
  const dark = weather ? !weather.isDay : hour < 7 || hour >= 18;

  const chips: string[] = [];

  // 1. The weather (one chip, only when it's worth mentioning)
  const kind = weather?.kind;
  if (kind === "rain" || kind === "storm") chips.push(dark ? "Rainy night, somewhere warm" : "Rainy day, somewhere cozy");
  else if (kind === "snow") chips.push("Snowy day, warm and cozy");
  else if (kind === "fog") chips.push("Foggy out, a cozy café");
  else if (weather && kind === "clear" && !dark && weather.temperature >= 18) chips.push("Sunny terrace outside");
  else if (weather && kind === "clear" && !dark && weather.temperature < 8) chips.push("Cold out, a warm café");
  else if (weather && kind === "clear" && dark && !lateNight) chips.push("Clear night, view over the city");

  // 2. The time of day (and the weekend)
  if (lateNight) chips.push("Still open, late drinks", "Late-night coffee and work");
  else if (morning) chips.push("Coffee to start the day", "Quiet spot to work");
  else if (daytime) chips.push("Quiet spot to work", weekend ? "Weekend walk in a park" : "Lunch with a view");
  else if (evening) chips.push("Dinner date, nice view", "Drinks with friends tonight");
  else chips.push("Drinks with friends tonight", "Live music tonight");

  // 3. Classics, to fill up to five
  const classics = ["Cheap date idea", "Something fun with friends", "First date, nice view"];
  for (const chip of classics) {
    if (chips.length >= COUNT) break;
    if (!chips.includes(chip)) chips.push(chip);
  }
  return chips.slice(0, COUNT);
}
