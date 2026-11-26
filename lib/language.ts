import type { Transport } from "./transport.ts";

// Small helper shared by lib/ai.ts (the prompt) and lib/chat.ts (texts we write ourselves).

const GEORGIAN = /[\u10A0-\u10FF]/;

/**
 * Is the message mainly Georgian? People mix: Georgian with English slang or names ("მინდა რამე chill ადგილი",
 * "Fabrika-ში წავიდეთ") is Georgian; an English sentence with one Georgian word ("Where to get ხაჭაპური?") is English.
 * We count words: a word with any Georgian letter ("date-ზე") is Georgian. Georgian wins unless the Latin words are
 * more than twice as many.
 */
export function isMainlyGeorgian(text: string): boolean {
  const words = text.split(/\s+/);
  const georgian = words.filter((w) => GEORGIAN.test(w)).length;
  if (georgian === 0) return false;
  const latin = words.filter((w) => !GEORGIAN.test(w) && /[a-z]/i.test(w)).length;
  return georgian * 2 >= latin;
}

/** The message has words from both alphabets (slang, place names...). */
export function mixesLanguages(text: string): boolean {
  return GEORGIAN.test(text) && /[a-z]{2,}/i.test(text);
}

/**
 * Guesses the language from the alphabet, so even the smaller fallback model gets it right.
 * Georgian and Russian have their own letters; anything else we leave to the AI.
 */
export function guessLanguage(text: string): string {
  if (isMainlyGeorgian(text)) return "Georgian";
  if (/[\u0400-\u04FF]/.test(text)) return "Russian";
  return "the same language as that message (most likely English)";
}

export function isEnglish(text: string): boolean {
  return guessLanguage(text).includes("English");
}

// Texts Spotly writes itself (not the AI): errors, limits, "nothing left". Georgian chats get Georgian.
const TEXTS = {
  busy: {
    en: "I'm a bit overloaded right now. Give me a minute and try again.",
    ka: "ახლა ცოტა გადატვირთული ვარ. ერთ წუთში ისევ სცადე.",
  },
  error: {
    en: "Something went wrong on my side. Please try again.",
    ka: "ჩემს მხარეს რაღაც აირია. თავიდან სცადე, გთხოვ.",
  },
  dailyLimit: {
    en: "I've used up today's free answers. I'll be back around noon (Tbilisi time), see you then!",
    ka: "დღევანდელი უფასო პასუხები ამოიწურა. შუადღისას (თბილისის დროით) ისევ აქ ვიქნები!",
  },
  tooFast: {
    en: "Whoa, that's a lot of questions at once. Give me a minute and try again.",
    ka: "ვაა, ბევრი კითხვაა ერთად. ერთი წუთი მაცალე და ისევ სცადე.",
  },
  tooLong: {
    en: "This chat is getting long. Start a new search and tell me what you feel like now.",
    ka: "საუბარი უკვე გრძელდება. დაიწყე ახალი ძებნა და მითხარი, ახლა რა გინდა.",
  },
  nothingOpen: {
    en: "I've run out of places that are open and fit right now. Try a new search a bit later!",
    ka: "ამ წუთას ღია და შესაფერისი ადგილი აღარ დამრჩა. ცოტა მოგვიანებით სცადე ახალი ძებნა!",
  },
  nothingLeft: {
    en: "That's everything that fits and is open right now. Tell me what else could work for you?",
    ka: "ამ წუთას ესაა ყველაფერი, რაც შენს მოთხოვნას ერგება და ღიაა. მითხარი, სხვა რა გამოგადგებოდა?",
  },
  howAboutThis: {
    en: "How about this one?",
    ka: "ეს როგორ მოგწონს?",
  },
  orThisOne: {
    en: "Or this one.",
    ka: "ან ეს.",
  },
  leadIn: {
    en: "Got it.",
    ka: "კარგი.",
  },
  micNothing: {
    en: "I didn't hear anything. Tap the mic and try again.",
    ka: "ვერაფერი გავიგე. დააჭირე მიკროფონს და თავიდან სცადე.",
  },
  // The browser (or the phone's settings) said no to the microphone
  micBlocked: {
    en: "Your microphone is blocked for this site. Allow it in your browser's site settings (and for the browser in your phone's settings), then try again. Or just type.",
    ka: "მიკროფონი ამ საიტისთვის დაბლოკილია. დაუშვი ბრაუზერის საიტის პარამეტრებში (და ტელეფონის პარამეტრებში ამ ბრაუზერისთვის) და თავიდან სცადე. ან უბრალოდ დამიწერე.",
  },
  // Usually a browser inside another app (a link opened from Messenger or Instagram)
  micNoBrowserSupport: {
    en: "This browser can't use the microphone. Open this page in Safari or Chrome, or just type.",
    ka: "ამ ბრაუზერში მიკროფონი არ მუშაობს. გახსენი გვერდი Safari-ში ან Chrome-ში, ან უბრალოდ დამიწერე.",
  },
  micNotWorking: {
    en: "I couldn't start your microphone. Try again, or just type.",
    ka: "მიკროფონი ვერ ჩავრთე. თავიდან სცადე, ან უბრალოდ დამიწერე.",
  },
  didntHear: {
    en: "Sorry, I didn't catch that. Could you say it again?",
    ka: "ბოდიში, ვერ გავიგე. კიდევ ერთხელ მეტყვი?",
  },
  // Just "hi" / "გამარჯობა": greet back, then say what to tell us
  greeting: {
    en: "Hi! I'm Spotly. Tell me what you're in the mood for, or who you're going with, and I'll find you a place.",
    ka: "გამარჯობა! მე Spotly ვარ. მითხარი, რის ხასიათზე ხარ ან ვისთან ერთად მიდიხარ, და ადგილს მოგიძებნი.",
  },
  // "Wait", "hmm": not a request yet, so no place, just this
  listening: {
    en: "Sure, I'm listening. Tell me what you're in the mood for, or who you're going with.",
    ka: "კი, გისმენ. მითხარი, რის ხასიათზე ხარ ან ვისთან ერთად მიდიხარ.",
  },
  offTopic: {
    en: "I can only help you find a place in Tbilisi. Where to?",
    ka: "მე მხოლოდ თბილისში ადგილის პოვნაში დაგეხმარები. სად წავიდეთ?",
  },
} as const;

export type TextKey = keyof typeof TEXTS;

/** The line about the place for afterwards ("coffee, then a walk"). Written by us, so the AI can't get it wrong. */
export function afterLine(name: string, minutes: number, userText: string): string {
  return isMainlyGeorgian(userText)
    ? `მერე კი ${name} აქედან დაახლოებით ${minutes} წუთის სავალზეა.`
    : `For afterwards, ${name} is about a ${minutes}-minute walk from there.`;
}

/**
 * The line when nothing was within the user's distance limit and we widened it (lib/reach.ts). Written by us,
 * not the AI. Both languages here, so they're easy to read and fix. km = straight line, rounded to 0.1.
 * The real distance, never "a bit farther" (it can be 9 km: the Zeche case, 26 Nov). On foot: a taxi or a bus.
 */
export function fartherLine(km: number, userText: string, transport: Transport | null = null): string {
  const onFoot = transport === "foot";
  return isMainlyGeorgian(userText)
    ? `ასე ახლოს ვერაფერი ვიპოვე, ეს დაახლოებით ${km} კმ-შია პირდაპირი ხაზით${onFoot ? ", ამიტომ ტაქსით ან ავტობუსით წასვლა ჯობია" : ""}.`
    : `Nothing that close; this one is about ${km} km away in a straight line${onFoot ? ", so a taxi or a bus may be easier" : ""}.`;
}

/** Spotly's line when the user goes back to the place shown before ("Back to ..." under the card). */
export function backLine(name: string, language: "ka" | "en"): string {
  return language === "ka" ? `კარგი, ისევ ${name}.` : `Sure, back to ${name}.`;
}

/** One of Spotly's own texts, in Georgian if the user writes Georgian, otherwise English. */
export function spotlyText(key: TextKey, userText: string): string {
  return spotlyTextIn(key, isMainlyGeorgian(userText) ? "ka" : "en");
}

/** One of Spotly's own texts in a given language (e.g. the language picked for the microphone). */
export function spotlyTextIn(key: TextKey, language: "ka" | "en"): string {
  return TEXTS[key][language];
}

/** A plain opening line that names the main pick, when the AI's own line can't be used. */
export function pickLine(name: string, userText: string): string {
  return isMainlyGeorgian(userText) ? `სცადე ${name}.` : `Try ${name}.`;
}

// The reply names the wrong place.
// Seen 2026-11-09: main pick Cafe Mziuri, but the reply said "A budget date? Cafe Madeleine works."

// Words too common to tell places apart ("Cafe Mziuri" and "cafe Madeleine" both have "cafe")
// Parts of town too: "a quiet café in Vake" doesn't name Vake Park
const COMMON_NAME_WORDS =
  /^(cafe|café|bar|the|and|restaurant|coffee|tbilisi|wine|club|house|spot|park|terrace|lounge|by|lake|old|vake|vera|saburtalo|mtatsminda|sololaki|abanotubani|avlabari|chughureti|didube|dighomi|lisi|isani)$/;

function nameWords(name: string): string[] {
  return name.toLowerCase().split(/[\s\-&,.()'’]+/).filter((w) => w.length >= 3 && !COMMON_NAME_WORDS.test(w));
}

/** The text names this place: a distinctive word of its name (lenient: the AI shortens names).
 *  A name made only of common words ("Mtatsminda Park", "Vake Park") must appear whole. */
export function namesPlace(text: string, name: string): boolean {
  const lower = text.toLowerCase();
  const words = nameWords(name);
  if (words.length === 0) return lower.includes(name.toLowerCase());
  return words.some((w) => lower.includes(w));
}

/** The text clearly names this place: every distinctive word of its name, as whole words ("beer" alone isn't
 *  "Process Craft Beer Bar"), or the whole name when it's only common words. */
function clearlyNamesPlace(text: string, name: string): boolean {
  const words = nameWords(name);
  if (words.length === 0) return text.toLowerCase().includes(name.toLowerCase());
  const textWords = new Set(text.toLowerCase().split(/[^\p{L}\p{N}]+/u));
  return words.every((w) => textWords.has(w));
}

/**
 * The reply names another place from the list, and not the main pick: it would sit above the wrong card.
 * Returns that other place's name, or null. Exported for tests.
 */
export function replyNamesOtherPlace(reply: string, mainName: string, otherNames: string[]): string | null {
  if (namesPlace(reply, mainName)) return null;
  return otherNames.find((name) => name !== mainName && clearlyNamesPlace(reply, name)) ?? null;
}
