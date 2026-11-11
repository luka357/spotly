"use client";

import { Fragment, type ReactNode } from "react";
import { useRouter } from "next/navigation";

// Next.js 16 (cacheComponents) doesn't close a page you leave: it hides it and keeps its state, to show it again.
// For the chat that was wrong (Luka, 2026-11-11): pick a place, tap back to Home, tap the talk button → the OLD chat
// and place came back. `bfcacheId` changes on every new visit (a link or a button) and stays the same for the
// browser's own back/forward, so: a new visit = a fresh chat, the browser's back button = the chat as you left it.
export function FreshChat({ children }: { children: ReactNode }) {
  const { bfcacheId } = useRouter();
  return <Fragment key={bfcacheId}>{children}</Fragment>;
}
