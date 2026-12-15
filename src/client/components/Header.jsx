import { useState } from "react";
import Logo from "./Logo.jsx";
import useUser from "../chat/useUser.js";
import { useInstallPrompt } from "./AppInstall.jsx";

const LINKS = [
  ["#latest", "Episodes"],
  ["#upcoming", "Upcoming"],
  ["#insights", "Insights"],
  ["#hosts", "Hosts"]
];

/** `base` is "/" on pages other than the home page, so the section links lead back to it */
export default function Header({ base = "" }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const { user } = useUser();
  const { canInstall, install } = useInstallPrompt();
  const host = Boolean(user?.isHost);
  const guest = user && !host;
  // hosts get a shortcut to their dashboard; /admin itself still checks the role on the server
  const account = host ? ["/admin", "Admin"] : guest ? ["/account", "👤 My profile"] : ["/account", "Log in"];

  return (
    <header className="site-header">
      <div className="container nav-wrap">
        <Logo href={base || "#top"} />
        <button
          className="nav-toggle"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <span />
          <span />
          <span />
        </button>
        <nav className={`nav ${open ? "open" : ""}`}>
          {LINKS.map(([href, label]) => (
            <a key={href} href={base + href} onClick={close}>
              {label}
            </a>
          ))}
          {canInstall && (
            <button type="button" className="nav-install" onClick={() => { close(); install(); }}>
              📲 Install app
            </button>
          )}
          <a href={account[0]} onClick={close} className="nav-account">
            {account[1]}
          </a>
          <a href={base + "#guest"} className="btn btn-small" onClick={close}>
            Be a Guest
          </a>
        </nav>
      </div>
    </header>
  );
}
