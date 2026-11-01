import Link from "next/link";
import type { Place } from "@/lib/places";
import { ChatInput } from "./ChatInput";
import { Footer } from "./Footer";
import { Messages, type ChatMessage } from "./Messages";
import { PlacePick } from "./PlaceCard";
import { WeatherChip } from "./WeatherChip";
import { Wordmark } from "./Wordmark";
import { ArrowLeftIcon, SpeakerIcon } from "./icons";

type Props = {
  messages: ChatMessage[];
  // The current pick, once Spotly has chosen a place.
  pick?: { place: Place; reason: string; openStatus?: { isOpen: boolean; label: string } };
};

// The conversation screen.
// - Phones (below `lg`, 1024px): one thing at a time. Before a pick: the messages.
//   After a pick: Spotly's last line + the place card.
// - Wide screens (`lg:`): conversation on the left, the pick on the right.
export function ChatScreen({ messages, pick }: Props) {
  const lastMessage = messages[messages.length - 1];
  const inputPlaceholder = pick ? "Not quite? Tell me why..." : "Or type your own answer...";

  return (
    <div className="mx-auto flex h-dvh w-full max-w-[1264px] flex-col px-5 pb-4 pt-5 sm:px-8 lg:pt-6">
      <ChatHeader hasPick={Boolean(pick)} />

      <div className="mt-5 flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[340px_1fr] lg:gap-8">
        {/*
          Left: the conversation + the input.
          On phones, once there's a pick, the messages hide and `order-last` moves this
          section (now just the input) below the card. One input on the page, in two places.
        */}
        <section className={`flex min-h-0 flex-col ${pick ? "order-last mt-3 lg:order-none lg:mt-0" : "flex-1"}`}>
          <div className={`min-h-0 flex-1 flex-col overflow-y-auto ${pick ? "hidden lg:flex" : "flex"}`}>
            {/* mt-auto pushes messages to the bottom on phones (like a chat app); wide screens start at the top */}
            <div className="mt-auto lg:mt-0">
              <Messages messages={messages} />
            </div>
          </div>
          <div className={pick ? "lg:mt-4" : "mt-4"}>
            <ChatInput placeholder={inputPlaceholder} />
          </div>
        </section>

        {/* Right, wide screens only: a soft placeholder until Spotly has picked a place */}
        {!pick && (
          <div className="hidden place-items-center rounded-[28px] border-2 border-dashed border-line text-muted lg:grid">
            Your pick will show up here.
          </div>
        )}

        {/* Right: the pick */}
        {pick && (
          <section className="flex min-h-0 flex-1 flex-col" aria-label="Spotly's pick">
            <div className="min-h-0 flex-1 overflow-y-auto pb-2">
              {lastMessage?.role === "assistant" && (
                <p className="mb-3 font-medium lg:hidden">{lastMessage.text}</p>
              )}
              <PlacePick place={pick.place} reason={pick.reason} openStatus={pick.openStatus} />
            </div>
          </section>
        )}
      </div>

      <div className="mt-4">
        <Footer />
      </div>
    </div>
  );
}

function ChatHeader({ hasPick }: { hasPick: boolean }) {
  return (
    <header className="grid grid-cols-[1fr_auto_1fr] items-center lg:flex lg:justify-between">
      {/* Phones: back button left, logo in the middle */}
      <Link
        href="/"
        aria-label="New search"
        className="grid size-11 place-items-center rounded-full border border-line bg-card lg:hidden"
      >
        <ArrowLeftIcon className="size-5" />
      </Link>

      <Wordmark />

      <div className="flex items-center justify-end gap-2">
        {/* Phones: after a pick, the mute button replaces the weather (section 5 makes it work). */}
        {hasPick ? (
          <button
            type="button"
            aria-label="Mute Spotly's voice"
            className="grid size-11 place-items-center rounded-full border border-line bg-card lg:hidden"
          >
            <SpeakerIcon className="size-5" />
          </button>
        ) : null}
        <span className={hasPick ? "hidden lg:block" : undefined}>
          <WeatherChip variant="chat" />
        </span>
        <Link
          href="/"
          className="hidden h-11 items-center rounded-full border border-ink/70 px-4 text-sm font-semibold transition hover:bg-chip lg:flex"
        >
          New search
        </Link>
      </div>
    </header>
  );
}
