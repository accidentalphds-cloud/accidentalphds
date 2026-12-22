import { countdownText, daysUntil, epLabel, fmtLong } from "../utils.js";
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

export default function UpcomingEpisodes({ episodes, today, schedule }) {
  return (
    <section id="upcoming" className="section section-tinted">
      <div className="container">
        <div className="section-head">
          <div>
            <p className="eyebrow">Coming soon</p>
            <h2>Upcoming Episodes</h2>
            {schedule && (
              <p className="section-sub schedule-line">
                <strong>{scheduleText(schedule)}.</strong> Next one: {fmtLong(nextRelease(schedule, today))}.
              </p>
            )}
          </div>
          <a className="link-arrow" href={`${SITE_CONFIG.youtubeChannel}?sub_confirmation=1`} target="_blank" rel="noopener noreferrer">Subscribe on YouTube →</a>
        </div>
        {episodes.length ? (
          <ol className="upcoming-list">
            {episodes.map((ep, i) => (
              <li key={ep.number} className={`upcoming-item ${i === 0 ? "is-next" : ""}`}>
                <DateBlock date={ep.date && ep.date >= today ? ep.date : null} />
                <div>
                  <div className="card-meta">
                    <span className="badge">{epLabel(ep)}</span>
                    <span>{ep.date && ep.date >= today ? `Releases ${fmtLong(ep.date)}` : "Release date to be announced"}</span>
                  </div>
                  <h3>{ep.title}</h3>
                  <Guest name={ep.guest} />
                  <p className="desc">{ep.description}</p>
                </div>
                <span className="countdown">
                  {i === 0 && "Next up · "}
                  {ep.date ? countdownText(daysUntil(ep.date, today)) : "Coming soon"}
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
