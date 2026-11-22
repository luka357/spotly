"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type { AudioClip } from "@/lib/ai";
import type { OpenStatus } from "@/lib/hours";
import type { Place } from "@/lib/places";
import { SHOW_ANOTHER_MESSAGE, type AfterPlace, type ChatReply } from "@/lib/chat";
import { AfterThis } from "./AfterThis";
import { Alternatives } from "./Alternatives";
import { ChatInput } from "./ChatInput";
import { Footer } from "./Footer";
import { Messages, type ChatMessage } from "./Messages";
import { PlacePick, ShowOtherPlaces } from "./PlaceCard";
import { ThemeToggle } from "./ThemeToggle";
import { Wordmark } from "./Wordmark";
import { ArrowLeftIcon, SpeakerIcon, SpeakerOffIcon } from "./icons";
import { backLine, spotlyTextIn } from "@/lib/language";
import { guessLanguage, languageOf, useLiveCaptions, type VoiceLanguage } from "./captions";
import { recordAlongside, useRecorder, useSpeaker, type SideRecording } from "./voice";
import { foundSceneMs, WaitingScene, type Sky } from "./WaitingScene";
import { browserId, visitId } from "@/lib/track";
import type { PlaceEvent } from "@/lib/events";
import { loadChat, saveChat } from "@/lib/chat-memory";
import { LocationPicker } from "./LocationPicker";
import { transportNow, whereNow } from "./where";
import { loadRecent, rememberPick } from "@/lib/recent-picks";

// One place on screen. `text` is "why this place" for the AI's main pick,
// and "how it differs" for an alternative (`isAlternative`, also after it's tapped and becomes the big card).
type Shown = {
  place: Place;
  openStatus: OpenStatus | null;
  text: string;
  isAlternative?: boolean;
  goodToKnow?: string;
  spot?: string | null;
  event?: PlaceEvent | null; // what's on there today
};

// A pick shown before the one on screen, with what went with it ("Back to ...")
type Earlier = { pick: Shown[]; after: (AfterPlace & { fromId: string }) | null; noMoreLeft: boolean };

type Props = {
  initialMessage?: string; // the message typed on Home (/chat?q=...), sent right away
  startTalking?: boolean; // the talk button on Home (/chat?talk=1): start recording right away
  weather: ReactNode; // <WeatherChip variant="chat" />, rendered on the server and passed in
  sky: Sky; // day/night and weather for the waiting scene's window
};

// The conversation screen. "use client": it keeps the conversation in the browser's memory (state)
// and talks to /api/chat. The server doesn't remember anything between turns.
//
// - Phones (below `lg`, 1024px): one thing at a time. Before a pick: the messages.
//   After a pick: Spotly's last line + the place card + alternatives.
// - Wide screens (`lg:`): conversation on the left, the pick on the right.
export function ChatScreen({ initialMessage, startTalking = false, weather, sky }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  // The current pick: [main, alternative, alternative]
  const [pick, setPick] = useState<Shown[] | null>(null);
  const [noMoreLeft, setNoMoreLeft] = useState(false); // nothing else fits right now
  const [forTwo, setForTwo] = useState(false); // a date: prices for two
  // "Coffee, then a walk": the nearest place for afterwards, and the pick it's near (only shown with that pick)
  const [after, setAfter] = useState<(AfterPlace & { fromId: string }) | null>(null);
  const [shownIds, setShownIds] = useState<string[]>([]); // every place shown so far
  // The picks shown before this one, newest last, so "Back to ..." can bring one back without asking the AI.
  // (A friend, 2026-11-08: tapped "Show another", liked the first place more and typed its name to get it back.)
  const [earlier, setEarlier] = useState<Earlier[]>([]);
  const [thinking, setThinking] = useState(false);
  const [transcribing, setTranscribing] = useState(false); // a recording is being turned into text
  const [found, setFound] = useState(false); // the waiting scene's short ending: Spotly found a place
  const captions = useLiveCaptions(); // speech → text live, in the browser
  const recorder = useRecorder(); // fallback: record the audio and let Gemini listen
  const speaker = useSpeaker();
  // The language the microphone listens for (Luka, 2026-11-09: no ქა/EN button, Spotly follows the language you
  // speak, and the words still show while you talk). The browser's live captions must be told the language; they
  // can't work it out. So until we know it, the captions start with a guess (the phone's languages) and a recording
  // runs next to them; when the user is done, Gemini listens to the recording and writes it in the right language.
  // After that the captions alone follow the language of the last message (free, no Gemini call).
  const [voiceLanguage, setVoiceLanguage] = useState<VoiceLanguage>(guessLanguage);
  const sideRef = useRef<Promise<SideRecording | null> | null>(null); // the recording next to the captions
  const languageKnownRef = useRef(false);
  function learnLanguage(text: string) {
    setVoiceLanguage(languageOf(text));
    languageKnownRef.current = true;
  }

  // Two-way talk (Luka + Guja, 2026-11-06): once the user speaks, Spotly answers aloud, and after a question it
  // opens the mic by itself, until there's a pick. Typing a message ends this.
  const talkingRef = useRef(false);
  const listenTurnRef = useRef(0); // a new message or tap cancels a mic that was about to open
  const latest = useRef<{ talk: (options?: { auto?: boolean }) => void; muted: boolean }>({ talk: () => {}, muted: false });

  type SendOptions = { showAnother?: boolean; audio?: AudioClip; voice?: boolean; keepTalking?: boolean };
  // `voice`: the user spoke (live captions turned it into `text`). Spotly then answers aloud too.
  // `audio`: a recording (fallback). It shows as "Voice message" until Spotly says what it heard.
  // `keepTalking`: a chip or "Show another" isn't typing: if we were talking, Spotly keeps talking too.
  async function send(text: string, { showAnother = false, audio, voice = false, keepTalking = false }: SendOptions = {}) {
    speaker.unlock(); // we're inside a tap: allow the spoken answer to play later (iPhone)
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); // phones: the keyboard folds away
    const spoke = voice || Boolean(audio);
    talkingRef.current = spoke || (keepTalking && talkingRef.current);
    const turn = ++listenTurnRef.current;
    if (text && !showAnother) learnLanguage(text);
    const conversation: ChatMessage[] = [...messages, { role: "user", text: audio ? "" : text, voice: spoke }];
    setMessages(conversation);
    setThinking(true);

    let data: ChatReply;
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: conversation
            // Older voice messages Spotly couldn't understand have no text: leave them out
            .filter((m, i) => m.text || i === conversation.length - 1)
            .map((m, i, list) => ({
              role: m.role,
              text: m.text,
              question: m.role === "assistant" ? m.question : undefined,
              audio: i === list.length - 1 ? audio : undefined, // only the newest message
            })),
          // "Show another": don't suggest anything we've already shown
          excludeIds: showAnother ? shownIds : [],
          // For "food too" and "something different": what's on screen, and everything shown so far
          lastPickId: pick?.[0].place.id,
          shownIds,
          voiceLanguage, // for a recording: the language of Spotly's own texts (errors...)
          voice: spoke,
          visit: visitId() ?? undefined, // usage notes for the friends' tests (lib/track.ts)
          browser: browserId() ?? undefined, // the same on every visit: who comes back
          recentIds: loadRecent(), // variety: the last main places this browser was shown (lib/recent-picks.ts)
          from: whereNow() ?? undefined, // where the user is, if they said (page memory only, ./where.ts)
          transport: transportNow() ?? undefined, // how they'll go (step 7); none → taxi distance
        }),
      });
      data = await response.json();
    } catch {
      data = { reply: "I can't reach the server. Check your internet and try again." };
    }

    // A voice message: replace "Voice message" with what Spotly heard
    const shown = audio && data.heard ? [...conversation.slice(0, -1), { role: "user" as const, text: data.heard, voice: true }] : conversation;
    if (audio && data.heard) learnLanguage(data.heard);
    // Live captions heard words, but Spotly couldn't make a request of them: maybe the user switched language
    // and the captions misheard. The next time, Gemini listens again (it hears any language).
    if (voice && data.listening) languageKnownRef.current = false;
    setMessages([
      ...shown,
      {
        role: "assistant",
        text: [data.reply, data.pick?.farther, data.pick?.after?.line, data.pick?.nudge].filter(Boolean).join(" "),
        question: data.question?.text,
        options: data.question?.options,
      },
    ]);
    // The user spoke → Spotly answers aloud: the reply line, then the question or why this place.
    // (Typed messages get a typed answer only: that saves the small free voice limit for Georgian.)
    if (talkingRef.current) {
      const spoken = [data.reply, data.pick?.farther, data.question?.text ?? data.pick?.main.why, data.pick?.after?.line, data.pick?.nudge];
      speaker.say(spoken.filter(Boolean).join(" ")).then(() => {
        // Spotly asked something or invited more, and finished saying it: now it listens
        if ((data.question || data.pick?.nudge || data.listening) && turn === listenTurnRef.current && !latest.current.muted) {
          setTimeout(() => {
            if (turn === listenTurnRef.current) latest.current.talk({ auto: true });
          }, 300);
        }
      });
    }

    if (data.pick) {
      // The waiting scene's ending (under a second): the orange light, then the card
      const endingMs = foundSceneMs();
      if (endingMs > 0) {
        setFound(true);
        await new Promise((resolve) => setTimeout(resolve, endingMs));
        setFound(false);
      }
      const { main, alternatives } = data.pick;
      const items = [
        { place: main.place, openStatus: main.openStatus, text: main.why, goodToKnow: main.goodToKnow, spot: main.spot, isAlternative: main.whyIsShort, event: main.event },
        ...alternatives.map((a) => ({ place: a.place, openStatus: a.openStatus, text: a.difference, isAlternative: true, event: a.event })),
      ];
      // The place on screen until now goes on the "back" list (not if Spotly showed the same place again)
      if (pick && pick[0].place.id !== main.place.id) {
        setEarlier((list) => [...list.filter((e) => e.pick[0].place.id !== pick[0].place.id), { pick, after, noMoreLeft }]);
      }
      setPick(items);
      rememberPick(main.place.id); // variety: this browser won't get it again for the next few picks
      setNoMoreLeft(data.pick.noMoreLeft);
      setForTwo(data.pick.forTwo);
      setAfter(data.pick.after ? { ...data.pick.after, fromId: main.place.id } : null);
      setShownIds((ids) => [...new Set([...ids, ...items.map((item) => item.place.id)])]);
    } else if (data.question) {
      setPick(null); // a new question: show the conversation again (phones)
    }
    setThinking(false);
  }

  // The talk button. A tap starts listening; it sends by itself when the user stops talking
  // (or after 30 s), and tapping again sends right away.
  // First choice: live captions (words show while you talk). If the browser can't do that
  // (no support, or no Georgian), we record the audio and Gemini listens instead.
  // `auto`: Spotly opened the mic itself after a question. Then silence just closes it, with no message.
  async function talk({ auto = false }: { auto?: boolean } = {}) {
    if (auto && (captions.listening || recorder.state === "recording")) return;
    if (!auto) listenTurnRef.current++;
    if (captions.listening) return captions.stop();
    if (recorder.state === "recording") {
      const clip = await recorder.stop();
      if (clip) sendRecording(clip, auto);
      return;
    }
    speaker.unlock(); // stop talking while the user speaks (and unlock sound for the answer on iPhones)
    if (!captions.supported()) return startRecording(auto);
    // Language not known yet: record next to the captions, for Gemini to check (one call from the free daily limit)
    const side = languageKnownRef.current ? null : recordAlongside();
    sideRef.current = side;
    captions.start(voiceLanguage, {
      onDone: async (text) => {
        const clip = side ? await (await side)?.stop() : null;
        sideRef.current = null;
        // Gemini writes down what was said, in its own language. (The captions' words are the fallback.)
        if (clip) return sendRecording(clip, auto, text);
        if (text) return send(text, { voice: true });
        // Nothing caught: maybe another language than the captions expected. Next time, Gemini checks again.
        languageKnownRef.current = false;
        heardNothing(auto);
      },
      // Whatever the reason (some phones refuse captions without even asking): try the normal mic way.
      // That shows the browser's permission question, and tells us the real reason if it fails too.
      onFail: async () => {
        (await side)?.cancel();
        sideRef.current = null;
        startRecording(auto);
      },
    });
  }

  function heardNothing(auto: boolean) {
    if (!auto) addSpotlyLine(spotlyTextIn("micNothing", voiceLanguage));
  }

  async function startRecording(auto = false) {
    try {
      // Stopped by itself (the user stopped talking, or 30 s): send it. Nothing was said: say so.
      await recorder.start((clip) => {
        if (clip) sendRecording(clip, auto);
        else heardNothing(auto);
      });
    } catch (error) {
      micFailed(error);
    }
  }

  // A recording (no live captions here, like Georgian on an iPhone): turn it into text first, so it
  // shows and sends like any other message. Only if that fails, Gemini listens to the audio in the chat call.
  // `captionsText`: the live captions' words for the same speech, used if Gemini can't help right now.
  async function sendRecording(clip: AudioClip, auto = false, captionsText: string | null = null) {
    speaker.unlock(); // inside the tap: allow the spoken answer to play later (iPhone)
    setTranscribing(true);
    let text: string | null = null;
    try {
      const response = await fetch("/api/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audio: clip }),
      });
      if (response.ok) text = (await response.json()).text;
    } catch {
      // No internet or the server is busy: the fallback below
    }
    setTranscribing(false);
    if (text) send(text, { voice: true });
    else if (captionsText) send(captionsText, { voice: true });
    else if (text === null) send("", { audio: clip });
    else heardNothing(auto);
  }

  // The mic can't start: say why, and what to do about it
  function micFailed(error: unknown) {
    const name = error instanceof DOMException ? error.name : "";
    const blocked = name === "NotAllowedError" || name === "SecurityError";
    if (blocked) addSpotlyLine(spotlyTextIn("micBlocked", voiceLanguage));
    else if (!navigator.mediaDevices) addSpotlyLine(spotlyTextIn("micNoBrowserSupport", voiceLanguage));
    else addSpotlyLine(spotlyTextIn("micNotWorking", voiceLanguage));
  }

  // A line from Spotly that we write in the browser (no AI involved)
  function addSpotlyLine(text: string) {
    setMessages((list) => [...list, { role: "assistant", text }]);
  }

  // The newest talk() and mute setting, for the moment Spotly finishes talking (seconds after send() started)
  useEffect(() => {
    latest.current = { talk, muted: speaker.muted };
  });

  // "Show other places": a new pick, none of the places shown so far
  function showOtherPlaces() {
    send(SHOW_ANOTHER_MESSAGE, { showAnother: true, keepTalking: true });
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

  // "Back to ...": the place shown before comes back as it was (card, alternatives, "after this"), no AI call.
  // The one on screen now goes on the list too, so you can go back and forth.
  function goBack() {
    const previous = earlier[earlier.length - 1];
    if (!previous || !pick) return;
    listenTurnRef.current++; // a mic that was about to open stays closed
    setEarlier([...earlier.slice(0, -1).filter((e) => e.pick[0].place.id !== pick[0].place.id), { pick, after, noMoreLeft }]);
    setPick(previous.pick);
    setAfter(previous.after);
    setNoMoreLeft(previous.noMoreLeft);
    addSpotlyLine(backLine(previous.pick[0].place.name, voiceLanguage));
  }

  // A reload (e.g. coming back from Google Maps on an iPhone): bring back the same chat and the same place,
  // instead of sending the first message again (lib/chat-memory.ts).
  type Saved = { messages: ChatMessage[]; pick: Shown[] | null; noMoreLeft: boolean; forTwo: boolean; after: typeof after; shownIds: string[]; earlier?: Earlier[] };
  const restored = useRef<boolean | null>(null);
  function restoreOnce(): boolean {
    if (restored.current === null) {
      const saved = loadChat<Saved>(location.pathname + location.search);
      restored.current = Boolean(saved && saved.messages.length > 0);
      if (saved && restored.current) {
        setMessages(saved.messages);
        setPick(saved.pick);
        setNoMoreLeft(saved.noMoreLeft);
        setForTwo(saved.forTwo);
        setAfter(saved.after);
        setShownIds(saved.shownIds);
        setEarlier(saved.earlier ?? []);
      }
    }
    return restored.current;
  }

  // Save after every finished answer (not while Spotly is thinking: a reload then starts from the last answer)
  useEffect(() => {
    if (thinking || messages.length === 0) return;
    saveChat<Saved>(location.pathname + location.search, { messages, pick, noMoreLeft, forTwo, after, shownIds, earlier });
  }, [thinking, messages, pick, noMoreLeft, forTwo, after, shownIds, earlier]);

  // Send the message from Home once, when the page opens (unless the chat came back from a reload).
  // (The ref stops React's development mode from sending it twice.)
  const sentInitial = useRef(false);
  useEffect(() => {
    if (restoreOnce() || !initialMessage || sentInitial.current) return;
    sentInitial.current = true;
    send(initialMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on open
  }, []);

  // The talk button on Home (/chat?talk=1): start listening when the page opens.
  // In development React runs this twice (start, clean up, start again) to catch bugs:
  // the clean-up stops the microphone quietly, so the second start listens normally.
  useEffect(() => {
    if (!startTalking || initialMessage || restoreOnce()) return;
    talk();
    return () => {
      captions.cancel();
      recorder.cancel();
      sideRef.current?.then((side) => side?.cancel());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on open
  }, []);

  // Keep the newest message in view
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, thinking]);

  const lastMessage = messages[messages.length - 1];
  const [main, ...alternatives] = pick ?? [];
  const showCard = Boolean(main) && !thinking; // while Spotly looks for another place, the scene takes the card's place
  const sceneStage = found ? "found" : thinking ? "thinking" : "idle";
  // Short: on phones the box also holds the language switch and the talk button
  const placeholder = pick ? "Not quite? Why..." : messages.length ? "Or type it..." : "Where to?";

  return (
    <div className="intro-fade mx-auto flex h-dvh w-full max-w-[1264px] flex-col px-5 pb-4 pt-5 sm:px-8 lg:pt-6">
      <ChatHeader hasPick={Boolean(pick)} weather={weather} muted={speaker.muted} onToggleMute={speaker.toggleMute} />

      <div className="mt-5 flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[340px_1fr] lg:gap-8">
        {/*
          Left: the conversation + the input.
          On phones, once there's a pick, the messages hide and `order-last` moves this
          section (now just the input) below the card. One input on the page, in two places.
        */}
        <section className={`flex min-h-0 flex-col ${showCard ? "order-last mt-3 lg:order-none lg:mt-0" : "flex-1"}`}>
          {/* overscroll-contain: pulling down here scrolls the messages, it doesn't refresh the page and lose the chat.
              Phones: you can scroll the messages, but no scrollbar shows (it flashed while the scene folded away).
              Wide screens, -mr-3 pr-3: the scrollbar gets its own strip next to the messages instead of covering them. */}
          <div className={`-mr-3 min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pr-3 [scrollbar-width:none] lg:[scrollbar-gutter:stable] lg:[scrollbar-width:thin] ${showCard ? "hidden lg:flex" : "flex"}`}>
            {/* mt-auto pushes messages to the bottom on phones (like a chat app); wide screens start at the top */}
            <div className="mt-auto lg:mt-0">
              {messages.length === 0 && !thinking ? (
                <p className="text-muted">Tell me your mood, your plans and who you&apos;re with.</p>
              ) : (
                <Messages messages={messages} thinking={thinking} onOption={(option) => send(option, { keepTalking: true })} />
              )}
              <div ref={endRef} />
            </div>
          </div>
          {/* Phones: the waiting scene is the reward for waiting, not a part of the page (Luka, 2026-11-06).
              It unfolds under the last messages while Spotly thinks, where the card will appear, and folds
              away if Spotly asks a question instead. While you talk, nothing covers the conversation. */}
          <div
            className={`shrink-0 overflow-hidden transition-[height,margin,opacity] duration-500 ease-out lg:hidden ${
              thinking ? "mt-3 h-[min(46dvh,380px)] opacity-100" : "h-0 opacity-0"
            }`}
            onTransitionEnd={() => endRef.current?.scrollIntoView({ block: "end" })}
          >
            <WaitingScene stage={sceneStage} sky={sky} compact />
          </div>
          <div className={showCard ? "lg:mt-4" : "mt-4"}>
            <LocationPicker className="mb-2" />
            <ChatInput
              placeholder={transcribing ? "Writing it down..." : placeholder}
              disabled={thinking || transcribing}
              recording={captions.listening || recorder.state === "recording"}
              liveText={captions.text}
              onSend={(text) => send(text)}
              onTalk={() => talk()}
            />
          </div>
        </section>

        {/* Wide screens: the window onto Tbilisi sits where the card goes, until there's a pick
            (and again while Spotly looks for another one). */}
        {(!main || thinking) && (
          <div className="hidden min-h-0 flex-1 lg:flex">
            <WaitingScene stage={sceneStage} sky={sky} />
          </div>
        )}

        {/* Right: the pick */}
        {showCard && (
          <section className="flex min-h-0 flex-1 flex-col" aria-label="Spotly's pick">
            {/* Outside the scroll box below: inside, its round corner cut the button's edge */}
            {earlier.length > 0 && (
              <button
                type="button"
                onClick={goBack}
                data-track="back"
                className="mb-3 inline-flex h-11 max-w-full shrink-0 items-center gap-2 self-start rounded-full border border-line bg-card px-4 text-sm font-semibold transition hover:bg-chip"
              >
                <ArrowLeftIcon className="size-4 shrink-0" />
                <span className="truncate">Back to {earlier[earlier.length - 1].pick[0].place.name}</span>
              </button>
            )}
            {/* The scroll box is rounded like the card, so when you scroll the card is cut off with
                soft round corners instead of a hard straight line. No scrollbar: it sat on top of the photo.
                You still scroll with the wheel, trackpad or finger. */}
            {/* overflow-x-hidden: it only ever scrolls up and down, never sideways (swiping the photos on an iPhone
                used to carry on into this box and slide the whole card off to the side) */}
            <div className="scene-card-in min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain rounded-[28px] pb-2 [scrollbar-width:none]">
              {/* Phones: Spotly's last line above the card (on wide screens it's in the conversation).
                  Centered and kept away from the sides, so the box's round corners don't cut it. */}
              <p className="mb-3 px-6 pt-1 text-center font-medium lg:hidden">
                {lastMessage?.role === "assistant" && lastMessage.text}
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
                event={main.event}
                onShowAnother={showOtherPlaces}
              />
              {after && after.fromId === main.place.id && <AfterThis from={main.place} place={after.place} minutes={after.minutes} />}
              <Alternatives items={alternatives} onChoose={choose} />
              <ShowOtherPlaces onClick={showOtherPlaces} busy={thinking} noMoreLeft={noMoreLeft} />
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

type HeaderProps = { hasPick: boolean; weather: ReactNode; muted: boolean; onToggleMute: () => void };

function ChatHeader({ hasPick, weather, muted, onToggleMute }: HeaderProps) {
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
        {/* Spotly's voice on/off. Phones: it replaces the weather once there's a pick. Wide screens: always. */}
        <button
          type="button"
          onClick={onToggleMute}
          aria-label="Spotly's voice"
          aria-pressed={!muted}
          title={muted ? "Turn Spotly's voice on" : "Mute Spotly's voice"}
          className={`size-11 place-items-center rounded-full border border-line bg-card transition hover:bg-chip ${hasPick ? "grid" : "hidden lg:grid"}`}
        >
          {muted ? <SpeakerOffIcon className="size-5 text-muted" /> : <SpeakerIcon className="size-5" />}
        </button>
        <span className={hasPick ? "hidden lg:block" : undefined}>{weather}</span>
        <ThemeToggle className="hidden lg:grid" />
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
