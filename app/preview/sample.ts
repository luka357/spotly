import type { ChatMessage } from "@/components/Messages";

// TEMPORARY sample conversation (from the design) for the /preview pages.
// In section 4 the real conversation comes from the AI.
export const questionMessages: ChatMessage[] = [
  {
    role: "user",
    text: "Finally some sun after all that rain. Me and my cousin want somewhere calm with a nice view.",
  },
  {
    role: "assistant",
    text: "Love that. Calm, a view, and the sun's finally out — good timing.",
    question: "How far are you happy to go?",
    options: ["Walking distance", "Short taxi ride", "Anywhere in the city"],
  },
];

export const pickMessages: ChatMessage[] = [
  ...questionMessages,
  { role: "user", text: "Walking distance" },
  {
    role: "assistant",
    text: "Here's my pick for the two of you. Want something livelier, or with food? Just tell me.",
  },
];

export const sampleReason =
  "The sun's out, so a riverside table under the trees fits. It's calm, the coffee is excellent, and it's easy to talk for hours.";
