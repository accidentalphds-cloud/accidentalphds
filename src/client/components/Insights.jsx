import { useMemo, useState } from "react";
import { INSIGHTS } from "../data/siteData.js";
import { epLabel, fmtTime, watchUrl } from "../utils.js";

export default function Insights({ episodes, today }) {
  const [topic, setTopic] = useState("All");
  const topics = useMemo(() => ["All", ...new Set(INSIGHTS.map((i) => i.topic))], []);
  const epByNum = useMemo(() => Object.fromEntries(episodes.map((e) => [e.number, e])), [episodes]);
  const shown = topic === "All" ? INSIGHTS : INSIGHTS.filter((i) => i.topic === topic);

  return (
    <section id="insights" className="section">
      <div className="container">
        <div className="section-head">
          <div>
            <p className="eyebrow">The good bits</p>
            <h2>Insights from the Podcast</h2>
            <p className="section-sub">Key takeaways from our conversations, for when you don't have an hour to listen.</p>
          </div>
        </div>

        <div className="filter-chips" role="tablist" aria-label="Filter insights by topic">
          {topics.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={t === topic}
              className={`chip ${t === topic ? "active" : ""}`}
              onClick={() => setTopic(t)}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="insight-grid">
          {shown.map((ins) => {
            const ep = epByNum[ins.episode];
            return (
              <article key={ins.title} className="insight-card">
                <span className="badge topic-tag">{ins.topic}</span>
                <h3>{ins.title}</h3>
                <p>{ins.text}</p>
                {ep && ep.date && ep.date <= today && (
                  <a className="insight-source" href={watchUrl(ep, ins.start)} target="_blank" rel="noopener noreferrer">
                    From {epLabel(ep)}: {ep.title}{ins.start > 0 ? ` · watch at ${fmtTime(ins.start)}` : ""} →
                  </a>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
