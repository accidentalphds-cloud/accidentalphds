import "server-only";
import { db } from "./mongo";

export interface SubscriberDoc {
  _id: string; // email address, lowercase
  token: string; // for their unsubscribe link
  created_at: string;
}
export const subscribers = () => db.collection<SubscriberDoc>("subscribers");
