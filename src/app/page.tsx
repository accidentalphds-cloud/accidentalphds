import { Suspense } from "react";
import { connection } from "next/server";
import { getEpisodes, getInsights } from "@/lib/content";
import { getChannelVideos } from "@/lib/youtube";
import { ContentProvider } from "@/client/data/siteData";
import App from "@/client/App";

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
  const [episodes, insights, videos] = await Promise.all([getEpisodes(), getInsights(), getChannelVideos()]);
  return (
    <ContentProvider episodes={episodes} insights={insights} videos={videos}>
      <App />
    </ContentProvider>
  );
}
