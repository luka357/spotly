import type { AudioClip } from "./ai.ts";

// Checks a voice recording sent by the browser. Never trust what comes from outside.
// Used by /api/transcribe and /api/chat.

const MAX_AUDIO_BASE64 = 1_500_000; // ~1 MB of audio: far more than 30 seconds of speech
// Recording formats browsers make → the names Gemini knows (Safari on iPhone records "audio/mp4")
const AUDIO_TYPES: Record<string, string> = {
  "audio/webm": "audio/webm",
  "audio/ogg": "audio/ogg",
  "audio/mp4": "audio/m4a",
  "audio/m4a": "audio/m4a",
  "audio/aac": "audio/aac",
  "audio/wav": "audio/wav",
};

/** The recording if it's a known audio type, base64 and not too big; otherwise null. */
export function readAudio(raw: unknown): AudioClip | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { mimeType, data } = raw as Record<string, unknown>;
  if (typeof mimeType !== "string" || typeof data !== "string") return null;
  const type = AUDIO_TYPES[mimeType.split(";")[0].trim().toLowerCase()]; // "audio/webm;codecs=opus" → "audio/webm"
  if (!type || !data || data.length > MAX_AUDIO_BASE64 || !/^[A-Za-z0-9+/]+=*$/.test(data)) return null;
  return { mimeType: type, data };
}
