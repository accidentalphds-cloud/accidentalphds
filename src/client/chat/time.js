/* Dates are stored in UTC and always shown in the viewer's own time zone, with the zone name */

export const fmtWhen = (iso) =>
  new Date(iso).toLocaleString(undefined, {
    weekday: "short", day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit", timeZoneName: "short"
  });

export const fmtMsgTime = (iso) => {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

/** UTC date → value for a "datetime-local" input, in this device's time zone */
export const toLocalInput = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export const myTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Download an .ics calendar file for the recording */
export function downloadIcs({ start, title, description, durationMin = 60 }) {
  const s = new Date(start);
  const e = new Date(s.getTime() + durationMin * 60000);
  const stamp = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (t) => String(t || "").replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => "\\" + m).replace(/\n/g, "\\n");
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//The Accidental PhDs//Podcast//EN", "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${stamp(s)}-${Math.random().toString(36).slice(2)}@theaccidentalphds`,
    `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(s)}`, `DTEND:${stamp(e)}`,
    `SUMMARY:${esc(title)}`, `DESCRIPTION:${esc(description)}`,
    "END:VEVENT", "END:VCALENDAR"
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "accidental-phds-recording.ics" });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Links that open the event already filled in, in Google Calendar / Outlook on the web */
export function calendarLinks({ start, title, description, durationMin = 60 }) {
  const s = new Date(start);
  const e = new Date(s.getTime() + durationMin * 60000);
  const google = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); // 20261210T143000Z (UTC)
  const outlook = (base) =>
    `${base}/calendar/0/deeplink/compose?` +
    new URLSearchParams({
      path: "/calendar/action/compose",
      rru: "addevent",
      subject: title,
      startdt: s.toISOString(),
      enddt: e.toISOString(),
      body: description || ""
    }).toString();
  return {
    google:
      "https://calendar.google.com/calendar/render?" +
      new URLSearchParams({ action: "TEMPLATE", text: title, dates: `${google(s)}/${google(e)}`, details: description || "" }).toString(),
    outlookCom: outlook("https://outlook.live.com"),
    office365: outlook("https://outlook.office.com")
  };
}
