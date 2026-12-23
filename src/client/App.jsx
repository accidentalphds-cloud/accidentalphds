"use client";
import { useEffect, useMemo, useState } from "react";
import { EPISODES, VIDEOS } from "./data/siteData.js";
import { channelFeed, splitEpisodes, startOfToday } from "./utils.js";
import { nextRelease } from "./schedule.js";
import ScienceBackground from "./components/ScienceBackground.jsx";
import Header from "./components/Header.jsx";
import Hero from "./components/Hero.jsx";
import LatestEpisodes from "./components/LatestEpisodes.jsx";
import UpcomingEpisodes from "./components/UpcomingEpisodes.jsx";
import Insights from "./components/Insights.jsx";
import Hosts from "./components/Hosts.jsx";
import GuestForm from "./components/GuestForm.jsx";
import AskHosts from "./components/AskHosts.jsx";
import Newsletter from "./components/Newsletter.jsx";
import StartHere from "./components/StartHere.jsx";
import Footer from "./components/Footer.jsx";

/**
 * @param {{ articles?: { slug: string, title: string, topic: string, summary: string, reading: string }[], schedule?: import("@/content/site").Schedule | null }} props
 * articles: the newest guides; schedule: the publishing rhythm, or null
 */
export default function App({ articles = [], schedule = null }) {
  const [today] = useState(startOfToday);
  const { released, upcoming } = useMemo(() => splitEpisodes(EPISODES, today), [today]);
  const nextDate = upcoming.find((e) => e.date && e.date >= today)?.date || nextRelease(schedule, today);
  const feed = useMemo(() => channelFeed(released, VIDEOS), [released]);

  // Coming back from the profile/dashboard pages with a link like "#guest": scroll to that section
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id && !id.startsWith("/")) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
  }, []);

  return (
    <>
      <ScienceBackground />
      <Header />
      <main id="top">
        <Hero latest={feed[0]} releasedCount={feed.length} nextDate={nextDate} />
        <StartHere />
        <LatestEpisodes episodes={feed} />
        <UpcomingEpisodes episodes={upcoming} today={today} schedule={schedule} />
        <Insights episodes={released} articles={articles} />
        <div className="container"><Newsletter /></div>
        <Hosts />
        <div className="container"><AskHosts /></div>
        <GuestForm />
      </main>
      <Footer />
    </>
  );
}
