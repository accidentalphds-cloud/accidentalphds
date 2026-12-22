import { useEffect, useRef, useState } from "react";
import { calendarLinks, downloadIcs } from "./time.js";

/*
  "Add to calendar" button with a small menu:
  Google Calendar / Outlook.com / Office 365 open the event already filled in (no download);
  "Apple / Outlook app" downloads the standard .ics file.
  Times are stored in UTC, so every calendar shows the right local time.
*/
export default function CalendarMenu({ start, title, description, durationMin = 60 }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null); // fixed position, so the menu is never cut off by the chat box
  const ref = useRef(null);
  const btnRef = useRef(null);

  const MENU_W = 290;
  const MENU_H = 290; // a bit taller on narrow screens, where the text wraps
  const toggle = () => {
    if (open) return setOpen(false);
    const r = btnRef.current.getBoundingClientRect();
    const left = Math.min(Math.max(8, r.right - MENU_W), window.innerWidth - MENU_W - 8);
    const below = window.innerHeight - r.bottom > MENU_H + 12;
    setPos({ left, top: below ? r.bottom + 6 : Math.max(8, r.top - MENU_H - 6) });
    setOpen(true);
  };
  const event = { start, title, description, durationMin };
  const links = calendarLinks(event);

  // close when clicking elsewhere or pressing Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    const onMove = () => setOpen(false); // the button moved (scroll/resize): just close
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open]);

  const go = (url) => {
    window.open(url, "_blank", "noopener");
    setOpen(false);
  };

  return (
    <span className="cal-menu" ref={ref}>
      <button ref={btnRef} type="button" className="cx-btn" aria-label="Add to calendar" title="Add to calendar" aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
        📅<span className="cal-label"> Add ▾</span>
      </button>
      {open && (
        <span className="cal-menu-list" role="menu" style={pos ? { position: "fixed", left: pos.left, top: pos.top, right: "auto" } : undefined}>
          <button type="button" role="menuitem" onClick={() => go(links.google)}>
            <span className="cal-ico g" aria-hidden="true">G</span>
            <span><strong>Google Calendar</strong><em>Opens with the event filled in</em></span>
          </button>
          <button type="button" role="menuitem" onClick={() => go(links.outlookCom)}>
            <span className="cal-ico o" aria-hidden="true">O</span>
            <span><strong>Outlook.com</strong><em>Personal Outlook / Hotmail</em></span>
          </button>
          <button type="button" role="menuitem" onClick={() => go(links.office365)}>
            <span className="cal-ico m" aria-hidden="true">M</span>
            <span><strong>Office 365</strong><em>Work or university account</em></span>
          </button>
          <button type="button" role="menuitem" onClick={() => { downloadIcs(event); setOpen(false); }}>
            <span className="cal-ico a" aria-hidden="true">⬇</span>
            <span><strong>Apple Calendar / Outlook app</strong><em>Downloads a calendar file (.ics) to open</em></span>
          </button>
        </span>
      )}
    </span>
  );
}
