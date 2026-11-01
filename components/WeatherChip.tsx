import { SunIcon } from "./icons";

// Static for now. In PLAN section 3 this gets real data from Open-Meteo.
export function WeatherChip() {
  return (
    <span className="inline-flex h-9 items-center gap-2 rounded-full border border-line bg-card px-3.5 text-sm font-medium">
      <SunIcon className="size-4" />
      22° Sunny · Tbilisi
    </span>
  );
}
