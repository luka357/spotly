"use client";

import { useState } from "react";
import { ArrowRightIcon, MicIcon } from "./icons";

type Props = {
  placeholder?: string;
  disabled?: boolean; // while Spotly is thinking
  onSend: (text: string) => void;
};

// The text box at the bottom of the conversation.
// Empty box: the talk button (section 5 makes it record). Once you type: a send button.
export function ChatInput({ placeholder = "Not quite? Tell me why...", disabled = false, onSend }: Props) {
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
        placeholder={placeholder}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
      />
      {hasText ? (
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
          aria-label="Talk to Spotly"
          className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-card transition hover:opacity-85 lg:bg-accent lg:text-ink"
        >
          <MicIcon className="size-5" />
        </button>
      )}
    </form>
  );
}
