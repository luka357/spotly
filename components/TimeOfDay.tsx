import { Suspense } from "react";
import { connection } from "next/server";
import { tbilisiTime } from "@/lib/hours";
import { dayPart } from "@/lib/sky";
import { getWeather } from "@/lib/weather";
import { MoonIcon, SunIcon } from "./icons";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "morning" 05–12, "afternoon" 12–17, "evening" 17–21, "night" 21–05 (Tbilisi time). */
export function partOfDay(minutes: number): string {
  const hour = Math.floor(minutes / 60);
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "night";
}

// "Saturday afternoon" on the Home screen, in Tbilisi time, with a sun or a moon next to it.
export function TimeOfDay({ className }: { className?: string }) {
  return (
    // Fallback keeps the line's height while the time is worked out (avoids a jump).
    <Suspense fallback={<p className={className}>&nbsp;</p>}>
      <TimeOfDayText className={className} />
    </Suspense>
  );
}

async function TimeOfDayText({ className }: { className?: string }) {
  await connection(); // the current time must be read per request, not at build time
  const { dayIndex, minutes } = tbilisiTime(new Date());
  const weather = await getWeather();
  // Dark outside (from today's real sunset and sunrise, if we have them) → moon
  const dark = dayPart(minutes, weather?.sunrise ?? null, weather?.sunset ?? null) === "night";
  const Icon = dark ? MoonIcon : SunIcon;
  return (
    <p className={`flex items-center gap-1.5 ${className ?? ""}`}>
      <Icon className="size-4" />
      {DAY_NAMES[dayIndex]} {partOfDay(minutes)}
    </p>
  );
}
