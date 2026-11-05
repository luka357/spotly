"use client";

import { useState } from "react";
import type { VoiceLanguage } from "./captions";
import { ArrowRightIcon, MicIcon, StopIcon } from "./icons";

type Props = {
  placeholder?: string;
  disabled?: boolean; // while Spotly is thinking
  recording?: boolean; // the microphone is on: the talk button becomes "stop and send"
  liveText?: string; // live captions: the words heard so far, shown in the box while the user talks
  voiceLanguage?: VoiceLanguage; // the language the microphone listens for
  onToggleLanguage?: () => void;
  onSend: (text: string) => void;
  onTalk?: () => void; // the talk button: start recording, or stop and send
};

// The text box at the bottom of the conversation.
// Empty box: the language switch (ქა / EN) and the talk button. Once you type: a send button.
export function ChatInput({
  placeholder = "Not quite? Tell me why...",
  disabled = false,
  recording = false,
  liveText = "",
  voiceLanguage = "ka",
  onToggleLanguage,
  onSend,
  onTalk,
}: Props) {
  const [text, setText] = useState("");
  const hasText = text.trim() !== "";

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault(); // don't reload the page, we send it ourselves
    if (!hasText || disabled) return;
    onSend(text.trim());
    setText("");
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex h-14 items-center gap-2 rounded-full border border-line bg-card pl-5 pr-1.5 shadow-soft"
    >
      <label htmlFor="chat-message" className="sr-only">
        Your message
      </label>
      <input
        id="chat-message"
        name="message"
        type="text"
        maxLength={500}
        autoComplete="off"
        placeholder={recording ? (voiceLanguage === "ka" ? "Listening (Georgian)..." : "Listening (English)...") : placeholder}
        readOnly={recording}
        value={recording ? liveText : text}
        onChange={(event) => setText(event.target.value)}
        className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
      />
      {/* The microphone's language. Tap to switch. Hidden while typing. */}
      {(!hasText || recording) && onToggleLanguage && (
        <button
          type="button"
          onClick={onToggleLanguage}
          disabled={recording}
          aria-label={`Voice language: ${voiceLanguage === "ka" ? "Georgian" : "English"}. Tap to switch.`}
          className="grid h-11 min-w-11 shrink-0 place-items-center rounded-full px-2 text-sm font-semibold text-muted transition hover:bg-chip disabled:opacity-40"
        >
          {voiceLanguage === "ka" ? "ქა" : "EN"}
        </button>
      )}
      {hasText && !recording ? (
        <button
          type="submit"
          disabled={disabled}
          aria-label="Send"
          className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-card transition hover:opacity-85 disabled:opacity-40"
        >
          <ArrowRightIcon className="size-5" />
        </button>
      ) : (
        <button
          type="button"
          onClick={onTalk}
          disabled={disabled}
          aria-label={recording ? "Stop and send" : "Talk to Spotly"}
          className={`grid size-11 shrink-0 place-items-center rounded-full transition hover:opacity-85 disabled:opacity-40 ${
            recording ? "animate-pulse bg-accent text-ink ring-4 ring-accent/25" : "bg-ink text-card lg:bg-accent lg:text-ink"
          }`}
        >
          {recording ? <StopIcon className="size-5" /> : <MicIcon className="size-5" />}
        </button>
      )}
    </form>
  );
}
