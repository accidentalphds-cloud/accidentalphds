import { MongoClient, type Db } from "mongodb";
import { env } from "./env";

/*
  One MongoDB connection per server process (reused across hot reloads in development).
  The driver connects on the first query.
*/
const g = globalThis as unknown as { __aphdsMongo?: MongoClient; __aphdsIndexes?: Promise<void> };

export const mongoClient: MongoClient = (g.__aphdsMongo ??= new MongoClient(env.MONGODB_URI, {
  appName: "accidental-phds",
  maxPoolSize: 10
}));

export const db: Db = mongoClient.db(env.MONGODB_DB);

/** Create the indexes the app relies on (safe to call many times). */
export function ensureIndexes(): Promise<void> {
  g.__aphdsIndexes ??= (async () => {
    await Promise.all([
      db.collection("applications").createIndexes([
        { key: { user_id: 1, created_at: -1 } },
        { key: { created_at: -1 } },
        { key: { status: 1 } }
      ]),
      db.collection("messages").createIndex({ application_id: 1, created_at: 1 }),
      // withdrawn recording times used to stay in the chat, crossed out; now they are deleted
      db.collection("messages").deleteMany({ kind: "proposal", proposal_status: "withdrawn" }),
      db.collection("host_messages").createIndex({ created_at: -1 }),
      db.collection("recordings").createIndex({ application_id: 1, started_at: -1 }),
      db.collection("episodes").createIndex({ number: 1 }, { unique: true }),
      db.collection("articles").createIndex({ status: 1, published_at: -1 }),
      db.collection("subscribers").createIndexes([{ key: { token: 1 }, unique: true }, { key: { created_at: -1 } }]),
      db.collection("listener_questions").createIndex({ created_at: -1 }),
      db.collection("settings").createIndex({ key: 1 }, { unique: true }),
      db.collection("hosts").createIndex({ email: 1 }, { unique: true })
    ]);
  })().catch((err) => {
    g.__aphdsIndexes = undefined; // try again next time
    throw err;
  });
  return g.__aphdsIndexes;
}
