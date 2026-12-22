/*
  How the people in a call are arranged. Hosts share one arrangement (everyone sees it, and the
  recording uses it); a guest can change only their own screen until a host changes it again.
    view = { layout, pin, order, rev, by }
      layout  "grid" everyone the same size | "side" one big, the others beside it | "spot" one person only
      pin     the person shown big (otherwise: whoever is talking)
      order   ids in the order the hosts dragged them into
      rev/by  newest change wins, on every screen the same way
*/
export const LAYOUTS = [
  { id: "grid", label: "Everyone equal" },
  { id: "side", label: "One big, others beside" },
  { id: "spot", label: "Only one person" }
];
export const NO_VIEW = { layout: "grid", pin: null, order: [], rev: 0, by: "" };

/** Is this incoming arrangement newer than the one on screen? */
export const isNewer = (next, cur) => next.rev > cur.rev || (next.rev === cur.rev && next.by > cur.by);

/** Make sure an arrangement received from someone else has the expected shape */
export function cleanView(v) {
  return {
    layout: LAYOUTS.some((l) => l.id === v?.layout) ? v.layout : "grid",
    pin: typeof v?.pin === "string" ? v.pin : null,
    order: Array.isArray(v?.order) ? v.order.filter((x) => typeof x === "string").slice(0, 20) : [],
    rev: Number(v?.rev) || 0,
    by: String(v?.by || "")
  };
}

/** people: [{ id, isMe }], me first → { mode, list, mainId, pinned }; the big person comes first in list */
export function arrange(people, view, talkingId) {
  const place = (p) => { const i = view.order.indexOf(p.id); return i < 0 ? Infinity : i; };
  const list = people.map((p, i) => [p, place(p), i]).sort((a, b) => (a[1] === b[1] ? a[2] - b[2] : a[1] - b[1])).map((x) => x[0]);
  const has = (id) => list.some((p) => p.id === id);
  const pinned = list.length > 1 && has(view.pin) ? view.pin : null;
  const mode = list.length < 2 ? "grid" : pinned && view.layout === "grid" ? "side" : view.layout;
  if (mode === "grid") return { mode, list, mainId: null, pinned };
  const mainId = pinned || (has(talkingId) ? talkingId : (list.find((p) => !p.isMe) || list[0]).id);
  return { mode, mainId, pinned, list: [...list.filter((p) => p.id === mainId), ...list.filter((p) => p.id !== mainId)] };
}

/** One person's video was dropped on another's: what changes */
export function dropOn({ mode, mainId, list }, fromId, toId) {
  if (mode !== "grid") {
    if (toId === mainId) return { pin: fromId };
    if (fromId === mainId) return { pin: toId };
  }
  const order = list.map((p) => p.id);
  const a = order.indexOf(fromId);
  const b = order.indexOf(toId);
  [order[a], order[b]] = [order[b], order[a]];
  return { order };
}
