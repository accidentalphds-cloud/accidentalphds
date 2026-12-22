import { Suspense } from "react";
import Link from "next/link";
import { SITE_CONFIG } from "../data/siteData.js";
import Logo from "./Logo.jsx";
import SocialIcon from "./SocialIcon.jsx";

/** Read on each visit, so pages prepared in advance never show last year */
const Year = () => new Date().getFullYear();

export default function Footer() {
  const links = [
    ["YouTube", SITE_CONFIG.youtubeChannel],
    ["Spotify", SITE_CONFIG.spotify],
    ["Instagram", SITE_CONFIG.instagram],
    ["LinkedIn", SITE_CONFIG.linkedin],
    ["Facebook", SITE_CONFIG.facebook],
    ["Telegram", SITE_CONFIG.telegram],
    ["Email us", SITE_CONFIG.email && `mailto:${SITE_CONFIG.email}`]
  ].filter(([, url]) => url);

  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <Logo className="logo-light" />
          <p className="footer-tag">{SITE_CONFIG.motto}</p>
        </div>
        <div className="footer-links">
          {links.map(([label, url]) => {
            const external = url.startsWith("http");
            return (
              <a
                key={label}
                href={url}
                aria-label={label}
                title={label}
                {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              >
                <SocialIcon name={label} />
              </a>
            );
          })}
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© <Suspense fallback={null}><Year /></Suspense> The Accidental PhDs. All rights reserved.</span>
        <span className="footer-legal">
          <Link href="/insights" className="host-login-link">Insights</Link>
          <a href="/privacy" className="host-login-link">Privacy</a>
          <a href="/admin" className="host-login-link">Host login</a>
        </span>
      </div>
    </footer>
  );
}
