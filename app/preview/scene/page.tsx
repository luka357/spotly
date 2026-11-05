import { WaitingScene } from "@/components/WaitingScene";
import type { DayPart } from "@/lib/sky";
import type { WeatherKind } from "@/lib/weather-parse";

// TEMPORARY page: the waiting scene in every part of the day and weather. Delete before shipping.
// Open http://localhost:3000/preview/scene
const PARTS: DayPart[] = ["morning", "day", "sunset", "night"];
const WEATHER: WeatherKind[] = ["clear", "partly-cloudy", "rain", "snow", "fog"];

export default function ScenePreview() {
  return (
    <main className="flex flex-col gap-10 p-6">
      <h1 className="font-display text-2xl font-bold">Waiting scene</h1>
      {WEATHER.map((kind) => (
        <section key={kind}>
          <h2 className="mb-3 text-sm font-semibold text-muted">{kind}</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {PARTS.map((part) => (
              <div key={part}>
                <div className="aspect-[19/12]">
                  <WaitingScene stage={part === "night" ? "thinking" : "idle"} sky={{ kind, isDay: null, sunrise: null, sunset: null }} forcePart={part} />
                </div>
                <p className="mt-1.5 text-sm text-muted">{part}</p>
              </div>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
