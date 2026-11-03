import { notFound } from "next/navigation";
import { PlacePick } from "@/components/PlaceCard";
import { getPlace } from "@/lib/places";

// TEMPORARY page for checking components while we build the UI. Delete before shipping.
// Open http://localhost:3000/preview
export default function Preview() {
  const place = getPlace("cityhikers-specialty-coffee");
  if (!place) notFound();

  // Sample values: later the AI writes the reason and the rules compute the open status.
  const reason = place.summary;
  const goodToKnow = place.cons[0] ?? "";
  const openStatus = { isOpen: true, label: "Open till 00:00" };

  return (
    <main className="flex flex-col gap-12 p-5">
      <section>
        <h1 className="mb-3 text-sm font-semibold text-muted">Phone width (350px)</h1>
        <div className="max-w-[350px]">
          <PlacePick place={place} reason={reason} goodToKnow={goodToKnow} openStatus={openStatus} />
        </div>
      </section>

      <section>
        <h1 className="mb-3 text-sm font-semibold text-muted">Wide (browser right column, 830px)</h1>
        <div className="max-w-[830px]">
          <PlacePick place={place} reason={reason} goodToKnow={goodToKnow} openStatus={openStatus} />
        </div>
      </section>
    </main>
  );
}
