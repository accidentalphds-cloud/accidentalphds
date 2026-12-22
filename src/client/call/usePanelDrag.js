"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/*
  Lets the call's Questions / Chat panel be picked up by its top bar and put anywhere on the screen.
  Only this person's screen changes, and the recording never sees it: that picture is drawn from the videos alone.
*/
const EDGE = 8; // gap kept to the edges of the screen
const START = 8; // px before a press counts as a drag, so the tabs still work as buttons
const HANDLE = ".cr-panel-tabs, .cx-head";

export default function usePanelDrag(open) {
  const ref = useRef(null);
  const press = useRef(null);
  const spot = useRef({ x: 0, y: 0 }); // where they put it; what's shown is kept inside the visible screen
  const [floating, setFloating] = useState(false);

  const place = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const v = window.visualViewport; // smaller than the window while a phone's keyboard is open
    const area = v
      ? { x: v.offsetLeft, y: v.offsetTop, w: v.width, h: v.height }
      : { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };
    const keep = (at, start, size, own) => Math.max(start + EDGE, Math.min(at, start + size - own - EDGE));
    el.style.left = `${keep(spot.current.x, area.x, area.w, el.offsetWidth)}px`;
    el.style.top = `${keep(spot.current.y, area.y, area.h, el.offsetHeight)}px`;
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    if (!floating) {
      el.style.left = el.style.top = "";
      return;
    }
    place();
    const v = window.visualViewport;
    window.addEventListener("resize", place);
    v?.addEventListener("resize", place);
    v?.addEventListener("scroll", place);
    return () => {
      window.removeEventListener("resize", place);
      v?.removeEventListener("resize", place);
      v?.removeEventListener("scroll", place);
    };
  }, [open, floating, place]);

  // followed on the whole window: a quick pull leaves the panel before it has moved
  useEffect(() => {
    if (!open) return;
    const move = (e) => {
      const p = press.current;
      const el = ref.current;
      if (!p || !el || p.id !== e.pointerId) return;
      if (!p.moving) {
        if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < START) return;
        p.moving = true;
        try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
        setFloating(true);
      }
      el.classList.add("moving");
      // "across" is a share of the width: the panel can get narrower when it comes loose
      spot.current = { x: e.clientX - p.across * el.offsetWidth, y: e.clientY - p.down };
      if (el.classList.contains("floating")) place();
    };
    const drop = (e) => {
      const p = press.current;
      const el = ref.current;
      if (!p || p.id !== e.pointerId) return;
      press.current = null;
      if (!p.moving || !el) return;
      el.classList.remove("moving");
      if (!el.classList.contains("floating")) return; // not redrawn yet: it goes to the last spot by itself
      const r = el.getBoundingClientRect();
      spot.current = { x: r.left, y: r.top };
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", drop);
    window.addEventListener("pointercancel", drop);
    return () => {
      press.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", drop);
      window.removeEventListener("pointercancel", drop);
    };
  }, [open, place]);

  const panelProps = {
    ref,
    onPointerDown: (e) => {
      if (e.button || !e.isPrimary || !e.target.closest(HANDLE)) return;
      if (e.target.closest(".cr-panel-close, .cx-head button, .cx-head a, .cx-head input")) return;
      const r = ref.current.getBoundingClientRect();
      press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, across: (e.clientX - r.left) / r.width, down: e.clientY - r.top, moving: false };
    }
  };

  /** Arrow keys on the move button, for people who don't use a mouse */
  const onMoveKey = (e) => {
    const step = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
    if (!step) return;
    e.preventDefault();
    const r = ref.current.getBoundingClientRect();
    spot.current = { x: r.left + step[0], y: r.top + step[1] };
    if (floating) place();
    else setFloating(true);
  };

  return { floating, dock: () => setFloating(false), panelProps, onMoveKey };
}
