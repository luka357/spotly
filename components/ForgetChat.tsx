"use client";

import { useEffect } from "react";
import { forgetChat } from "@/lib/chat-memory";

// On Home: the last chat is over. The next chip or message starts a fresh one (lib/chat-memory.ts).
export function ForgetChat() {
  useEffect(() => forgetChat(), []);
  return null;
}
