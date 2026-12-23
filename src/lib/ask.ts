import "server-only";
import { db } from "./mongo";

/** A question from a listener, sent with the "Ask the hosts" box. (Interview questions for a guest are something else.) */
export interface AskDoc {
  _id: string;
  question: string;
  name: string; // "" = not given
  email: string; // "" = not given
  status: "new" | "planned" | "answered";
  created_at: string;
}
export const listenerQuestions = () => db.collection<AskDoc>("listener_questions");
