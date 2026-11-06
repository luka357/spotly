import { Suspense } from "react";
import { getWeather } from "@/lib/weather";
import type { Weather } from "@/lib/weather-parse";
import { CloudIcon, MoonIcon, RainIcon, SnowIcon, StormIcon, SunIcon } from "./icons";

type Variant = "home" | "chat";

// Real Tbilisi weather from Open-Meteo (cached 30 min, see lib/weather.ts).
// "home": full chip "22° Sunny · Tbilisi".
// "chat": phones show just "22°" (no chip), wide screens a chip "22° Sunny".
// While loading, an empty chip of the same size keeps the layout from jumping.
export function WeatherChip({ variant = "home" }: { variant?: Variant }) {
  return (
    <Suspense fallback={<span className="inline-block h-9 w-16 rounded-full" aria-hidden="true" />}>
      <WeatherChipContent variant={variant} />
    </Suspense>
  );
}

async function WeatherChipContent({ variant }: { variant: Variant }) {
  const weather = await getWeather();
  if (!weather) return null; // weather unavailable: show nothing rather than something wrong

  if (variant === "chat") {
    return (
      <span
        className="inline-flex h-9 items-center gap-1.5 rounded-full text-sm font-medium lg:gap-2 lg:border lg:border-line lg:bg-card lg:px-3.5"
        aria-label={`${weather.temperature}° ${weather.label} in Tbilisi`}
      >
        <WeatherIcon weather={weather} />
        {weather.temperature}°<span className="hidden lg:inline">{weather.label}</span>
      </span>
    );
  }

  return (
    // No icon on Home: the sun or moon sits next to the time of day instead (components/TimeOfDay.tsx)
    <span className="inline-flex h-9 items-center rounded-full border border-line bg-card px-3.5 text-sm font-medium">
      {weather.temperature}° {weather.label}
      <span className="hidden sm:inline">&nbsp;· Tbilisi</span>
    </span>
  );
}

function WeatherIcon({ weather }: { weather: Weather }) {
  const className = "size-4";
  switch (weather.kind) {
    case "clear":
      return weather.isDay ? <SunIcon className={className} /> : <MoonIcon className={className} />;
    case "rain":
      return <RainIcon className={className} />;
    case "snow":
      return <SnowIcon className={className} />;
    case "storm":
      return <StormIcon className={className} />;
    default: // partly cloudy, cloudy, fog
      return <CloudIcon className={className} />;
  }
}
