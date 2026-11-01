import { notFound } from "next/navigation";
import { ChatScreen } from "@/components/ChatScreen";
import { getPlace } from "@/lib/places";
import { pickMessages, sampleReason } from "../sample";

// TEMPORARY: conversation screen after Spotly has picked a place.
// Open http://localhost:3000/preview/pick
export default function PickPreview() {
  const place = getPlace("cityhikers-specialty-coffee");
  if (!place) notFound();

  return (
    <ChatScreen
      messages={pickMessages}
      pick={{ place, reason: sampleReason, openStatus: { isOpen: true, label: "Open till 00:00" } }}
    />
  );
}
