"use client";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import ArticleCard from "../components/ArticleCard.jsx";
import { InsightCard } from "../components/Insights.jsx";

/*
  Everything on the Insights page, searched as you type.
  items: { kind: "article", …article card, text } | { kind: "takeaway", insight, ep, topic, text }
*/
export function InsightsList({ items, initialTopic = "All", initialQuery = "" }) {
  const [query, setQuery] = useState(initialQuery);
  const topics = useMemo(() => ["All", ...new Set(items.map((i) => i.topic))], [items]);
  const [picked, setTopic] = useState(initialTopic);
  const topic = topics.includes(picked) ? picked : "All";
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = items.filter((i) => (topic === "All" || i.topic === topic) && words.every((w) => i.text.includes(w)));
  const articles = shown.filter((i) => i.kind === "article");
  const takeaways = shown.filter((i) => i.kind === "takeaway");

  return (
    <>
      <div className="insights-tools">
        <input type="search" className="insights-search" placeholder="Search: interview, CV, funding…" aria-label="Search insights"
          value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="filter-chips" role="group" aria-label="Filter by topic">
          {topics.map((t) => (
            <button key={t} type="button" className={`chip ${t === topic ? "active" : ""}`} aria-pressed={t === topic} onClick={() => setTopic(t)}>{t}</button>
          ))}
        </div>
      </div>
      <p className="insights-count" role="status">{shown.length ? `${shown.length} ${shown.length === 1 ? "result" : "results"}` : ""}</p>

      {articles.length > 0 && (
        <section aria-labelledby="guides">
          <h2 id="guides">Guides</h2>
          <div className="insight-grid">{articles.map((a) => <ArticleCard key={a.slug} article={a} />)}</div>
        </section>
      )}
      {takeaways.length > 0 && (
        <section aria-labelledby="takeaways">
          <h2 id="takeaways">Quick takeaways</h2>
          <div className="insight-grid">{takeaways.map((t) => <InsightCard key={t.insight.title} ins={t.insight} ep={t.ep} />)}</div>
        </section>
      )}
      {!shown.length && (
        <p className="empty-state">
          Nothing found. Try another word{topic !== "All" ? " or topic" : ""}.{" "}
          <button type="button" className="link-btn" onClick={() => { setQuery(""); setTopic("All"); }}>Show everything</button>
        </p>
      )}
    </>
  );
}

/** Opens with the topic or search words from the link, e.g. /insights?topic=Careers */
export default function InsightsSearch({ items }) {
  const params = useSearchParams();
  return <InsightsList items={items} initialTopic={params.get("topic") || "All"} initialQuery={params.get("q") || ""} />;
}
