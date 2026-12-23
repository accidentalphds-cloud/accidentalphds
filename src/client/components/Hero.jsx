import Link from "next/link";
import { HOSTS, SITE_CONFIG } from "../data/siteData.js";
import { fmtLong, watchUrl } from "../utils.js";
import Thumb from "./Thumb.jsx";
import Guest from "./Guest.jsx";

export default function Hero({ latest, releasedCount, nextDate }) {
  return (
    <section className="hero">
      <div className="container hero-grid">
        <div className="hero-copy">
          <p className="eyebrow">{SITE_CONFIG.motto}</p>
          <h1>
            The Accidental <span className="highlight">PhDs</span>
          </h1>
          <p className="hero-mission">{SITE_CONFIG.mission}</p>
          <div className="hero-actions">
            <a href="#latest" className="btn btn-primary">
              ▶ Watch the latest episode
            </a>
            <Link href="/insights" className="btn btn-ghost">
              Explore PhD advice
            </Link>
          </div>
          <div className="hero-stats">
            <div>
              <strong>{releasedCount}</strong>
              <span>episodes released</span>
            </div>
            <div>
              <strong>{HOSTS.length}</strong>
              <span>hosts</span>
            </div>
            <div>
              <strong>
                {nextDate ? nextDate.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "Soon"}
              </strong>
              <span>next episode</span>
            </div>
          </div>
        </div>

        {latest && (
          <a className="hero-card" href={watchUrl(latest)} target="_blank" rel="noopener noreferrer">
            <Thumb episode={latest} priority />
            <div className="card-body">
              <div className="card-meta">
                <span className="badge badge-new">New episode</span>
                <span>Released {fmtLong(latest.date)}</span>
              </div>
              <h3>{latest.title}</h3>
              <Guest name={latest.guest} />
              <span className="watch-link">Watch on YouTube →</span>
            </div>
          </a>
        )}
      </div>
    </section>
  );
}
