import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "./mongo";
import type { Article, Episode, Host, Insight, Schedule } from "@/content/site";
import { DEFAULT_SCHEDULE } from "@/content/site";
import { EPISODES, HOSTS, INSIGHTS } from "@/content/seed-data";

/** If the database can't be reached (e.g. while building without it), show the starting content */
async function orFallback<T>(load: () => Promise<T[]>, fallback: T[]): Promise<T[]> {
  try {
    const rows = await load();
    return rows.length ? rows : fallback;
  } catch (err) {
    console.warn("[content] using built-in content:", (err as Error).message);
    return fallback;
  }
}

/*
  Public site content from MongoDB, cached (refreshed every few minutes, or immediately
  after a change via revalidateTag("content")).
*/
export async function getEpisodes(): Promise<Episode[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  return orFallback(async () => (await db.collection("episodes").find({}, { projection: { _id: 0 } }).sort({ number: -1 }).toArray()) as unknown as Episode[], EPISODES);
}

export async function getInsights(): Promise<Insight[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  const rows = await orFallback(async () => (await db.collection("insights").find({}, { projection: { _id: 0, order: 0 } }).sort({ order: 1 }).toArray()) as unknown as Insight[], INSIGHTS);
  // where in the episode each insight is discussed: the database's value, else the built-in one with the same title
  const startByTitle = new Map(INSIGHTS.map((i) => [i.title, i.start]));
  return rows.map((i) => (i.start ? i : { ...i, start: startByTitle.get(i.title) }));
}

export async function getHosts(): Promise<Host[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  const rows = await orFallback(async () => (await db.collection("hosts").find({}, { projection: { _id: 0, email: 0 } }).sort({ order: 1 }).toArray()) as unknown as Host[], HOSTS);
  // bios and profile details are kept in seed-data.ts (edited there), so they win over older copies in the database
  const builtIn = new Map(HOSTS.map((h) => [h.name, h]));
  return rows.map((h) => {
    const { bio = h.bio, interests, background, journey, links } = builtIn.get(h.name) ?? h;
    return { ...h, bio, interests, background, journey, links };
  });
}

/** Articles a host has published, newest first (drafts never leave the admin) */
export async function getArticles(): Promise<Article[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  return orFallback(async () => {
    const rows = await db.collection("articles").find({ status: "published" }).sort({ published_at: -1, _id: 1 }).toArray();
    return rows.map((a) => ({
      slug: String(a._id), title: a.title, topic: a.topic, summary: a.summary, body: a.body,
      video_id: a.video_id, published_at: a.published_at, updated_at: a.updated_at
    }));
  }, []);
}

/** The publishing rhythm, or null when the hosts chose not to show one */
export async function getSchedule(): Promise<Schedule | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("content");
  const [row] = await orFallback(async () => (await db.collection("settings").find({ key: "schedule" }).toArray()) as unknown as (Schedule | { every: null })[], [DEFAULT_SCHEDULE]);
  return row.every ? { every: row.every, anchor: row.anchor } : null;
}
