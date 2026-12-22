import { parseDate } from "./utils.js";

/*
  The publishing rhythm the hosts set in Admin → Schedule: { every: "week" | "two-weeks" | "month", anchor: "YYYY-MM-DD" }.
  The anchor is one release date; its weekday (and for "month" its place in the month) gives all the others.
*/
const ORDINAL = ["first", "second", "third", "fourth", "last"];
const nth = (d) => Math.ceil(d.getDate() / 7); // 1–5: the first … fifth Sunday of its month

/** The next release date, today included */
export function nextRelease(schedule, today) {
  if (!schedule) return null;
  const anchor = parseDate(schedule.anchor);
  if (anchor >= today) return anchor;
  if (schedule.every !== "month") {
    const step = schedule.every === "week" ? 7 : 14;
    const days = Math.round((today - anchor) / 86400000);
    return new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + Math.ceil(days / step) * step);
  }
  for (let m = 0; ; m++) {
    const first = new Date(today.getFullYear(), today.getMonth() + m, 1);
    const day = 1 + ((anchor.getDay() - first.getDay() + 7) % 7) + (nth(anchor) - 1) * 7;
    const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const date = new Date(first.getFullYear(), first.getMonth(), day > daysInMonth ? day - 7 : day);
    if (date >= today) return date;
  }
}

/** "New episodes every second Sunday" */
export function scheduleText({ every, anchor }) {
  const d = parseDate(anchor);
  const weekday = d.toLocaleDateString("en-GB", { weekday: "long" });
  if (every === "week") return `New episodes every ${weekday}`;
  if (every === "two-weeks") return `New episodes every second ${weekday}`;
  return `New episodes on the ${ORDINAL[nth(d) - 1]} ${weekday} of every month`;
}
