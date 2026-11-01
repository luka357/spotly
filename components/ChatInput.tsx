import { MicIcon } from "./icons";

// The text box at the bottom of the conversation, with a talk button.
// Not wired up yet: in section 4 it sends the message, in section 5 the mic records voice.
export function ChatInput({ placeholder = "Not quite? Tell me why..." }: { placeholder?: string }) {
  return (
    <form className="flex h-14 items-center gap-2 rounded-full border border-line bg-card pl-5 pr-1.5 shadow-soft">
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
        className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
      />
      <button
        type="button"
        aria-label="Talk to Spotly"
        className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-card transition hover:opacity-85 lg:bg-accent lg:text-ink"
      >
        <MicIcon className="size-5" />
      </button>
    </form>
  );
}
