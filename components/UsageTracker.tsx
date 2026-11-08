"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { sendEvent } from "@/lib/track";

// Notes which page opened, and every tap on an element marked with `data-track="..."`.
// The place it's about comes from the nearest `data-track-place="..."` (the tapped element or a box around it).
// One listener for the whole app, so the components only need the two attributes.
export function UsageTracker() {
  const page = usePathname();

  useEffect(() => {
    sendEvent({ type: "open", page, wide: window.innerWidth >= 1024 });
  }, [page]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (!(event.target instanceof Element)) return;
      const tapped = event.target.closest<HTMLElement>("[data-track]");
      if (!tapped) return;
      const place = tapped.closest<HTMLElement>("[data-track-place]")?.dataset.trackPlace;
      sendEvent({ type: "tap", what: tapped.dataset.track, place });
    }
    // "capture": we hear the tap before anything else handles it
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return null;
}
