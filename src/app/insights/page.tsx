import { Suspense } from "react";
import InsightsShell from "@/client/insights/InsightsShell";
import InsightsSearch, { InsightsList } from "@/client/insights/InsightsSearch";
import Newsletter from "@/client/components/Newsletter";
import { readingTime } from "@/client/components/ArticleBody";
import { getArticles, getEpisodes, getInsights } from "@/lib/content";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "Insights: PhD guides and advice | The Accidental PhDs",
  description: "Search practical guides and short takeaways from researchers: PhD positions, professor emails, CVs, interviews, funding and careers.",
  path: "/insights"
});

export default async function InsightsPage() {
  const [articles, insights, episodes] = await Promise.all([getArticles(), getInsights(), getEpisodes()]);
  const released = new Map(episodes.filter((e) => e.releaseDate && e.youtubeUrl).map((e) => [e.number, e]));
  const items = [
    ...articles.map(({ body, ...a }) => ({
      kind: "article" as const, ...a, reading: readingTime(body), text: `${a.title} ${a.topic} ${a.summary} ${body}`.toLowerCase()
    })),
    ...insights.map((i) => ({
      kind: "takeaway" as const, topic: i.topic, insight: i, ep: released.get(i.episode), text: `${i.title} ${i.topic} ${i.text}`.toLowerCase()
    }))
  ];
  return (
    <InsightsShell>
      <p className="eyebrow">Insights</p>
      <h1>Advice from researchers who have been there</h1>
      <p className="section-sub">Guides and short takeaways from our episodes. Search them or pick a topic.</p>
      {/* the full list is in the page itself, for search engines and slow connections; the link's topic is applied after */}
      <Suspense fallback={<InsightsList items={items} />}>
        <InsightsSearch items={items} />
      </Suspense>
      <Newsletter />
    </InsightsShell>
  );
}
