import { ChatScreen } from "@/components/ChatScreen";
import { questionMessages } from "../sample";

// TEMPORARY: conversation screen when Spotly asks a follow-up question.
// Open http://localhost:3000/preview/question
export default function QuestionPreview() {
  return <ChatScreen messages={questionMessages} />;
}
