"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AudioClip } from "@/lib/ai";

// Voice in the browser, with what browsers already have (no library):
// - useRecorder: the microphone → a short recording (MediaRecorder), sent to /api/chat
// - useSpeaker: Spotly's answer → speech from /api/speak, played with an <audio> element

const MAX_RECORDING_MS = 30_000; // stop by itself after 30 seconds
const MIN_RECORDING_BYTES = 1_000; // shorter than this is an accidental tap, not speech

// The first type the browser can record. Chrome and Firefox: webm/ogg; Safari (iPhone): mp4.
const RECORDING_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];

export type RecorderState = "idle" | "recording";

export function useRecorder() {
  const [state, setState] = useState<RecorderState>("idle");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const finishRef = useRef<((clip: AudioClip | null) => void) | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Called with the recording when it stops by itself (after 30 s)
  const onAutoStopRef = useRef<((clip: AudioClip | null) => void) | null>(null);

  /** Asks for the microphone and starts recording. Throws if the user (or the browser) says no. */
  const start = useCallback(async (onAutoStop: (clip: AudioClip | null) => void) => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = RECORDING_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    chunksRef.current = [];
    onAutoStopRef.current = onAutoStop;

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop()); // the browser's "mic in use" dot goes away
      if (timerRef.current) clearTimeout(timerRef.current);
      setState("idle");
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mimeType || "audio/webm" });
      const clip = blob.size < MIN_RECORDING_BYTES ? null : { mimeType: blob.type, data: await toBase64(blob) };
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

  // Leaving the page while recording: let go of the microphone
  useEffect(() => {
    return () => {
      const recorder = recorderRef.current;
      if (recorder?.state === "recording") {
        finishRef.current = () => {};
        recorder.stop();
      }
    };
  }, []);

  return { state, start, stop };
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

export function useSpeaker() {
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const turnRef = useRef(0); // each answer gets a number; an older answer that arrives late stays quiet

  // Remember "muted" in this browser. Storage can be blocked (private mode), so it's only a nice extra.
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the browser after the first render
      setMuted(localStorage.getItem(MUTED_KEY) === "1");
    } catch {}
  }, []);

  function audio(): HTMLAudioElement {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.onended = () => setSpeaking(false);
    }
    return audioRef.current;
  }

  /** Stops talking right away (e.g. the user starts speaking or sends a new message). */
  const stop = useCallback(() => {
    turnRef.current++;
    audioRef.current?.pause();
    setSpeaking(false);
  }, []);

  /** Call during a tap (click / send): lets the answer play later on iPhones. */
  const unlock = useCallback(() => {
    stop();
    const element = audio();
    element.src = SILENCE;
    element.play().catch(() => {});
  }, [stop]);

  /** Reads the text aloud with Spotly's voice (unless muted). Quietly does nothing if it fails. */
  const say = useCallback(
    async (text: string) => {
      if (muted || !text.trim()) return;
      const turn = ++turnRef.current;
      try {
        const response = await fetch("/api/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: text.slice(0, 600) }),
        });
        if (!response.ok || turn !== turnRef.current) return;
        const url = URL.createObjectURL(await response.blob());
        if (turn !== turnRef.current) return URL.revokeObjectURL(url);
        const element = audio();
        element.src = url;
        setSpeaking(true);
        await element.play();
      } catch {
        setSpeaking(false); // no sound (blocked, offline...): the text is on screen anyway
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
