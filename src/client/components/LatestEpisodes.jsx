import { useEffect, useRef, useState } from "react";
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
        {ep.guest && <Guest name={ep.guest} />}
        {ep.description && <p className="desc">{ep.description}</p>}
        <span className="watch-link">▶ Watch on YouTube</span>
      </div>
    </a>
  );
}

/** How many cards fit in one row of the grid (it follows the screen width) */
function useColumns(ref) {
  const [cols, setCols] = useState(0); // 0 = not measured yet
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setCols(Math.max(1, getComputedStyle(el).gridTemplateColumns.split(" ").filter(Boolean).length));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return cols;
}

/** Everything published on the channel, newest first: one row, then a row more per "Show more" */
export default function LatestEpisodes({ episodes }) {
  const gridRef = useRef(null);
  const cols = useColumns(gridRef);
  const [rows, setRows] = useState(1);
  // before measuring, three cards are sent and site.css hides those that don't fit in one row, so nothing jumps
  const shown = episodes.slice(0, (cols || 3) * rows);
  const more = episodes.length - shown.length;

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
          <>
            <div className={`episode-grid ${cols ? "" : "is-first"}`} ref={gridRef}>
              {shown.map((ep) => (
                <EpisodeCard key={ep.key || ep.number} ep={ep} />
              ))}
            </div>
            {(more > 0 || rows > 1) && (
              <div className="episode-more">
                {more > 0 && (
                  <button type="button" className="btn btn-ghost" onClick={() => setRows((r) => r + 1)}>
                    Show more ({more})
                  </button>
                )}
                {rows > 1 && (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      setRows(1);
                      document.getElementById("latest")?.scrollIntoView({ behavior: "smooth" });
                    }}
                  >
                    Show less
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
          <p className="empty-state">Our first episode is on its way.</p>
        )}
      </div>
    </section>
  );
}
