"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { unlockSound } from "./voice";

// The talk button on Home: opens the chat already listening. The tap also unlocks sound, because
// iPhones only allow audio that starts from a tap, and the chat page has had no tap of its own yet.
export function TalkLink({ className, children }: { className: string; children: ReactNode }) {
  return (
    <Link href="/chat?talk=1" data-track="talk" aria-label="Talk to Spotly" className={className} onClick={unlockSound}>
      {children}
    </Link>
  );
}
