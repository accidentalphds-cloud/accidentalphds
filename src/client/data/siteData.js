"use client";
/*
  Site content for the screens. Fixed settings come from src/content/site.ts; hosts, episodes and
  insights come from MongoDB and are handed in by the server through <ContentProvider>.
  The arrays are filled in place, so screens can keep importing HOSTS / EPISODES / INSIGHTS.
*/
export { SITE_CONFIG } from "@/content/site";

export const HOSTS = [];
export const EPISODES = [];
export const INSIGHTS = [];
export const VIDEOS = []; // uploads on the YouTube channel, newest first

const fill = (target, source) => {
  if (source) target.splice(0, target.length, ...source);
};

/**
 * Put server-loaded content into place before the screens below it render.
 * @param {{ hosts?: object[], episodes?: object[], insights?: object[], videos?: object[], children?: import("react").ReactNode }} props
 */
export function ContentProvider({ hosts, episodes, insights, videos, children }) {
  fill(HOSTS, hosts);
  fill(EPISODES, episodes);
  fill(INSIGHTS, insights);
  fill(VIDEOS, videos);
  return children;
}
