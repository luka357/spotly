"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type { OpenStatus } from "@/lib/hours";
import type { Place } from "@/lib/places";
import { SHOW_ANOTHER_MESSAGE, type ChatReply } from "@/lib/chat";
import { Alternatives } from "./Alternatives";
import { ChatInput } from "./ChatInput";
import { Footer } from "./Footer";
import { Messages, type ChatMessage } from "./Messages";
import { PlacePick } from "./PlaceCard";
import { Wordmark } from "./Wordmark";
import { ArrowLeftIcon, SpeakerIcon } from "./icons";

// One place on screen. `text` is "why this place" for the AI's main pick,
// and "how it differs" for an alternative (`isAlternative`, also after it's tapped and becomes the big card).
type Shown = {
  place: Place;
  openStatus: OpenStatus | null;
  text: string;
  isAlternative?: boolean;
  goodToKnow?: string;
  spot?: string | null;
};

type Props = {
  initialMessage?: string; // the message typed on Home (/chat?q=...), sent right away
  weather: ReactNode; // <WeatherChip variant="chat" />, rendered on the server and passed in
};

// The conversation screen. "use client": it keeps the conversation in the browser's memory (state)
// and talks to /api/chat. The server doesn't remember anything between turns.
//
// - Phones (below `lg`, 1024px): one thing at a time. Before a pick: the messages.
//   After a pick: Spotly's last line + the place card + alternatives.
// - Wide screens (`lg:`): conversation on the left, the pick on the right.
export function ChatScreen({ initialMessage, weather }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  // The current pick: [main, alternative, alternative]
  const [pick, setPick] = useState<Shown[] | null>(null);
  const [noMoreLeft, setNoMoreLeft] = useState(false); // nothing else fits right now
  const [forTwo, setForTwo] = useState(false); // a date: prices for two
  const [shownIds, setShownIds] = useState<string[]>([]); // every place shown so far
  const [thinking, setThinking] = useState(false);

  async function send(text: string, { showAnother = false } = {}) {
    const conversation: ChatMessage[] = [...messages, { role: "user", text }];
    setMessages(conversation);
    setThinking(true);

    let data: ChatReply;
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: conversation.map((m) => ({
            role: m.role,
            text: m.text,
            question: m.role === "assistant" ? m.question : undefined,
          })),
          // "Show another": don't suggest anything we've already shown
          excludeIds: showAnother ? shownIds : [],
        }),
      });
      data = await response.json();
    } catch {
      data = { reply: "I can't reach the server. Check your internet and try again." };
    }

    setMessages([
      ...conversation,
      { role: "assistant", text: data.reply, question: data.question?.text, options: data.question?.options },
    ]);

    if (data.pick) {
      const { main, alternatives } = data.pick;
      const items = [
        { place: main.place, openStatus: main.openStatus, text: main.why, goodToKnow: main.goodToKnow, spot: main.spot },
        ...alternatives.map((a) => ({ place: a.place, openStatus: a.openStatus, text: a.difference, isAlternative: true })),
      ];
      setPick(items);
      setNoMoreLeft(data.pick.noMoreLeft);
      setForTwo(data.pick.forTwo);
      setShownIds((ids) => [...new Set([...ids, ...items.map((item) => item.place.id)])]);
    } else if (data.question) {
      setPick(null); // a new question: show the conversation again (phones)
    }
    setThinking(false);
  }

  // Tapping an alternative swaps it with the main pick.
  function choose(placeId: string) {
    if (!pick) return;
    const index = pick.findIndex((item) => item.place.id === placeId);
    if (index <= 0) return;
    const swapped = [...pick];
    [swapped[0], swapped[index]] = [swapped[index], swapped[0]];
    setPick(swapped);
  }

  // Send the message from Home once, when the page opens.
  // (The ref stops React's development mode from sending it twice.)
  const sentInitial = useRef(false);
  useEffect(() => {
    if (!initialMessage || sentInitial.current) return;
    sentInitial.current = true;
    send(initialMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on open
  }, []);

  // Keep the newest message in view
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, thinking]);

  const lastMessage = messages[messages.length - 1];
  const [main, ...alternatives] = pick ?? [];
  const placeholder = pick ? "Not quite? Tell me why..." : messages.length ? "Or type your own answer..." : "Where to, right now?";

  return (
    <div className="mx-auto flex h-dvh w-full max-w-[1264px] flex-col px-5 pb-4 pt-5 sm:px-8 lg:pt-6">
      <ChatHeader hasPick={Boolean(pick)} weather={weather} />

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
              {messages.length === 0 && !thinking ? (
                <p className="text-muted">Tell me your mood, your plans and who you&apos;re with.</p>
              ) : (
                <Messages messages={messages} thinking={thinking} onOption={(option) => send(option)} />
              )}
              <div ref={endRef} />
            </div>
          </div>
          <div className={pick ? "lg:mt-4" : "mt-4"}>
            <ChatInput placeholder={placeholder} disabled={thinking} onSend={(text) => send(text)} />
          </div>
        </section>

        {/* Right, wide screens only: a soft placeholder until Spotly has picked a place */}
        {!main && (
          <div className="hidden place-items-center rounded-[28px] border-2 border-dashed border-line text-muted lg:grid">
            Your pick will show up here.
          </div>
        )}

        {/* Right: the pick */}
        {main && (
          <section className="flex min-h-0 flex-1 flex-col" aria-label="Spotly's pick">
            {/* The scroll box is rounded like the card, so when you scroll the card is cut off with
                soft round corners instead of a hard straight line. No scrollbar: it sat on top of the photo.
                You still scroll with the wheel, trackpad or finger. */}
            <div className={`min-h-0 flex-1 overflow-y-auto rounded-[28px] pb-2 [scrollbar-width:none] transition-opacity ${thinking ? "opacity-50" : ""}`}>
              {/* Phones: Spotly's last line above the card (on wide screens it's in the conversation).
                  Centered and kept away from the sides, so the box's round corners don't cut it. */}
              <p className="mb-3 px-6 pt-1 text-center font-medium lg:hidden">
                {thinking ? "Looking for another place..." : lastMessage?.role === "assistant" && lastMessage.text}
              </p>
              <PlacePick
                place={main.place}
                reason={main.text}
                // A tapped alternative only has a short "how it differs" line, not a full "why"
                reasonTitle={main.isAlternative ? "In short" : undefined}
                goodToKnow={main.goodToKnow}
                spot={main.spot}
                openStatus={main.openStatus ?? undefined}
                busy={thinking}
                noMoreLeft={noMoreLeft}
                forTwo={forTwo}
                onShowAnother={() => send(SHOW_ANOTHER_MESSAGE, { showAnother: true })}
              />
              <Alternatives items={alternatives} onChoose={choose} noMoreLeft={noMoreLeft} />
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

function ChatHeader({ hasPick, weather }: { hasPick: boolean; weather: ReactNode }) {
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
        <span className={hasPick ? "hidden lg:block" : undefined}>{weather}</span>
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
