// Small helper shared by lib/ai.ts (the prompt) and lib/chat.ts (texts we write ourselves).

/**
 * Guesses the language from the alphabet, so even the smaller fallback model gets it right.
 * Georgian and Russian have their own letters; anything else we leave to the AI.
 */
export function guessLanguage(text: string): string {
  if (/[\u10A0-\u10FF]/.test(text)) return "Georgian";
  if (/[\u0400-\u04FF]/.test(text)) return "Russian";
  return "the same language as that message (most likely English)";
}

export function isEnglish(text: string): boolean {
  return guessLanguage(text).includes("English");
}
