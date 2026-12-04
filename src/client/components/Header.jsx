import { useState } from "react";
import Logo from "./Logo.jsx";
import useUser from "../chat/useUser.js";

const LINKS = [
  ["#latest", "Episodes"],
  ["#upcoming", "Upcoming"],
  ["#insights", "Insights"],
  ["#hosts", "Hosts"]
];

export default function Header() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const { user } = useUser();
  const host = Boolean(user?.isHost);
  const guest = user && !host;
  // hosts get a shortcut to their dashboard; /admin itself still checks the role on the server
  const account = host ? ["/admin", "Host dashboard"] : guest ? ["/account", "👤 My profile"] : ["/account", "Log in"];

  return (
    <header className="site-header">
      <div className="container nav-wrap">
        <Logo />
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
            <a key={href} href={href} onClick={close}>
              {label}
            </a>
          ))}
          <a href={account[0]} onClick={close} className="nav-account">
            {account[1]}
          </a>
          <a href="#guest" className="btn btn-small" onClick={close}>
            Be a Guest
          </a>
        </nav>
      </div>
    </header>
  );
}
