import { Suspense } from "react";
import { ChatScreen } from "@/components/ChatScreen";
import { FreshChat } from "@/components/FreshChat";
import { WeatherChip } from "@/components/WeatherChip";
import { getWeather } from "@/lib/weather";

// /chat?q=<message from Home>, or /chat?talk=1 (the talk button on Home: start recording right away)
export default function ChatPage({ searchParams }: PageProps<"/chat">) {
  return (
    // The search params are only known per request, so that part waits inside <Suspense>.
    <Suspense>
      <Chat searchParams={searchParams} />
    </Suspense>
  );
}

async function Chat({ searchParams }: Pick<PageProps<"/chat">, "searchParams">) {
  const { q, talk } = await searchParams;
  const message = typeof q === "string" ? q.trim().slice(0, 500) : "";

  // The waiting scene's window: real day/night and weather (null if Open-Meteo is down: the scene uses the clock), part of the day from today's sunrise and sunset
  const weather = await getWeather();
  const sky = {
    kind: weather?.kind ?? null,
    isDay: weather?.isDay ?? null,
    sunrise: weather?.sunrise ?? null,
    sunset: weather?.sunset ?? null,
  };

  // `key`: a new message from Home starts a fresh conversation (React forgets the old state).
  // The weather chip is a server component, so it's made here and handed to the client screen.
  // <FreshChat>: coming here from Home (a chip, a message, the talk button) always starts a new chat.
  return (
    <FreshChat>
      <ChatScreen
        key={message}
        initialMessage={message || undefined}
        startTalking={talk === "1"}
        weather={<WeatherChip variant="chat" />}
        sky={sky}
      />
    </FreshChat>
  );
}
