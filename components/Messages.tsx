"use client";

import { useEffect, useState } from "react";
import { MicIcon } from "./icons";

const SLOW_AFTER_MS = 8_000; // show "Taking longer than usual..." after this

// One message in the conversation.
// Spotly's messages can end with a follow-up question and quick-reply options.
export type ChatMessage =
  | { role: "user"; text: string; voice?: boolean } // voice: spoken; text is what Spotly heard ("" until then)
  | { role: "assistant"; text: string; question?: string; options?: string[] };

type Props = {
  messages: ChatMessage[];
  thinking?: boolean; // Spotly is working: quick replies wait
  dots?: boolean; // show "Spotly is typing" dots at the end (off while the waiting scene shows it instead)
  onOption?: (option: string) => void; // a quick reply was tapped
};

export function Messages({ messages, thinking = false, dots = false, onOption }: Props) {
  return (
    <ol className="flex flex-col gap-5" aria-label="Conversation">
      {messages.map((message, i) => {
        const isLast = i === messages.length - 1;
        return (
          <li key={i}>
            {message.role === "user" ? (
              <UserBubble text={message.text} voice={message.voice} />
            ) : (
              <AssistantMessage
                text={message.text}
                question={message.question}
                // Quick replies only make sense on the newest message, and not while Spotly is thinking.
                options={isLast && !thinking ? message.options : undefined}
                onOption={onOption}
              />
            )}
          </li>
        );
      })}
      {thinking && dots && (
        <li>
          <Thinking />
        </li>
      )}
    </ol>
  );
}

function UserBubble({ text, voice = false }: { text: string; voice?: boolean }) {
  return (
    <p className="ml-auto w-fit max-w-[85%] rounded-[20px] rounded-br-md bg-ink px-4 py-3 leading-snug text-card">
      {/* A spoken message: a small mic, then what Spotly heard (or "Voice message" while it listens) */}
      {voice && <MicIcon className="mr-1.5 inline size-4 align-[-2px] opacity-70" />}
      {text || (voice ? <span className="opacity-70">Voice message</span> : null)}
    </p>
  );
}

type AssistantProps = {
  text: string;
  question?: string;
  options?: string[];
  onOption?: (option: string) => void;
};

function AssistantMessage({ text, question, options, onOption }: AssistantProps) {
  return (
    <div className="flex gap-3">
      <Avatar />
      <div className="min-w-0 flex-1 pt-0.5 leading-snug">
        <p>
          <span className="sr-only">Spotly: </span>
          {text}
          {question && <strong className="mt-3 block font-semibold lg:mt-0 lg:ml-1 lg:inline">{question}</strong>}
        </p>

        {options && options.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Quick replies">
            {options.map((option) => (
              <li key={option}>
                <button
                  type="button"
                  onClick={() => onOption?.(option)}
                  className="h-11 rounded-full border border-line bg-chip px-4 text-[15px] transition hover:border-ink"
                >
                  {option}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// Spotly's avatar: a small orange circle with "s"
function Avatar() {
  return (
    <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-accent text-on-accent font-display text-sm font-bold">
      s
    </span>
  );
}

// Three dots that pulse one after another while Spotly is thinking.
// After a few seconds a short line says it's still working (the free AI can be slow when it's busy).
function Thinking() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="flex items-center gap-3" role="status">
      <Avatar />
      <span className="sr-only">Spotly is thinking</span>
      <span aria-hidden="true" className="flex gap-1">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="size-2 animate-pulse rounded-full bg-muted"
            style={{ animationDelay: `${delay}ms` }}
          />
        ))}
      </span>
      {slow && <span className="text-sm text-muted">Taking longer than usual...</span>}
    </div>
  );
}
