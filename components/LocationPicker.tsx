"use client";

import { useState } from "react";
import { START_AREAS, isInTbilisi } from "@/lib/location";
import type { Transport } from "@/lib/transport";
import { NavigationIcon } from "./icons";
import { setWhere, useWhere } from "./where";

// GPS that doesn't answer within this time counts as failing: the area buttons show instead
export const GPS_TIMEOUT_MS = 8000;

type Status = "idle" | "finding" | "denied" | "failed" | "outside";

const FALLBACK_LINE: Record<Exclude<Status, "idle" | "finding">, string> = {
  denied: "Location is off. Pick your area:",
  failed: "Couldn't find you. Pick your area:",
  outside: "You seem to be outside Tbilisi. Pick your area:",
};

// Step 7: how they'll go. The distance limits themselves live in lib/transport.ts (MAX_KM).
const TRANSPORT_LABEL: Record<Transport, string> = { foot: "On foot", bus: "Bus", taxi: "Taxi", car: "My car" };

const pill = "inline-flex h-11 items-center whitespace-nowrap gap-2 rounded-full border border-line px-4 text-sm transition";

// "Use my location" (PLAN-week.md, steps 6 and 7). GPS first; denied, slow or outside Tbilisi → the area buttons.
// Once Spotly knows where: one tap for how they'll go (Skip = the taxi distance). Nothing is asked when the page
// opens: only after a tap. Everything lives in page memory (./where.ts); × forgets both.
// `centered`: Home on wide screens, where everything is centered
export function LocationPicker({ className = "", centered = false }: { className?: string; centered?: boolean }) {
  const row = centered ? "sm:justify-center" : "";
  const where = useWhere();
  const [status, setStatus] = useState<Status>("idle");

  function useGps() {
    if (!navigator.geolocation) return setStatus("failed");
    setStatus("finding");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const point = { lat: coords.latitude, lng: coords.longitude };
        if (!isInTbilisi(point)) return setStatus("outside");
        setWhere({ ...point, label: "Near you" });
        setStatus("idle");
      },
      (error) => setStatus(error.code === error.PERMISSION_DENIED ? "denied" : "failed"),
      { timeout: GPS_TIMEOUT_MS, maximumAge: 5 * 60_000, enableHighAccuracy: false },
    );
  }

  // A line and one row of buttons: the area buttons, or the transport buttons.
  // `data-picker-row`: while it's open, Home shows fewer chips (components/Suggestions.tsx).
  function choices(line: string, label: string, buttons: { key: string; text: string; onClick: () => void; quiet?: boolean }[]) {
    return (
      <div className={className}>
        <p className="text-sm text-muted">{line}</p>
        <ul data-picker-row className={`-mx-5 mt-1.5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 ${row}`} aria-label={label}>
          {buttons.map((button) => (
            <li key={button.key}>
              <button type="button" onClick={button.onClick} className={`${pill} shrink-0 hover:bg-chip ${button.quiet ? "text-muted" : ""}`}>
                {button.text}
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (where && where.transport === undefined) {
    const go = (transport: Transport | null) => setWhere({ ...where, transport });
    return choices(`${where.label}. How will you go?`, "How you'll go", [
      ...(Object.keys(TRANSPORT_LABEL) as Transport[]).map((t) => ({ key: t, text: TRANSPORT_LABEL[t], onClick: () => go(t) })),
      { key: "skip", text: "Skip", onClick: () => go(null), quiet: true },
    ]);
  }

  if (where) {
    return (
      <div className={`flex ${row} ${className}`}>
        <span className={`${pill} bg-chip pr-1`}>
          <NavigationIcon className="size-4 shrink-0" />
          {where.label}
          {where.transport && <span className="text-muted">· {TRANSPORT_LABEL[where.transport]}</span>}
          <button
            type="button"
            onClick={() => setWhere(null)}
            aria-label="Remove my location"
            className="grid size-9 place-items-center rounded-full text-lg leading-none text-muted transition hover:bg-line"
          >
            ×
          </button>
        </span>
      </div>
    );
  }

  if (status === "denied" || status === "failed" || status === "outside") {
    return choices(
      FALLBACK_LINE[status],
      "Areas",
      START_AREAS.map((area) => ({
        key: area.id,
        text: area.name,
        onClick: () => {
          setWhere({ lat: area.lat, lng: area.lng, label: area.name });
          setStatus("idle");
        },
      })),
    );
  }

  return (
    <div className={`flex ${row} ${className}`}>
      <button type="button" onClick={useGps} disabled={status === "finding"} className={`${pill} hover:bg-chip disabled:opacity-60`}>
        <NavigationIcon className="size-4 shrink-0" />
        {status === "finding" ? "Finding you..." : "Use my location"}
      </button>
    </div>
  );
}
