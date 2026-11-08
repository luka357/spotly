// Remembers the conversation in this browser tab (sessionStorage), so a reload brings back the same chat and the
// same place, without asking the AI again. Why (a friend's test, 2026-11-08): on an iPhone, coming back from Google
// Maps often reloads the page. The chat then sent its first message again and showed a DIFFERENT place.
//
// Saved together with the page address (/chat?q=...): a different address is a different chat.
// Home forgets it (<ForgetChat />): going back Home and tapping a chip starts fresh, even the same chip.
// sessionStorage can be blocked (private mode): then nothing is remembered and the chat works as before.

const KEY = "spotly-chat";

export function saveChat<T>(address: string, state: T) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ address, state }));
  } catch {
    // Full or blocked: not remembering is fine
  }
}

/** The saved chat for this address, or null. */
export function loadChat<T>(address: string): T | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    return saved?.address === address ? (saved.state as T) : null;
  } catch {
    return null;
  }
}

export function forgetChat() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to forget
  }
}
