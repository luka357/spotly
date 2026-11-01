// One message in the conversation.
// Spotly's messages can end with a follow-up question and quick-reply options.
export type ChatMessage =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; question?: string; options?: string[] };

export function Messages({ messages }: { messages: ChatMessage[] }) {
  return (
    <ol className="flex flex-col gap-5" aria-label="Conversation">
      {messages.map((message, i) => {
        const isLast = i === messages.length - 1;
        return (
          <li key={i}>
            {message.role === "user" ? (
              <UserBubble text={message.text} />
            ) : (
              <AssistantMessage
                text={message.text}
                question={message.question}
                // Quick replies only make sense on the newest message.
                options={isLast ? message.options : undefined}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <p className="ml-auto w-fit max-w-[85%] rounded-[20px] rounded-br-md bg-ink px-4 py-3 leading-snug text-card">
      {text}
    </p>
  );
}

function AssistantMessage({ text, question, options }: { text: string; question?: string; options?: string[] }) {
  return (
    <div className="flex gap-3">
      {/* Spotly's avatar: a small orange circle with "s" */}
      <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-accent font-display text-sm font-bold">
        s
      </span>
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
                {/* Not wired up yet: in section 4 tapping sends this as your answer. */}
                <button
                  type="button"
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
