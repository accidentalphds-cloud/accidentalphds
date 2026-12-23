import { SITE_CONFIG } from "./data/siteData.js";

/** "2026-12-08" -> local Date at midnight */
export const parseDate = (str) => {
  const [y, m, d] = str.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const startOfToday = () => {
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return t;
};

export const fmtLong = (d) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export const daysUntil = (d, today) => Math.round((d - today) / 86400000);

export const countdownText = (n) =>
  n < 0 ? "Coming soon" : n === 0 ? "Out today" : n === 1 ? "Tomorrow" : n < 14 ? `In ${n} days` : `In ${Math.round(n / 7)} weeks`;

/** Pull the 11-character video id out of any common YouTube URL */
export const ytId = (url) => {
  const m = String(url || "").match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/);
  return m ? m[1] : null;
};

/** Episode link; with start (seconds) the video opens at that moment */
export const watchUrl = (ep, start) => {
  const id = ytId(ep.youtubeUrl);
  if (id && start > 0) return `https://www.youtube.com/watch?v=${id}&t=${Math.floor(start)}s`;
  return ep.youtubeUrl || SITE_CONFIG.youtubeChannel || "#";
};

/** 874 -> "14:34" */
export const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Split episodes into released (newest first) and upcoming (soonest first) */
// An episode is released once its date has come and it has a video link. Without a date it is "Date TBA", listed last.
export const splitEpisodes = (episodes, today) => {
  const eps = episodes.map((e) => ({ ...e, date: e.releaseDate ? parseDate(e.releaseDate) : null }));
  const isOut = (e) => Boolean(e.date && e.date <= today && e.youtubeUrl);
  const byDate = (a, b) => (a.date ? (b.date ? a.date - b.date : -1) : b.date ? 1 : a.number - b.number);
  return {
    all: eps,
    released: eps.filter(isOut).sort((a, b) => b.date - a.date),
    upcoming: eps.filter((e) => !isOut(e)).sort(byDate)
  };
};

/** Address of a host's page: /hosts/basil */
export const hostSlug = (h) => h.display_name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/** Date -> "2026-12-08" */
export const isoDate = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

/** Badge text: custom label (e.g. "Meet the Minds · Ep 1") or "Ep 3" */
export const epLabel = (ep) => ep.label || `Ep ${ep.number}`;

/** "Title| Name #phd #isro" -> "Title | Name" */
export const cleanTitle = (t) =>
  t.replace(/#[\p{L}\p{N}_]+/gu, "").replace(/\s*\|\s*/g, " | ").replace(/\s{2,}/g, " ").replace(/[\s|]+$/, "").trim();

/**
 * Everything published so far, newest first: the channel's full-length videos plus released
 * episodes that aren't in the channel feed. A video that is one of our episodes keeps the episode's details.
 */
export const channelFeed = (released, videos) => {
  const byVideo = new Map(released.filter((e) => ytId(e.youtubeUrl)).map((e) => [ytId(e.youtubeUrl), e]));
  const used = new Set();
  const items = videos.map((v) => {
    const ep = byVideo.get(v.id);
    if (ep) {
      used.add(ep);
      return { ...ep, key: `ep-${ep.number}` };
    }
    return {
      key: v.id, title: cleanTitle(v.title), youtubeUrl: v.url, date: parseDate(v.published.slice(0, 10)),
      label: "Video", guest: "", description: "", number: 0, duration: ""
    };
  });
  for (const e of released) if (!used.has(e)) items.push({ ...e, key: `ep-${e.number}` });
  return items.sort((a, b) => b.date - a.date);
};
