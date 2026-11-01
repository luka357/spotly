import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { ChatScreen } from "@/components/ChatScreen";
import { getOpenStatus } from "@/lib/hours";
import { getPlace } from "@/lib/places";
import { pickMessages, sampleReason } from "../sample";

// TEMPORARY: conversation screen after Spotly has picked a place.
// Open http://localhost:3000/preview/pick           (CITYHIKERS)
// or     http://localhost:3000/preview/pick?id=...  (any place id from places.json)
export default function PickPreview({ searchParams }: PageProps<"/preview/pick">) {
  return (
    <Suspense>
      <PickPreviewContent searchParams={searchParams} />
    </Suspense>
  );
}

async function PickPreviewContent({ searchParams }: Pick<PageProps<"/preview/pick">, "searchParams">) {
  // "Open now" depends on the current time, so compute it per request, not at build time.
  await connection();
  const { id } = await searchParams;
  const place = getPlace(typeof id === "string" ? id : "cityhikers-specialty-coffee");
  if (!place) notFound();

  return (
    <ChatScreen
      messages={pickMessages}
      pick={{ place, reason: sampleReason, openStatus: getOpenStatus(place.hours) ?? undefined }}
    />
  );
}
