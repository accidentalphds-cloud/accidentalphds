import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { SITE_CONFIG } from "@/content/site";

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

/*
  The channel's full-length videos (Shorts left out), newest first, from YouTube's public feed (no API key needed).
  The feed lists the 15 most recent uploads (Shorts included), so older videos also come from the episodes list. Refreshed every hour; an empty list if YouTube can't be reached.
*/
export async function getChannelVideos(): Promise<ChannelVideo[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("content");
  const channelId = SITE_CONFIG.youtubeChannel.match(/\/channel\/([\w-]+)/)?.[1];
  if (!channelId) return [];
  try {
    const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, { signal: AbortSignal.timeout(8000) });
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
      .filter((v) => v.id && v.published && !v.short) // full-length videos only, no Shorts
      .sort((a, b) => b.published.localeCompare(a.published));
  } catch (err) {
    console.warn("[youtube] couldn't load the channel feed:", (err as Error).message);
    return [];
  }
}
