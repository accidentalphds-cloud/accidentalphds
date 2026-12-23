import { countdownText, daysUntil, epLabel, fmtLong, isoDate } from "../utils.js";
import Guest from "./Guest.jsx";
import { nextRelease, scheduleText } from "../schedule.js";
import { SITE_CONFIG } from "../data/siteData.js";

function DateBlock({ date }) {
  if (!date) {
    return (
      <div className="date-block">
        <div className="mon">Date</div>
        <div className="day day-tba">TBA</div>
      </div>
    );
  }
  return (
    <div className="date-block">
      <div className="mon">{date.toLocaleDateString("en-GB", { month: "short" })}</div>
      <div className="day">{date.getDate()}</div>
      <div className="yr">{date.getFullYear()}</div>
    </div>
  );
}

/** Reminder for a release day, in the visitor's own calendar */
function CalendarLinks({ date }) {
  const day = isoDate(date).replaceAll("-", "");
  const after = isoDate(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)).replaceAll("-", "");
  const google = new URLSearchParams({ action: "TEMPLATE", text: `New episode: ${SITE_CONFIG.title}`, dates: `${day}/${after}`, details: "Watch it at https://accidentalphds.com" });
  return (
    <p className="calendar-links">
      <span>🔔 Remind me:</span>
      <a href={`https://calendar.google.com/calendar/render?${google}`} target="_blank" rel="noopener noreferrer">Google Calendar</a>
      <a href={`/calendar?date=${isoDate(date)}`} download>Apple or Outlook</a>
    </p>
  );
}

/*
  Each episode is one of: confirmed (a host gave it a date), planned (no date yet, but it is next in line,
  so it gets the next release day of the schedule), or a planned topic without any date.
*/
export default function UpcomingEpisodes({ episodes, today, schedule }) {
  const confirmed = episodes.some((e) => e.date && e.date >= today);
  const rows = episodes.map((ep, i) => {
    if (ep.date && ep.date >= today) return { ep, date: ep.date, text: `Releases ${fmtLong(ep.date)}` };
    const date = i === 0 && !confirmed ? nextRelease(schedule, today) : null;
    return { ep, date, text: date ? `Planned for ${fmtLong(date)}` : "Planned topic · date to be announced" };
  });
  const next = rows[0]?.date || nextRelease(schedule, today);
  return (
    <section id="upcoming" className="section section-tinted">
      <div className="container">
        <div className="section-head">
          <div>
            <p className="eyebrow">Coming soon</p>
            <h2>Upcoming Episodes</h2>
            {schedule && (
              <p className="section-sub schedule-line">
                <strong>{scheduleText(schedule)}.</strong> Next one: {fmtLong(next)}.
              </p>
            )}
            {next && <CalendarLinks date={next} />}
          </div>
          <a className="link-arrow" href={`${SITE_CONFIG.youtubeChannel}?sub_confirmation=1`} target="_blank" rel="noopener noreferrer">Subscribe on YouTube →</a>
        </div>
        {episodes.length ? (
          <ol className="upcoming-list">
            {rows.map(({ ep, date, text }, i) => (
              <li key={ep.number} className={`upcoming-item ${i === 0 ? "is-next" : ""}`}>
                <DateBlock date={date} />
                <div>
                  <div className="card-meta">
                    <span className="badge">{epLabel(ep)}</span>
                    <span>{text}</span>
                  </div>
                  <h3>{ep.title}</h3>
                  <Guest name={ep.guest} />
                  <p className="desc">{ep.description}</p>
                </div>
                <span className="countdown">
                  {i === 0 && "Next up · "}
                  {date ? countdownText(daysUntil(date, today)) : "Coming soon"}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="empty-state">New episodes will be announced soon.</p>
        )}
      </div>
    </section>
  );
}
