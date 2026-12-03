import { SITE_CONFIG } from "../data/siteData.js";
import Logo from "./Logo.jsx";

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
          <p className="footer-tag">Honest conversations about research and life.</p>
        </div>
        <div className="footer-links">
          {links.map(([label, url]) =>
            url.startsWith("http") ? (
              <a key={label} href={url} target="_blank" rel="noopener noreferrer">
                {label}
              </a>
            ) : (
              <a key={label} href={url}>
                {label}
              </a>
            )
          )}
        </div>
      </div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} The Accidental PhDs. All rights reserved.</span>
        <a href="/admin" className="host-login-link">Host login</a>
      </div>
    </footer>
  );
}
