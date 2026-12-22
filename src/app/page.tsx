import { Suspense } from "react";
import { connection } from "next/server";
import { getArticles, getEpisodes, getInsights, getSchedule } from "@/lib/content";
import { readingTime } from "@/client/components/ArticleBody";
import { SITE_CONFIG, SITE_DESCRIPTION, SITE_URL } from "@/content/site";
import { JsonLd, ORGANIZATION, pageMeta } from "@/lib/seo";
import { getChannelVideos } from "@/lib/youtube";
import { ContentProvider } from "@/client/data/siteData";
import App from "@/client/App";

export const metadata = pageMeta({ title: "The Accidental PhDs | Podcast on PhD applications, research life and careers", path: "/" });

/*
  Home page. Episodes move from "Upcoming" to "Latest" by today's date, so the page is rendered on
  each visit (the content itself comes from the cache, so this stays fast).
*/
export default function HomePage() {
  return (
    <Suspense fallback={<p className="page-loading">Loading…</p>}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  await connection(); // render at request time: "today" must be the visitor's today, not the build day
  const [episodes, insights, videos, articles, schedule] = await Promise.all([
    getEpisodes(), getInsights(), getChannelVideos(), getArticles(), getSchedule()
  ]);
  const about = new Map(episodes.filter((e) => e.youtubeUrl).map((e) => [e.youtubeUrl.slice(-11), e.description]));
  return (
    <ContentProvider episodes={episodes} insights={insights} videos={videos}>
      <JsonLd graph={[
        ORGANIZATION,
        { "@type": "WebSite", "@id": `${SITE_URL}/#website`, name: SITE_CONFIG.title, url: SITE_URL, description: SITE_DESCRIPTION, publisher: { "@id": ORGANIZATION["@id"] } },
        {
          "@type": "PodcastSeries", name: SITE_CONFIG.title, url: SITE_URL, description: SITE_CONFIG.mission, image: `${SITE_URL}/icons/icon-512.png`,
          author: { "@id": ORGANIZATION["@id"] }
        },
        ...videos.map((v) => ({
          "@type": "VideoObject", name: v.title, description: about.get(v.id) || v.title, uploadDate: v.published, url: v.url,
          embedUrl: `https://www.youtube.com/embed/${v.id}`, thumbnailUrl: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`
        }))
      ]} />
      <App
        schedule={schedule}
        articles={articles.slice(0, 3).map((a) => ({ slug: a.slug, title: a.title, topic: a.topic, summary: a.summary, reading: readingTime(a.body) }))}
      />
    </ContentProvider>
  );
}
