"use client";
import { useEffect, useMemo, useState } from "react";
import { EPISODES, VIDEOS } from "./data/siteData.js";
import { channelFeed, splitEpisodes, startOfToday } from "./utils.js";
import ScienceBackground from "./components/ScienceBackground.jsx";
import Header from "./components/Header.jsx";
import Hero from "./components/Hero.jsx";
import LatestEpisodes from "./components/LatestEpisodes.jsx";
import UpcomingEpisodes from "./components/UpcomingEpisodes.jsx";
import Insights from "./components/Insights.jsx";
import Hosts from "./components/Hosts.jsx";
import GuestForm from "./components/GuestForm.jsx";
import Footer from "./components/Footer.jsx";

export default function App() {
  const [today] = useState(startOfToday);
  const { all, released, upcoming } = useMemo(() => splitEpisodes(EPISODES, today), [today]);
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
        <Hero latest={released[0]} releasedCount={released.length} next={upcoming[0]} />
        <LatestEpisodes episodes={feed} />
        <UpcomingEpisodes episodes={upcoming} today={today} />
        <Insights episodes={all} today={today} />
        <Hosts />
        <GuestForm />
      </main>
      <Footer />
    </>
  );
}
