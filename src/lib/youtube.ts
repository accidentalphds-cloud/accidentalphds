import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { SITE_CONFIG } from "@/content/site";
import { db } from "./mongo";

/** One upload from the podcast's YouTube channel */
export interface ChannelVideo {
  id: string;
  title: string;
  published: string; // ISO date-time
  url: string;
  short: boolean;
}

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

const FEED_SIZE = 15; // YouTube's feeds never list more than this

async function readFeed(query: string): Promise<ChannelVideo[]> {
  const res = await fetch(`https://www.youtube.com/feeds/videos.xml?${query}`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`YouTube feed ${res.status}`);
  const xml = await res.text();
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)]
    .map(([, e]) => {
      const id = e.match(/<yt:videoId>([\w-]+)<\/yt:videoId>/)?.[1] ?? "";
      const url = e.match(/<link rel="alternate" href="([^"]+)"/)?.[1] ?? `https://www.youtube.com/watch?v=${id}`;
      return {
        id,
        title: decode(e.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? ""),
        published: e.match(/<published>([^<]+)<\/published>/)?.[1] ?? "",
        url,
        short: url.includes("/shorts/")
      };
    })
    .filter((v) => v.id && v.published && !v.short); // full-length videos only, no Shorts
}

const newestFirst = (list: ChannelVideo[]) => [...list].sort((a, b) => b.published.localeCompare(a.published));

/** Keep every video ever seen in the database, so older ones stay once the feed is full */
async function remember(feed: ChannelVideo[], complete: boolean): Promise<ChannelVideo[]> {
  const known = db.collection<Omit<ChannelVideo, "id"> & { _id: string }>("channel_videos");
  if (feed.length) {
    await known.bulkWrite(feed.map(({ id, ...v }) => ({ updateOne: { filter: { _id: id }, update: { $set: v }, upsert: true } })));
    // a video that should be in the feed but isn't was removed from YouTube or made private
    if (complete) {
      const oldest = feed.length < FEED_SIZE ? "" : newestFirst(feed)[feed.length - 1].published;
      await known.deleteMany({ _id: { $nin: feed.map((v) => v.id) }, published: { $gte: oldest } });
    }
  }
  return (await known.find().toArray()).map(({ _id, ...v }) => ({ id: _id, ...v }));
}

/*
  All of the channel's full-length videos (Shorts left out), newest first, from YouTube's public feeds (no API key needed).
  The channel's own feed mixes in Shorts, which push the episodes out, so we read its "Videos" list
  (the channel id with UULF instead of UC). Refreshed every hour; if YouTube can't be reached, the videos seen before.
*/
export async function getChannelVideos(): Promise<ChannelVideo[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("content");
  const channelId = SITE_CONFIG.youtubeChannel.match(/\/channel\/([\w-]+)/)?.[1];
  if (!channelId) return [];
  let complete = true;
  let feed: ChannelVideo[] = [];
  try {
    feed = await readFeed(`playlist_id=${channelId.replace(/^UC/, "UULF")}`);
    if (!feed.length) throw new Error("the Videos list is empty");
  } catch (err) {
    complete = false;
    console.warn("[youtube] couldn't load the Videos list:", (err as Error).message);
    feed = await readFeed(`channel_id=${channelId}`).catch(() => []);
  }
  try {
    return newestFirst(await remember(feed, complete));
  } catch (err) {
    console.warn("[youtube] couldn't use the saved videos:", (err as Error).message);
    return newestFirst(feed);
  }
}
