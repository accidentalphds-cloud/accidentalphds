import { SITE_CONFIG } from "../data/siteData.js";
import { epLabel, fmtLong, watchUrl } from "../utils.js";
import Thumb from "./Thumb.jsx";
import Guest from "./Guest.jsx";

function EpisodeCard({ ep }) {
  return (
    <a
      className="episode-card"
      href={watchUrl(ep)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Watch ${epLabel(ep)}: ${ep.title} on YouTube`}
    >
      <Thumb episode={ep} />
      <div className="card-body">
        <div className="card-meta">
          <span className="badge">{epLabel(ep)}</span>
          <span>Released {fmtLong(ep.date)}</span>
        </div>
        <h3>{ep.title}</h3>
        <Guest name={ep.guest} />
        <p className="desc">{ep.description}</p>
        <span className="watch-link">▶ Watch on YouTube</span>
      </div>
    </a>
  );
}

export default function LatestEpisodes({ episodes }) {
  return (
    <section id="latest" className="section">
      <div className="container">
        <div className="section-head">
          <div>
            <p className="eyebrow">Now streaming</p>
            <h2>Latest Episodes</h2>
          </div>
          <a className="link-arrow" href={SITE_CONFIG.youtubeChannel || "#"} target="_blank" rel="noopener noreferrer">
            See all on YouTube →
          </a>
        </div>
        {episodes.length ? (
          <div className="episode-grid">
            {episodes.map((ep) => (
              <EpisodeCard key={ep.number} ep={ep} />
            ))}
          </div>
        ) : (
          <p className="empty-state">Our first episode is on its way.</p>
        )}
      </div>
    </section>
  );
}
