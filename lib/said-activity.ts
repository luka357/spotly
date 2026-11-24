// Did the user really say they want to do this? (The Luza case, 22 Nov: on a "cheap date idea" the AI set
// activity "games", and "a said activity beats the occasion" let a billiard club through on a date.)
// The AI's activity is only kept when the user's own words name it (lib/chat.ts). When in doubt: not said.
//
// How words are matched:
// - English: the word must START with the stem ("walk" → walk, walks, walking; but not "sidewalk").
// - Georgian, in Georgian or Latin letters: the stem may sit anywhere inside a word, because Georgian verbs put
//   letters before it too: "ვითამაშოთ" = ვი + თამაშ + ოთ, "ბილიარდზე" = ბილიარდ + ზე.
// - First, look-alike phrases are taken out: "parking" and "walking distance" are not a walk.

import type { Activity } from "./rules.ts";

type Words = { start: string[]; inside: string[] };

const WORDS: Record<Activity, Words> = {
  coffee: {
    start: ["coffee", "espresso", "latte", "cappuccino", "cafe", "café"],
    inside: ["ყავა", "ყავი", "კაფე", "kafe"],
  },
  walk: {
    start: ["walk", "stroll", "hike", "hiking", "park", "wander"],
    inside: ["სეირნ", "პარკ", "ლაშქრ", "seirn"],
  },
  games: {
    start: [
      "game", "billiard", "snooker", "bowling", "darts", "quiz", "ping pong", "ping-pong", "table tennis", "foosball",
      "play pool", "playing pool", "shoot pool", "pool table", "game of pool", "pool hall",
    ],
    inside: ["თამაშ", "ბილიარდ", "ბოულინგ", "დარტს", "პინგ-პონგ", "პინგ პონგ", "tamash", "bilard", "biliard", "bouling"],
  },
  sport: {
    start: ["sport", "tennis", "padel", "football", "basketball", "volleyball", "gym", "climb", "bouldering", "swim"],
    inside: ["სპორტ", "ჩოგბურთ", "ტენის", "პადელ", "ფეხბურთ", "კალათბურთ", "ფრენბურთ", "ცურვ", "chogburt"],
  },
};

// Not an activity, although a stem is in them
const LOOK_ALIKES = ["walking distance", "walk distance", "parking", "car park", "პარკინგ", "პარკირ", "parkir"];

/** Lowercase, one form of each letter (é), one space between words, look-alike phrases taken out. */
function clean(text: string): string {
  let t = text.normalize("NFC").toLowerCase().replace(/\s+/g, " ");
  for (const phrase of LOOK_ALIKES) t = t.split(phrase).join(" ");
  return t;
}

/** True only if the user's own text names this activity (see the top of this file). */
export function saidActivity(userText: string, activity: Activity): boolean {
  const text = clean(userText);
  const words = WORDS[activity];
  if (words.inside.some((stem) => text.includes(stem))) return true;
  // A word start: the beginning of the text, or right after something that isn't a letter
  return words.start.some((stem) => {
    for (let i = text.indexOf(stem); i !== -1; i = text.indexOf(stem, i + 1)) {
      if (i === 0 || !/\p{L}/u.test(text[i - 1])) return true;
    }
    return false;
  });
}
