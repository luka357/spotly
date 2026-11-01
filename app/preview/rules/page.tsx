import { Suspense } from "react";
import { connection } from "next/server";
import { places } from "@/lib/places";
import { rankPlaces, type Preferences, type WeatherNow } from "@/lib/rules";
import { getWeather } from "@/lib/weather";

// TEMPORARY page to try the rules from lib/rules.ts by hand.
// Open http://localhost:3000/preview/rules
// The form uses method="get", so your choices end up in the URL (?vibe=calm&sunny=on...).
export default function RulesPreview({ searchParams }: PageProps<"/preview/rules">) {
  return (
    <Suspense>
      <RulesPlayground searchParams={searchParams} />
    </Suspense>
  );
}

async function RulesPlayground({ searchParams }: Pick<PageProps<"/preview/rules">, "searchParams">) {
  await connection(); // uses the current time, so run per request
  const params = await searchParams;
  const get = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");

  const prefs: Preferences = {
    occasion: (get("occasion") || undefined) as Preferences["occasion"],
    vibe: (get("vibe") || undefined) as Preferences["vibe"],
    setting: (get("setting") || undefined) as Preferences["setting"],
    wantsView: get("view") === "on",
    wantsFood: get("food") === "on",
  };
  // "Use live weather" ticked → real Tbilisi weather from Open-Meteo instead of the checkboxes
  const useLive = get("live") === "on";
  const live = useLive ? await getWeather() : null;
  const manualWeather: WeatherNow = {
    isRaining: get("raining") === "on",
    isWindy: get("windy") === "on",
    isSunnyAndWarm: get("sunny") === "on",
    rainedInLast48h: get("rained48h") === "on",
  };
  const weather = live?.now ?? manualWeather;
  // "2026-11-07T15:00" from the form is Tbilisi time (+04:00). Empty = now.
  const time = get("time");
  const now = time ? new Date(`${time}+04:00`) : new Date();

  const results = rankPlaces(places, prefs, { now, weather });

  return (
    <main className="mx-auto max-w-4xl p-5">
      <h1 className="font-display text-3xl font-bold tracking-tight">Rules playground</h1>
      <p className="mt-1 text-muted">Pick wishes and weather, press Rank. Later the AI fills in the wishes.</p>

      <form method="get" className="mt-5 grid gap-4 rounded-3xl bg-card p-5 shadow-soft sm:grid-cols-2">
        <Select name="occasion" label="Occasion" value={get("occasion")} options={["work", "friends", "date", "relax", "fun"]} />
        <Select name="vibe" label="Vibe" value={get("vibe")} options={["calm", "moderate", "lively"]} />
        <Select name="setting" label="Inside / outside" value={get("setting")} options={["indoor", "outdoor"]} />
        <label className="flex flex-col gap-1 text-sm font-medium">
          Time (Tbilisi, empty = now)
          <input type="datetime-local" name="time" defaultValue={time} className="h-11 rounded-xl border border-line px-3" />
        </label>

        <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <legend className="mb-1 font-medium">Wishes</legend>
          <Check name="view" label="Wants a view" checked={prefs.wantsView} />
          <Check name="food" label="Wants food" checked={prefs.wantsFood} />
        </fieldset>
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <legend className="mb-1 font-medium">Weather</legend>
          <Check name="raining" label="Raining" checked={weather.isRaining} />
          <Check name="windy" label="Strong wind" checked={weather.isWindy} />
          <Check name="sunny" label="Sunny & warm" checked={weather.isSunnyAndWarm} />
          <Check name="rained48h" label="Rained in last 48h" checked={weather.rainedInLast48h} />
          <Check name="live" label="Use live weather (ignores the boxes)" checked={useLive} />
        </fieldset>

        <button type="submit" className="h-12 rounded-full bg-accent font-semibold sm:col-span-2">
          Rank
        </button>
      </form>

      {useLive && (
        <p className="mt-6 rounded-2xl bg-chip p-4 text-sm">
          {live
            ? `Live Tbilisi weather: ${live.temperature}° ${live.label} → ${JSON.stringify(live.now)}`
            : "Live weather unavailable (Open-Meteo didn't answer), using the boxes."}
        </p>
      )}

      <p className="mt-6 text-sm text-muted">
        {results.length} of {places.length} places pass the filters. Top 10:
      </p>
      <ol className="mt-3 flex flex-col gap-2">
        {results.slice(0, 10).map((r, i) => (
          <li key={r.place.id} className="rounded-2xl bg-card p-4 shadow-soft">
            <div className="flex items-baseline justify-between gap-3">
              <strong>
                {i + 1}. {r.place.name}
              </strong>
              <span className="font-mono text-sm">score {r.score}</span>
            </div>
            <p className="text-sm text-muted">
              {r.place.category} · {r.place.setting} · {r.place.vibe}
              {r.place.view ? " · view" : ""} · {r.openStatus?.label ?? "hours unknown"}
            </p>
            {r.reasons.length > 0 && <p className="mt-1 text-sm">✓ {r.reasons.join(" · ")}</p>}
            {r.warnings.length > 0 && <p className="mt-1 text-sm text-accent">! {r.warnings.join(" · ")}</p>}
          </li>
        ))}
      </ol>
    </main>
  );
}

function Select({ name, label, value, options }: { name: string; label: string; value: string; options: string[] }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium">
      {label}
      <select name={name} defaultValue={value} className="h-11 rounded-xl border border-line bg-card px-3">
        <option value="">any</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

function Check({ name, label, checked }: { name: string; label: string; checked?: boolean }) {
  return (
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" name={name} defaultChecked={checked} className="size-4 accent-[#FF6A3D]" />
      {label}
    </label>
  );
}
