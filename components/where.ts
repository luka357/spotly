"use client";

import { useSyncExternalStore } from "react";
import type { Point } from "@/lib/distance";
import type { Transport } from "@/lib/transport";

// Where the user is, for this conversation: kept in page memory only (a variable in this tab's JavaScript).
// Never localStorage or sessionStorage, never the usage notes. It survives going from Home to the chat
// (no page reload), and is gone after a reload or when the tab closes. The × button removes it.
// label: "Near you" or the area's name. transport (step 7): not asked yet (undefined), Skip (null), or a way of going.
export type Where = Point & { label: string; transport?: Transport | null };

let current: Where | null = null;
const listeners = new Set<() => void>();

export function setWhere(where: Where | null) {
  current = where;
  listeners.forEach((listener) => listener());
}

/** The point to send with a message, or null (then there's no distance limit, like before). */
export function whereNow(): Point | null {
  return current && { lat: current.lat, lng: current.lng };
}

/** How they'll go, to send with a message. Not answered or Skip → null: the server uses the taxi distance. */
export function transportNow(): Transport | null {
  return current?.transport ?? null;
}

/** The current point, and the component updates when it changes. */
export function useWhere(): Where | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => null, // the server never knows where the user is
  );
}
