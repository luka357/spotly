"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isMainlyGeorgian } from "@/lib/language";

// Live captions: the browser turns speech into text while the user talks (Web Speech API, built into
// Chrome and Safari, free, no Gemini limit). The words show up in the input box as they're spoken,
// and when the user stops talking, the text is sent like a typed message.
// Note: Chrome sends the audio to Google's speech service to do this.
//
// Not every browser has it (Firefox doesn't), and some don't know Georgian. Then `onFail` is called
// and the chat falls back to recording the audio and letting Gemini listen (components/voice.ts).

export type VoiceLanguage = "ka" | "en";

const SILENCE_AFTER_SPEECH_MS = 2_000; // no new words for this long after talking → done, send it (1.5 s cut people off)
const NO_SPEECH_MS = 8_000; // nothing said at all → stop, send nothing
const MAX_LISTENING_MS = 30_000;

// Errors that mean "captions can't work here": switch to recording instead
const FALLBACK_ERRORS = ["language-not-supported", "network", "service-not-allowed", "audio-capture"];

// The parts of the Web Speech API we use. (TypeScript doesn't know Chrome's "webkit" version.)
type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionClass = new () => Recognition;

function getRecognition(): RecognitionClass | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export type CaptionsHandlers = {
  onDone: (text: string | null) => void; // the user finished talking (null: nothing was said)
  onFail: (reason: string) => void; // captions can't work here: the chat then tries the normal mic way
};

export function useLiveCaptions() {
  const [listening, setListening] = useState(false);
  const [text, setText] = useState(""); // what has been heard so far, updated live
  const finishRef = useRef<(() => void) | null>(null); // stop and send what we have
  const cancelRef = useRef<(() => void) | null>(null); // stop quietly, send nothing (leaving the page)

  const supported = useCallback(() => getRecognition() !== null, []);

  /** Starts listening in the given language. */
  const start = useCallback((language: VoiceLanguage, { onDone, onFail }: CaptionsHandlers) => {
    const Recognition = getRecognition();
    if (!Recognition) return onFail("not-supported");

    const recognition = new Recognition();
    recognition.lang = language === "ka" ? "ka-GE" : "en-US";
    recognition.continuous = true; // keep listening through short pauses; we decide when it's done
    recognition.interimResults = true; // give us the words while they're still being spoken

    let heard = "";
    let finished = false;
    let quietTimer: ReturnType<typeof setTimeout> | undefined;
    const noSpeechTimer = setTimeout(() => finish(), NO_SPEECH_MS);
    const maxTimer = setTimeout(() => finish(), MAX_LISTENING_MS);

    // quiet: stop without telling anyone (the page is closing), not "the user is done"
    function finish(failReason?: string, quiet = false) {
      if (finished) return;
      finished = true;
      clearTimeout(quietTimer);
      clearTimeout(noSpeechTimer);
      clearTimeout(maxTimer);
      finishRef.current = cancelRef.current = null;
      recognition.onresult = recognition.onerror = recognition.onend = null;
      recognition.abort();
      setListening(false);
      setText("");
      if (quiet) return;
      if (failReason) onFail(failReason);
      else onDone(heard.trim() || null);
    }

    recognition.onresult = (event) => {
      // All results so far, finished and still-changing ones, joined into one sentence
      heard = Array.from(event.results, (result) => result[0].transcript).join(" ").replace(/\s+/g, " ");
      setText(heard.trim());
      clearTimeout(noSpeechTimer);
      clearTimeout(quietTimer);
      quietTimer = setTimeout(() => finish(), SILENCE_AFTER_SPEECH_MS);
    };
    recognition.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return finish();
      if (event.error === "not-allowed" || FALLBACK_ERRORS.includes(event.error)) return finish(event.error);
      finish();
    };
    // Some browsers (Safari) stop by themselves after a pause: then we're done
    recognition.onend = () => finish();

    finishRef.current = () => finish();
    cancelRef.current = () => finish(undefined, true);
    setText("");
    setListening(true);
    try {
      recognition.start();
    } catch {
      finish("not-supported");
    }
  }, []);

  /** The user tapped the button again: send what we have right away. */
  const stop = useCallback(() => finishRef.current?.(), []);

  /** Stops listening without sending anything. */
  const cancel = useCallback(() => cancelRef.current?.(), []);

  // Leaving the page while listening: stop the microphone, quietly
  useEffect(() => () => cancelRef.current?.(), []);

  return { listening, text, supported, start, stop, cancel };
}

/** The first guess, before the user has said anything: Georgian if the phone or browser lists Georgian. */
export function guessLanguage(): VoiceLanguage {
  if (typeof navigator === "undefined") return "ka";
  return navigator.languages.some((l) => l.toLowerCase().startsWith("ka")) ? "ka" : "en";
}

/** The microphone's language from what the user typed or said last: Georgian letters → Georgian. */
export function languageOf(text: string): VoiceLanguage {
  return isMainlyGeorgian(text) ? "ka" : "en"; // "მინდა chill ადგილი" → Georgian
}
