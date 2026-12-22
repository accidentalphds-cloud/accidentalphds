import { useMemo, useState } from "react";
import Link from "next/link";
import { INSIGHTS } from "../data/siteData.js";
import { epLabel, fmtTime, watchUrl } from "../utils.js";
import ArticleCard from "./ArticleCard.jsx";

/** A short takeaway; ep is the released episode it comes from (or nothing) */
export function InsightCard({ ins, ep }) {
  return (
    <article className="insight-card">
      <span className="badge topic-tag">{ins.topic}</span>
      <h3>{ins.title}</h3>
      <p>{ins.text}</p>
      {ep && (
        <a className="insight-source" href={watchUrl(ep, ins.start)} target="_blank" rel="noopener noreferrer">
          From {epLabel(ep)}: {ep.title}{ins.start > 0 ? ` · watch at ${fmtTime(ins.start)}` : ""} →
        </a>
      )}
    </article>
  );
}

/** articles: the newest guides (may be none yet) */
export default function Insights({ episodes, articles }) {
  const [topic, setTopic] = useState("All");
  const topics = useMemo(() => ["All", ...new Set(INSIGHTS.map((i) => i.topic))], []);
  const epByNum = useMemo(() => Object.fromEntries(episodes.map((e) => [e.number, e])), [episodes]);
  // a taste of three; all of them are on the Insights page
  const shown = topic === "All" ? INSIGHTS.slice(0, 3) : INSIGHTS.filter((i) => i.topic === topic);

  return (
    <section id="insights" className="section">
      <div className="container">
        <div className="section-head">
          <div>
            <p className="eyebrow">The good bits</p>
            <h2>Insights from the Podcast</h2>
            <p className="section-sub">Key takeaways from our conversations, for when you don't have an hour to listen.</p>
          </div>
          <Link className="link-arrow" href="/insights">Search all insights →</Link>
        </div>

        {articles.length > 0 && (
          <div className="insight-grid insight-guides">
            {articles.map((a) => <ArticleCard key={a.slug} article={a} />)}
          </div>
        )}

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
          {shown.map((ins) => <InsightCard key={ins.title} ins={ins} ep={epByNum[ins.episode]} />)}
        </div>
      </div>
    </section>
  );
}
