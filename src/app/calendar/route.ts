import { z } from "zod";
import { SITE_CONFIG, SITE_URL } from "@/content/site";

/** /calendar?date=2027-01-03 → a calendar file with an all-day reminder for that release day (Apple Calendar, Outlook …) */
export function GET(req: Request) {
  const date = z.iso.date().safeParse(new URL(req.url).searchParams.get("date"));
  if (!date.success) return new Response("Unknown date", { status: 400 });
  const day = date.data.replaceAll("-", "");
  const next = new Date(Date.parse(date.data) + 86400000).toISOString().slice(0, 10).replaceAll("-", "");
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//The Accidental PhDs//Website//EN", "BEGIN:VEVENT",
    `UID:episode-${day}@accidentalphds.com`, `DTSTAMP:${day}T000000Z`, `DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${next}`,
    `SUMMARY:New episode: ${SITE_CONFIG.title}`, `DESCRIPTION:Watch it at ${SITE_URL}`, `URL:${SITE_URL}`, "TRANSP:TRANSPARENT",
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:New episode today", "TRIGGER:PT9H", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", ""
  ].join("\r\n");
  return new Response(ics, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="accidental-phds-episode.ics"' }
  });
}
