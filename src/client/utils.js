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
  n === 0 ? "Out today" : n === 1 ? "Tomorrow" : n < 14 ? `In ${n} days` : `In ${Math.round(n / 7)} weeks`;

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
// Episodes with no releaseDate count as upcoming ("Date TBA") and are listed after dated ones.
export const splitEpisodes = (episodes, today) => {
  const eps = episodes.map((e) => ({ ...e, date: e.releaseDate ? parseDate(e.releaseDate) : null }));
  const byDate = (a, b) => (a.date ? (b.date ? a.date - b.date : -1) : b.date ? 1 : a.number - b.number);
  return {
    all: eps,
    released: eps.filter((e) => e.date && e.date <= today).sort((a, b) => b.date - a.date),
    upcoming: eps.filter((e) => !e.date || e.date > today).sort(byDate)
  };
};

/** Badge text: custom label (e.g. "Meet the Minds · Ep 1") or "Ep 3" */
export const epLabel = (ep) => ep.label || `Ep ${ep.number}`;
