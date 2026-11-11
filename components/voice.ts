"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AudioClip } from "@/lib/ai";

// Voice in the browser, with what browsers already have (no library):
// - useRecorder: the microphone → a short recording (MediaRecorder), sent to /api/chat
// - useSpeaker: Spotly's answer → speech from /api/speak, played with one shared audio player

const MAX_RECORDING_MS = 30_000; // stop by itself after 30 seconds
const MIN_RECORDING_BYTES = 1_000; // shorter than this is an accidental tap, not speech

// End of speech: once the user has talked, this much quiet means "I'm done" → send by itself.
// (1.5 s cut people off while they thought mid-sentence: "...წასვლა სადმე, რომ", Luka's phone, 2026-11-11)
const SILENCE_AFTER_SPEECH_MS = 2_000;
const NO_SPEECH_MS = 8_000; // nothing said at all for this long → stop, send nothing
const MIN_SPEECH_MS = 250; // loud for at least this long = real talking (not a cough or a click)
const CALIBRATE_MS = 300; // the first moment: measure the room's background noise

// The first type the browser can record. Chrome and Firefox: webm/ogg; Safari (iPhone): mp4.
const RECORDING_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];

export type RecorderState = "idle" | "recording";

export function useRecorder() {
  const [state, setState] = useState<RecorderState>("idle");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const finishRef = useRef<((clip: AudioClip | null) => void) | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const discardRef = useRef(false); // nobody talked: throw the recording away
  // Called with the recording when it stops by itself (after 30 s)
  const onAutoStopRef = useRef<((clip: AudioClip | null) => void) | null>(null);

  /** Asks for the microphone and starts recording. Throws if the user (or the browser) says no. */
  const start = useCallback(async (onAutoStop: (clip: AudioClip | null) => void) => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = RECORDING_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    chunksRef.current = [];
    discardRef.current = false;
    onAutoStopRef.current = onAutoStop;

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop()); // the browser's "mic in use" dot goes away
      if (timerRef.current) clearTimeout(timerRef.current);
      setState("idle");
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mimeType || "audio/webm" });
      const clip = discardRef.current || blob.size < MIN_RECORDING_BYTES ? null : { mimeType: blob.type, data: await toBase64(blob) };
      // Stopped by the user → stop() is waiting for it; stopped by the timer → onAutoStop gets it
      const finish = finishRef.current ?? onAutoStopRef.current;
      finishRef.current = null;
      finish?.(clip);
    };

    recorder.start();
    recorderRef.current = recorder;
    setState("recording");
    timerRef.current = setTimeout(() => {
      if (recorder.state === "recording") recorder.stop();
    }, MAX_RECORDING_MS);
    // Listen to the volume and stop by itself when the user is done talking
    const stopListening = await watchForEndOfSpeech(stream, (spoke) => {
      if (recorder.state !== "recording") return;
      discardRef.current = !spoke;
      recorder.stop();
    });
    recorder.addEventListener("stop", stopListening);
  }, []);

  /** Stops recording and gives back the recording (null if it was too short). */
  const stop = useCallback((): Promise<AudioClip | null> => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state !== "recording") return Promise.resolve(null);
    return new Promise((resolve) => {
      finishRef.current = resolve;
      recorder.stop();
    });
  }, []);

  /** Stops recording without sending anything (e.g. leaving the page). */
  const cancel = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder?.state === "recording") {
      finishRef.current = () => {}; // nobody waits for this recording
      recorder.stop();
    }
  }, []);

  // Leaving the page while recording: let go of the microphone
  useEffect(() => cancel, [cancel]);

  return { state, start, stop, cancel };
}

export type SideRecording = { stop: () => Promise<AudioClip | null>; cancel: () => void };

/**
 * A plain recording that runs next to the live captions: the captions show the words while the user talks, and
 * afterwards Gemini listens to this recording to get the language right (the captions had to guess it).
 * null if the microphone can't be shared like that (some phones): then the captions work alone.
 */
export async function recordAlongside(): Promise<SideRecording | null> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = RECORDING_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    const stopped = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop()); // let go of the microphone
        resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" }));
      };
    });
    recorder.start();
    const timer = setTimeout(() => recorder.state === "recording" && recorder.stop(), MAX_RECORDING_MS);
    const end = () => {
      clearTimeout(timer);
      if (recorder.state === "recording") recorder.stop();
      return stopped;
    };
    return {
      stop: async () => {
        const blob = await end();
        return blob.size < MIN_RECORDING_BYTES ? null : { mimeType: blob.type, data: await toBase64(blob) };
      },
      cancel: () => void end(),
    };
  } catch {
    return null;
  }
}

/**
 * Watches the microphone's volume. Calls `onDone(true)` after the user talked and then was quiet for
 * a moment, or `onDone(false)` if nobody said anything. Returns a function that stops watching.
 * If the browser won't let us measure (no Web Audio), it does nothing: the user taps to send instead.
 */
async function watchForEndOfSpeech(stream: MediaStream, onDone: (spoke: boolean) => void): Promise<() => void> {
  let context: AudioContext;
  try {
    context = sharedContext ??= new AudioContext();
    if (context.state === "suspended") await context.resume();
    if (context.state !== "running") return () => {};
  } catch {
    return () => {};
  }

  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  const source = context.createMediaStreamSource(stream);
  source.connect(analyser);
  const samples = new Float32Array(analyser.fftSize);

  const startedAt = performance.now();
  // The room's background loudness, measured at the start. The QUIETEST moment, not the loudest: people often start
  // talking right after the tap, and taking their voice for "the room" made normal talking count as quiet
  // (the recording then stopped mid-sentence).
  let noise = Infinity;
  let loudSince: number | null = null; // when the current loud stretch began
  let spoke = false;
  let quietSince = performance.now();

  const timer = setInterval(() => {
    // How loud is it right now? (RMS: the average size of the sound wave, 0 = silence)
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const sample of samples) sum += sample * sample;
    const level = Math.sqrt(sum / samples.length);
    const now = performance.now();

    if (now - startedAt < CALIBRATE_MS) {
      noise = Math.min(noise, level);
      return;
    }
    // Clearly louder than the room, but never a bar so high that normal talking falls under it
    const isLoud = level > Math.max(0.015, Math.min(noise * 2.5, 0.05));

    if (isLoud) {
      loudSince ??= now;
      if (now - loudSince >= MIN_SPEECH_MS) spoke = true;
      quietSince = now;
    } else {
      loudSince = null;
      if (spoke && now - quietSince >= SILENCE_AFTER_SPEECH_MS) finish(true);
      else if (!spoke && now - startedAt >= NO_SPEECH_MS) finish(false);
    }
  }, 50);

  let finished = false;
  function finish(didSpeak: boolean) {
    if (finished) return;
    stop();
    onDone(didSpeak);
  }
  function stop() {
    finished = true;
    clearInterval(timer);
    source.disconnect();
  }
  return stop;
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    // The result looks like "data:audio/webm;base64,AAAA...": keep only the part after the comma
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// ---------- Speaking ----------

const MUTED_KEY = "spotly-muted";
// A tiny silent WAV. Playing it during a tap "unlocks" sound on iPhones, which only allow audio
// that starts from a tap. Our real answer arrives seconds later, so we unlock first.
const SILENCE =
  "data:audio/wav;base64,UklGRsQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YaAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

// One audio player and one volume meter for the whole visit. iPhones only let them work after a tap;
// once unlocked they stay unlocked, also on the next page and when Spotly opens the mic by itself.
let sharedAudio: HTMLAudioElement | null = null;
let sharedContext: AudioContext | null = null;

function audio(): HTMLAudioElement {
  sharedAudio ??= new Audio();
  return sharedAudio;
}

/** Call during a tap: lets sound play and the volume meter work later, without another tap. */
export function unlockSound() {
  const element = audio();
  element.src = SILENCE;
  element.play().catch(() => {});
  // Same for the browser's own voice (used for English if Gemini's voice limit is used up)
  if ("speechSynthesis" in window) {
    const silent = new SpeechSynthesisUtterance("");
    silent.volume = 0;
    speechSynthesis.speak(silent);
  }
  try {
    sharedContext ??= new AudioContext();
    sharedContext.resume().catch(() => {});
  } catch {
    // No Web Audio: the user taps to send instead
  }
}

export function useSpeaker() {
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const endSpeechRef = useRef<(() => void) | null>(null); // ends the wait of the sentence being read
  const turnRef = useRef(0); // each answer gets a number; an older answer that arrives late stays quiet

  // Remember "muted" in this browser. Storage can be blocked (private mode), so it's only a nice extra.
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the browser after the first render
      setMuted(localStorage.getItem(MUTED_KEY) === "1");
    } catch {}
    // Chrome loads its voice list a moment after the page opens: ask for it now, so the right
    // English voice is known by the time the first answer arrives (otherwise Chrome picks its own)
    if ("speechSynthesis" in window) speechSynthesis.getVoices();
  }, []);

  /** Stops talking right away (e.g. the user starts speaking or sends a new message). */
  const stop = useCallback(() => {
    turnRef.current++;
    sharedAudio?.pause();
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    endSpeechRef.current?.();
    setSpeaking(false);
  }, []);

  /** Call during a tap (click / send): stops talking and lets the answer play later on iPhones. */
  const unlock = useCallback(() => {
    stop();
    unlockSound();
  }, [stop]);

  /**
   * Reads the text aloud (unless muted). Quietly does nothing if it fails: the text is on screen anyway.
   * Always Spotly's own voice first (Gemini "Kore" via /api/speak), so Georgian and English sound the same.
   * Gemini's free voice limit is small (~20 a day): when it's used up, English falls back to a female
   * browser voice; Georgian stays silent (browsers have no Georgian voice).
   * The promise ends when Spotly has finished talking (or couldn't, or was stopped).
   */
  const say = useCallback(
    async (text: string) => {
      if (muted || !text.trim()) return;
      const turn = ++turnRef.current;
      const isGeorgian = /[\u10A0-\u10FF]/.test(text);
      try {
        const response = await fetch("/api/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: text.slice(0, 600) }),
        });
        if (turn !== turnRef.current) return;
        if (!response.ok) {
          if (!isGeorgian) await sayWithBrowser(text, setSpeaking, endSpeechRef);
          return;
        }
        const url = URL.createObjectURL(await response.blob());
        if (turn !== turnRef.current) return URL.revokeObjectURL(url);
        const element = audio();
        element.src = url;
        setSpeaking(true);
        await new Promise<void>((resolve) => {
          endSpeechRef.current = resolve;
          element.onended = () => resolve();
          element.onerror = () => resolve();
          element.play().catch(() => resolve());
        });
      } catch {
        // No sound (blocked, offline...): the text is on screen anyway
      } finally {
        if (turn === turnRef.current) setSpeaking(false);
      }
    },
    [muted],
  );

  const toggleMute = useCallback(() => {
    const next = !muted;
    setMuted(next);
    if (next) stop();
    try {
      localStorage.setItem(MUTED_KEY, next ? "1" : "0");
    } catch {}
  }, [muted, stop]);

  return { muted, speaking, say, stop, unlock, toggleMute };
}

/** The browser's built-in voice, for English answers. */
function sayWithBrowser(text: string, setSpeaking: (speaking: boolean) => void, endRef: { current: (() => void) | null }) {
  if (!("speechSynthesis" in window)) return Promise.resolve();
  const sentence = new SpeechSynthesisUtterance(text);
  sentence.lang = "en-US";
  const voice = pickEnglishVoice();
  if (voice) sentence.voice = voice;
  speechSynthesis.cancel();
  setSpeaking(true);
  return new Promise<void>((resolve) => {
    endRef.current = resolve;
    sentence.onend = () => resolve();
    sentence.onerror = () => resolve();
    speechSynthesis.speak(sentence);
  });
}

// Natural female English voices, closest to Spotly's own "Kore" voice first (Chrome, Mac, iPhone, Windows).
const GOOD_VOICES = ["Google US English", "Samantha", "Ava", "Allison", "Susan", "Karen", "Moira", "Serena", "Tessa", "Microsoft Aria", "Microsoft Jenny", "Microsoft Zira", "Google UK English Female"];
// Joke voices that Macs list as English ("Albert", "Bad News"...). Without picking a voice,
// Chrome on a Mac can choose one of these: that's the "dying man" voice Luka heard (2026-11-05).
const JOKE_VOICES = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Ralph|Kathy|Grandma|Grandpa|Rocko|Shelley|Sandy|Flo|Eddy|Reed)\b/;

function pickEnglishVoice(): SpeechSynthesisVoice | null {
  const english = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en") && !JOKE_VOICES.test(v.name));
  for (const name of GOOD_VOICES) {
    const voice = english.find((v) => v.name.startsWith(name));
    if (voice) return voice;
  }
  return english.find((v) => v.lang === "en-US") ?? english[0] ?? null;
}
