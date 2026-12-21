import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "./mongo";
import type { Episode, Host, Insight } from "@/content/site";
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
  // bios are kept in seed-data.ts (edited there), so they win over older copies in the database
  const bioByName = new Map(HOSTS.map((h) => [h.name, h.bio]));
  return rows.map((h) => ({ ...h, bio: bioByName.get(h.name) ?? h.bio }));
}
