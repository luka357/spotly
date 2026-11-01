import { SunIcon } from "./icons";

// Static for now. In PLAN section 3 this gets real data from Open-Meteo.
// "home": full chip "22° Sunny · Tbilisi".
// "chat": phones show just "22°" (no chip), wide screens a chip "22° Sunny".
export function WeatherChip({ variant = "home" }: { variant?: "home" | "chat" }) {
  if (variant === "chat") {
    return (
      <span className="inline-flex h-9 items-center gap-1.5 rounded-full text-sm font-medium lg:gap-2 lg:border lg:border-line lg:bg-card lg:px-3.5">
        <SunIcon className="size-4" />
        22°<span className="hidden lg:inline">Sunny</span>
      </span>
    );
  }

  return (
    <span className="inline-flex h-9 items-center gap-2 rounded-full border border-line bg-card px-3.5 text-sm font-medium">
      <SunIcon className="size-4" />
      22° Sunny · Tbilisi
    </span>
  );
}
