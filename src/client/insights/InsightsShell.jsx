"use client";
import ScienceBackground from "../components/ScienceBackground.jsx";
import Header from "../components/Header.jsx";
import Footer from "../components/Footer.jsx";

/** Header, background and footer around the Insights pages */
export default function InsightsShell({ children }) {
  return (
    <>
      <ScienceBackground />
      <Header base="/" />
      <main className="container insights-page">{children}</main>
      <Footer />
    </>
  );
}
