import type { RefineChip } from "@/lib/refine";
import { CloseIcon, PlusIcon } from "./icons";

type Props = {
  chips: RefineChip[];
  onChoose: (message: string) => void; // sends the chip's message, like typing it
  busy?: boolean; // Spotly is thinking: wait
};

// Changeable options (on trial, lib/refine.ts): one row of small chips above the card.
// "x" chips are what Spotly understood (tap: it no longer matters), "+" chips change the pick.
// The row scrolls sideways if it doesn't fit, so it never takes more than one line.
export function RefineChips({ chips, onChoose, busy = false }: Props) {
  if (chips.length === 0) return null;
  return (
    <ul className="mb-3 flex gap-2 overflow-x-auto [scrollbar-width:none]" aria-label="Change the pick">
      {chips.map((chip) => (
        <li key={chip.message} className="shrink-0">
          <button
            type="button"
            onClick={() => onChoose(chip.message)}
            disabled={busy}
            aria-label={chip.message}
            className={`flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition disabled:opacity-40 ${
              chip.kind === "remove" ? "bg-ink text-bg" : "border border-line bg-card hover:bg-chip"
            }`}
          >
            {chip.kind === "add" && <PlusIcon className="size-3.5" />}
            {chip.label}
            {chip.kind === "remove" && <CloseIcon className="size-3.5 opacity-70" />}
          </button>
        </li>
      ))}
    </ul>
  );
}
