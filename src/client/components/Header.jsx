import { useEffect, useRef, useState } from "react";
import Logo from "./Logo.jsx";
import useUser from "../chat/useUser.js";
import { useInstallPrompt } from "./AppInstall.jsx";

const LINKS = [
  ["#latest", "Episodes"],
  ["#upcoming", "Upcoming"],
  ["/insights", "Insights"],
  ["#hosts", "Hosts"],
  ["#ask", "Ask us"]
];

/** `base` is "/" on pages other than the home page, so the section links lead back to it */
export default function Header({ base = "" }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const navRef = useRef(null);
  const toggleRef = useRef(null);

  // an open menu closes on a tap anywhere outside it, or on Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (navRef.current?.contains(e.target) || toggleRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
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
          ref={toggleRef}
          className="nav-toggle"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <span />
          <span />
          <span />
        </button>
        <nav ref={navRef} className={`nav ${open ? "open" : ""}`}>
          {LINKS.map(([href, label]) => (
            <a key={href} href={href.startsWith("/") ? href : base + href} onClick={close}>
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
