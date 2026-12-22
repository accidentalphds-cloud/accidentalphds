import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { HOSTS } from "../data/siteData.js";
import { DeleteDialog, MessageMenu } from "./MessageMenu.jsx";
import {
  deleteMessage, listMessages, markRead, proposeDate, reactToMessage, respondToProposal, sendMessage, subscribe, withdrawProposal
} from "../admin/backend.js";
import { fmtWhen, myTimeZone } from "./time.js";

/*
  Messenger-style conversation used by guests (role="guest") and hosts (role="host").
  `room` swaps in another conversation (the hosts' private chat): { isMine, me, list, send, remove, react, isMyReaction, seen, subscribe }.
  Messages are checked every few seconds; your own messages appear instantly while sending.
*/

const POLL_MS = 30000;
const GROUP_GAP_MS = 5 * 60 * 1000;
const EMOJIS = "😀 😂 😊 🥰 😍 🤩 😎 🤔 😅 😮 🙏 👍 👏 🙌 🤝 👋 🎉 🔥 ✨ 💡 🚀 🎙️ 🎧 📅 ⏰ ✅ ❤️ 💯 🌍 🔬 🧪 🧬 🔭 🪐 🌋 📚 ☕ 🎓".split(" ");

/* ---------------- small helpers ---------------- */
const timeOnly = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
function dayLabel(iso) {
  const d = new Date(iso);
  const today = new Date();
  const days = Math.round((new Date(today.toDateString()) - new Date(d.toDateString())) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString([], { weekday: "long" });
  return d.toLocaleDateString([], { day: "numeric", month: "long", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

const hostByName = (name) => {
  const first = (name || "").split(" ")[0].toLowerCase();
  return HOSTS.find((h) => h.name.split(" ")[0].toLowerCase() === first);
};
const GRADIENTS = [
  "linear-gradient(135deg,#ff5a3c,#ff3d7f)", "linear-gradient(135deg,#8b5cf6,#3b82f6)",
  "linear-gradient(135deg,#2dd4bf,#0f766e)", "linear-gradient(135deg,#ffc65c,#f97316)"
];
const initials = (n) => (n || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

export function Avatar({ name, photo, size = 34 }) {
  const g = GRADIENTS[[...(name || "")].reduce((a, c) => a + c.charCodeAt(0), 0) % GRADIENTS.length];
  return (
    <span className="cx-avatar" style={{ width: size, height: size, background: photo ? undefined : g, fontSize: size * 0.38 }}>
      {photo ? <img src={photo} alt="" /> : initials(name)}
    </span>
  );
}

/** Overlapping host photos, for the guest's chat header */
export function HostsAvatar() {
  return (
    <span className="cx-avatar-stack">
      {HOSTS.slice(0, 3).map((h) => <Avatar key={h.name} name={h.name} photo={h.photo} size={30} />)}
    </span>
  );
}

const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g;
function Linkified({ text }) {
  return text.split(URL_RE).map((part, i) =>
    i % 2 ? <a key={i} href={part} target="_blank" rel="noopener noreferrer nofollow">{part}</a> : part
  );
}

function Ticks({ state }) {
  if (state === "pending")
    return (
      <svg className="cx-tick pending" viewBox="0 0 16 16" aria-label="Sending">
        <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8 4.5V8l2.2 1.6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  if (state === "failed") return <span className="cx-tick failed" aria-label="Not sent">!</span>;
  const seen = state === "seen";
  return (
    <svg className={`cx-tick ${seen ? "seen" : ""}`} viewBox="0 0 20 14" aria-label={seen ? "Seen" : "Sent"}>
      <path d="M1.5 7.5l3.5 3.5L12 4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      {seen && <path d="M7.5 11l1 1L16.5 4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

/* ---------------- recording-time proposal card ---------------- */
const PROPOSAL_STATE = { pending: "Waiting for a reply", accepted: "Accepted", declined: "Declined" };

function ProposalCard({ m, role, onAct }) {
  const d = new Date(m.proposed_at);
  return (
    <div className={`cx-proposal p-${m.proposal_status}`}>
      <div className="cx-proposal-date" aria-hidden="true">
        <span>{d.toLocaleDateString([], { month: "short" })}</span>
        <strong>{d.getDate()}</strong>
      </div>
      <div className="cx-proposal-body">
        <span className="cx-proposal-label">📅 {m.author_name || "Host"} proposed a recording time</span>
        <strong className="cx-proposal-when">{fmtWhen(m.proposed_at)}</strong>
        {m.body && <span className="cx-proposal-note">{m.body}</span>}
        <div className="cx-proposal-foot">
          <span className={`cx-proposal-state s-${m.proposal_status}`}>
            {m.proposal_status === "accepted" ? "✓ " : ""}{PROPOSAL_STATE[m.proposal_status]}
          </span>
          {m.proposal_status === "pending" && role === "guest" && (
            <span className="cx-proposal-actions">
              <button className="cx-btn primary" onClick={() => onAct(() => respondToProposal(m.id, true))}>Accept</button>
              <button className="cx-btn" onClick={() => onAct(() => respondToProposal(m.id, false))}>Can't make it</button>
            </span>
          )}
          {m.proposal_status === "pending" && role === "host" && (
            <button className="cx-btn" onClick={() => onAct(() => withdrawProposal(m.id))}>Withdraw</button>
          )}
        </div>
        <span className="cx-proposal-time">{timeOnly(m.created_at)}</span>
      </div>
    </div>
  );
}

/* ---------------- host: propose a time (popover above the composer) ---------------- */
function ProposePopover({ onPropose, onClose }) {
  const [when, setWhen] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    const d = new Date(when);
    if (!when || isNaN(d)) return setErr("Pick a date and time.");
    if (d < new Date()) return setErr("That time is in the past.");
    setBusy(true);
    setErr("");
    try {
      await onPropose(d.toISOString(), note);
      onClose();
    } catch (ex) {
      setErr(ex.message);
      setBusy(false);
    }
  };
  return (
    <form className="cx-popover cx-propose" onSubmit={submit}>
      <div className="cx-popover-head">
        <strong>📅 Propose a recording time</strong>
        <button type="button" className="cx-icon-btn" onClick={onClose} aria-label="Close">✕</button>
      </div>
      <label>
        <span>Date and time <em>(your time zone: {myTimeZone()})</em></span>
        <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required autoFocus />
      </label>
      <label>
        <span>Note <em>(optional)</em></span>
        <input type="text" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="e.g. 45 minutes on Zoom" />
      </label>
      {err && <p className="cx-error">{err}</p>}
      <button className="cx-btn primary block" disabled={busy}>{busy ? "Sending…" : "Send proposal"}</button>
      <p className="cx-hint">The guest sees it in their own time zone and can accept with one tap.</p>
    </form>
  );
}

/* messages "deleted for me": remembered in this browser only */
const hiddenKey = (appId) => `aphds-hidden-${appId}`;
const readHidden = (appId) => {
  try { return JSON.parse(localStorage.getItem(hiddenKey(appId))) || []; } catch { return []; }
};

const LONG_PRESS_MS = 450;
const SWIPE_PX = 55;

/* ================================================================ */
export default function ChatThread({
  appId, role, title, subtitle, avatar, switcher, actions, banner, otherLastReadAt, myLastReadAt, onChanged, emptyHint, room, onForward, forward, onForwardEnd
}) {
  const roomRef = useRef(room);
  roomRef.current = room;
  const isMine = (m) => (room ? room.isMine(m) : m.sender === role);
  const [messages, setMessages] = useState(null);
  const [pending, setPending] = useState([]); // optimistic messages while sending
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [panel, setPanel] = useState(null); // "emoji" | "propose" | null
  const [replyTo, setReplyTo] = useState(null); // the message being answered
  const [menu, setMenu] = useState(null); // { m, anchor } while a message's menu is open
  const [deleting, setDeleting] = useState(null); // the message in the "Delete message?" box
  const [hidden, setHidden] = useState(() => readHidden(appId));
  const touch = useRef(null); // finger on a message: hold = menu, swipe right = reply
  const [newWhileUp, setNewWhileUp] = useState(0);
  const [atBottom, setAtBottom] = useState(true);

  const bodyRef = useRef(null);

  // emoji / date panels close when tapping anywhere else, or with Escape
  useEffect(() => {
    if (!panel) return;
    const onDown = (e) => {
      if (!e.target.closest?.(".cx-popover, [data-panel-toggle]")) setPanel(null);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setPanel(null);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [panel]);

  // page and messages scroll as one: once the messages reach the top or bottom, the wheel moves the page
  useEffect(() => {
    const el = bodyRef.current;
    if (!el || el.closest(".cr-panel-body")) return; // the call room's side panel keeps its own scroll
    const onWheel = (e) => {
      if (e.ctrlKey || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
      const atTop = el.scrollTop <= 0;
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
      if ((e.deltaY < 0 && atTop) || (e.deltaY > 0 && atBottom)) {
        e.preventDefault();
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
        window.scrollBy({ top: e.deltaY * unit });
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);
  const onChangedRef = useRef(onChanged);
  onChangedRef.current = onChanged;
  const inputRef = useRef(null);
  const lastCount = useRef(0);
  const itemCount = useRef(0);
  const firstLoad = useRef(true);
  const unreadFrom = useRef(myLastReadAt ?? null); // where the "unread" divider goes (fixed on open)
  const unreadMarker = useRef(undefined);

  /* ----- loading & polling ----- */
  const load = useCallback(async () => {
    try {
      const r = roomRef.current;
      const msgs = await (r ? r.list() : listMessages(appId));
      setMessages(msgs);
      setError("");
      if (msgs.length !== lastCount.current) {
        lastCount.current = msgs.length;
        if (r) r.seen(msgs);
        else markRead(appId, role).then(() => onChanged?.("read")).catch(() => {});
      }
    } catch (e) {
      setError(`Couldn't load messages: ${e.message}`);
      setMessages((m) => m || []);
    }
  }, [appId, role]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    lastCount.current = 0;
    firstLoad.current = true;
    unreadMarker.current = undefined;
    setMessages(null);
    setHidden(readHidden(appId));
    setPending([]);
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), POLL_MS); // backup
    // live updates: new messages / proposals right away; read receipts and accepted dates refresh the page around the chat
    const stop = roomRef.current ? roomRef.current.subscribe(load) : subscribe({ app: appId }, (ev) => {
      if (ev.type === "message" || ev.type === "message-updated" || ev.type === "proposal" || ev.type === "resync") load();
      if (ev.type === "read" || ev.type === "scheduled" || ev.type === "status" || ev.type === "resync") onChangedRef.current?.("changed");
    });
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(t); stop(); document.removeEventListener("visibilitychange", onVisible); };
  }, [load]);

  /* ----- build the list: day separators, unread divider, grouping ----- */
  const all = useMemo(() => [...(messages || []).filter((m) => !hidden.includes(m.id)), ...pending], [messages, pending, hidden]);

  if (messages && unreadMarker.current === undefined) {
    const since = unreadFrom.current;
    const unread = messages.filter((m) => !m.deleted_at && !isMine(m) && (!since || m.created_at > since));
    unreadMarker.current = unread.length ? { id: unread[0].id, count: unread.length } : null;
  }

  const items = useMemo(() => {
    const out = [];
    let lastDay = null;
    let prev = null;
    for (const m of all) {
      const day = new Date(m.created_at).toDateString();
      let broke = false;
      if (day !== lastDay) {
        out.push({ type: "day", key: `d-${day}`, label: dayLabel(m.created_at) });
        lastDay = day;
        broke = true;
      }
      if (unreadMarker.current && unreadMarker.current.id === m.id) {
        out.push({ type: "unread", key: "unread", count: unreadMarker.current.count });
        broke = true;
      }
      if (m.kind === "proposal") {
        out.push({ type: "proposal", key: m.id, m });
        prev = null;
        continue;
      }
      const groupStart =
        broke || !prev || prev.sender !== m.sender || prev.author_name !== m.author_name ||
        new Date(m.created_at) - new Date(prev.created_at) > GROUP_GAP_MS;
      out.push({ type: "msg", key: m.id, m, groupStart });
      prev = m;
    }
    return out;
  }, [all]);

  /* ----- scrolling ----- */
  const scrollToBottom = (smooth) => {
    const el = bodyRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  };

  useLayoutEffect(() => {
    const el = bodyRef.current;
    const grew = items.length > itemCount.current;
    itemCount.current = items.length;
    if (!el || messages === null) return;
    if (firstLoad.current) {
      firstLoad.current = false;
      const divider = el.querySelector(".cx-unread");
      if (divider) el.scrollTop = divider.offsetTop - 60;
      else el.scrollTop = el.scrollHeight;
      return;
    }
    if (!grew) return; // something was removed: stay where they were reading
    const last = all[all.length - 1];
    if (atBottom || (last && isMine(last))) scrollToBottom(true);
    else setNewWhileUp((n) => n + 1);
  }, [items.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // the date label stays at the top while scrolling: hide it once the next day's label gets there
  const tidyDays = () => {
    const el = bodyRef.current;
    if (!el) return;
    const line = el.getBoundingClientRect().top + 64;
    const days = [...el.querySelectorAll(".cx-day")];
    const passed = days.map((d) => d.getBoundingClientRect().top < line);
    days.forEach((d, i) => d.classList.toggle("passed", Boolean(passed[i + 1])));
  };
  useLayoutEffect(tidyDays, [items]);

  const onScroll = () => {
    const el = bodyRef.current;
    tidyDays();
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    setAtBottom(bottom);
    if (bottom) setNewWhileUp(0);
  };

  /* ----- sending ----- */
  const autosize = () => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight + 2, 140) + "px";
    el.style.overflowY = el.scrollHeight > 140 ? "auto" : "hidden"; // no scroll arrows for short messages
  };
  useEffect(autosize, [text]);

  const deliver = async (tmp) => {
    try {
      await (room ? room.send(tmp.body, tmp.reply_to?.id, tmp.forwarded?.id) : sendMessage(appId, tmp.body, tmp.reply_to?.id));
      await load();
      setPending((p) => p.filter((x) => x.id !== tmp.id));
    } catch (ex) {
      setPending((p) => p.map((x) => (x.id === tmp.id ? { ...x, failed: true } : x)));
      setError(ex.message);
    }
  };

  const send = (e) => {
    e?.preventDefault();
    const body = text.trim();
    if (!body && !forward) return;
    const tmp = { id: `tmp-${Date.now()}`, body, created_at: new Date().toISOString(), sender: role, author_name: room?.me, kind: "text", reply_to: replyTo, forwarded: forward, pending: true };
    setPending((p) => [...p, tmp]);
    setText("");
    setReplyTo(null);
    onForwardEnd?.();
    setPanel(null);
    inputRef.current?.focus();
    deliver(tmp);
  };

  const retry = (tmp) => {
    setPending((p) => p.map((x) => (x.id === tmp.id ? { ...x, failed: false } : x)));
    deliver(tmp);
  };

  const act = async (fn) => {
    try {
      await fn();
      await load();
      onChanged?.("changed");
    } catch (ex) {
      setError(ex.message);
    }
  };

  /* ----- reply & delete ----- */
  const authorOf = (m) => m.author_name || (m.sender === "host" ? "Host" : "Guest");
  const startReply = (m) => {
    onForwardEnd?.();
    setReplyTo({ id: m.id, author_name: authorOf(m), body: m.body || (m.forwarded ? "↪ Forwarded message" : "") });
    inputRef.current?.focus();
  };
  const remove = (m) => {
    setReplyTo((r) => (r?.id === m.id ? null : r));
    act(() => (room ? room.remove(m.id) : deleteMessage(m.id)));
  };
  const removeForMe = (m) => {
    const ids = [...hidden, m.id].slice(-500);
    setHidden(ids);
    setReplyTo((r) => (r?.id === m.id ? null : r));
    try { localStorage.setItem(hiddenKey(appId), JSON.stringify(ids)); } catch { /* private mode */ }
  };
  const isMyReaction = (r) => (room ? room.isMyReaction(r) : r.by === role);
  const react = (m, emoji) => act(() => (room ? room.react(m.id, emoji) : reactToMessage(m.id, emoji)));
  const copy = (m) => navigator.clipboard.writeText(m.body || m.forwarded?.body || "").catch(() => setError("Couldn't copy the message."));

  /* ----- message menu: hold or swipe on phones, arrow / right-click / double-click on computers ----- */
  const openMenu = (m, bubble) => {
    const { left, right, top, bottom } = bubble.getBoundingClientRect();
    setPanel(null);
    setMenu({ m, anchor: { left, right, top, bottom } });
  };
  const endTouch = (row) => {
    clearTimeout(touch.current?.timer);
    row.style.transform = "";
    row.classList.remove("swiping", "swiped");
  };
  const gestures = (m) => ({
    onTouchStart: (e) => {
      if (e.touches.length !== 1) { if (touch.current) endTouch(e.currentTarget); touch.current = null; return; }
      const bubble = e.currentTarget.querySelector(".cx-bubble");
      const t = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, swipe: false, held: false };
      if (bubble.contains(e.target)) {
        t.timer = setTimeout(() => {
          t.held = true;
          navigator.vibrate?.(12);
          openMenu(m, bubble);
        }, LONG_PRESS_MS);
      }
      touch.current = t;
    },
    onTouchMove: (e) => {
      const t = touch.current;
      if (!t || t.held) return;
      const dx = e.touches[0].clientX - t.x;
      const dy = e.touches[0].clientY - t.y;
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) clearTimeout(t.timer);
      if (!t.swipe) {
        if (Math.abs(dy) > 12) { touch.current = null; return; } // scrolling
        if (dx < 12 || dx < Math.abs(dy) * 1.5) return;
        t.swipe = true;
      }
      t.dx = Math.max(0, Math.min(dx, 80));
      e.currentTarget.style.transform = `translateX(${t.dx}px)`;
      e.currentTarget.classList.add("swiping");
      e.currentTarget.classList.toggle("swiped", t.dx >= SWIPE_PX);
    },
    onTouchEnd: (e) => {
      const t = touch.current;
      endTouch(e.currentTarget);
      touch.current = null;
      if (t?.held) e.preventDefault(); // lifting the finger mustn't also tap the menu
      else if (t?.swipe && t.dx >= SWIPE_PX) startReply(m);
    },
    onTouchCancel: (e) => { endTouch(e.currentTarget); touch.current = null; },
    onDoubleClick: (e) => {
      if (e.target.closest("a, button")) return;
      window.getSelection()?.removeAllRanges();
      startReply(m);
    },
    onContextMenu: (e) => {
      const bubble = e.target.closest(".cx-bubble");
      if (!bubble || (!touch.current && (e.target.closest("a") || String(window.getSelection())))) return; // keep the browser's own menu for links and selected text
      e.preventDefault();
      if (!touch.current?.held) openMenu(m, bubble);
      if (touch.current) { clearTimeout(touch.current.timer); touch.current.held = true; }
    }
  });

  const showOriginal = (id) => {
    const el = bodyRef.current?.querySelector(`[data-msg="${id}"]`);
    if (!el) return;
    const box = bodyRef.current;
    box.scrollTo({ top: box.scrollTop + el.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 3, behavior: "smooth" });
    el.classList.remove("flash");
    void el.offsetWidth; // restart the highlight
    el.classList.add("flash");
  };

  useEffect(() => { if (forward) inputRef.current?.focus(); }, [forward]);

  const insertEmoji = (emo) => {
    const el = inputRef.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    setText(text.slice(0, start) + emo + text.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + emo.length, start + emo.length);
    });
  };

  const tickState = (m) =>
    m.failed ? "failed" : m.pending ? "pending" : otherLastReadAt && m.created_at <= otherLastReadAt ? "seen" : "sent";

  /* ----- render ----- */
  return (
    <>
    {menu && (
      <MessageMenu
        anchor={menu.anchor}
        mine={isMine(menu.m)}
        reaction={menu.m.reactions?.find(isMyReaction)?.emoji}
        onReact={(e) => react(menu.m, e)}
        onReply={() => startReply(menu.m)}
        onCopy={() => copy(menu.m)}
        onForward={onForward && (() => onForward({ id: menu.m.id, author_name: authorOf(menu.m), body: menu.m.body || "" }))}
        onDelete={() => setDeleting(menu.m)}
        onClose={() => setMenu(null)}
      />
    )}
    {deleting && (
      <DeleteDialog
        mine={isMine(deleting)}
        onEveryone={() => remove(deleting)}
        onMe={() => removeForMe(deleting)}
        onClose={() => setDeleting(null)}
      />
    )}
    <div className="cx">
      <header className={`cx-head ${switcher ? "has-switch" : ""}`}>
        {avatar}
        <div className="cx-head-text">
          <strong>{title}</strong>
          {subtitle && <span>{subtitle}</span>}
        </div>
        {switcher}
        {banner && <div className="cx-rec">{banner}</div>}
        {actions && <div className="cx-head-actions">{actions}</div>}
      </header>

      <div className="cx-body" ref={bodyRef} onScroll={onScroll} aria-live="polite">
        {messages === null && <div className="cx-loading"><span /><span /><span /></div>}

        {messages && all.length === 0 && (
          <div className="cx-empty">
            <div className="cx-empty-icon">💬</div>
            <p>{emptyHint || "No messages yet. Say hello!"}</p>
          </div>
        )}

        {items.map((it) => {
          if (it.type === "day") return <div key={it.key} className="cx-day"><span>{it.label}</span></div>;
          if (it.type === "unread")
            return <div key={it.key} className="cx-unread"><span>{it.count} unread message{it.count > 1 ? "s" : ""}</span></div>;
          if (it.type === "proposal") return <ProposalCard key={it.key} m={it.m} role={role} onAct={act} />;

          const m = it.m;
          const mine = isMine(m);
          const host = m.sender === "host" ? hostByName(m.author_name) : null;
          const showAuthor = it.groupStart && (!mine || role === "host");
          const usable = !m.pending && !m.failed && !m.deleted_at;
          return (
            <div key={it.key} data-msg={m.id} className={`cx-row ${mine ? "out" : "in"} ${it.groupStart ? "first" : ""} ${m.reactions?.length ? "reacted" : ""} ${menu?.m.id === m.id ? "menu-open" : ""}`} {...(usable ? gestures(m) : {})}>
              {!mine && (
                <div className="cx-row-avatar">
                  {it.groupStart && <Avatar name={m.author_name || "Guest"} photo={host?.photo} size={30} />}
                </div>
              )}
              <div
                className={`cx-bubble ${m.failed ? "failed" : ""} ${m.deleted_at ? "deleted" : ""}`}
              >
                {showAuthor && (
                  <span className="cx-author">
                    {mine && role === "host" && !room ? `${m.author_name || "Host"} (host)` : m.author_name || (m.sender === "host" ? "Host" : "Guest")}
                    {!mine && !room && m.sender === "host" && <em className="cx-host-tag">Host</em>}
                  </span>
                )}
                {m.reply_to && (
                  <button type="button" className="cx-quote" onClick={() => showOriginal(m.reply_to.id)}>
                    <strong>{m.reply_to.author_name}</strong>
                    <span>{m.reply_to.body ?? "Deleted message"}</span>
                  </button>
                )}
                {m.forwarded && (
                  <span className="cx-quote cx-forwarded">
                    <em>↪ Forwarded from {m.forwarded.guest_name}'s chat</em>
                    <strong>{m.forwarded.author_name}</strong>
                    <span className="full">{m.forwarded.body ?? "Deleted message"}</span>
                  </span>
                )}
                {m.deleted_at
                  ? <span className="cx-text cx-deleted">🚫 {mine ? "You deleted this message" : "This message was deleted"}</span>
                  : <span className="cx-text"><Linkified text={m.body || ""} /></span>}
                <span className="cx-meta">
                  {timeOnly(m.created_at)}
                  {mine && !m.deleted_at && <Ticks state={tickState(m)} />}
                </span>
                {usable && (
                  <button type="button" className="cx-arrow" aria-label="Message options" aria-haspopup="menu" onClick={(e) => openMenu(m, e.currentTarget.parentElement)}>
                    <svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" /></svg>
                  </button>
                )}
                {m.reactions?.length > 0 && (
                  <button type="button" className="cx-reactions" aria-label="Reactions" onClick={(e) => openMenu(m, e.currentTarget.parentElement)}>
                    {[...new Set(m.reactions.map((r) => r.emoji))].join("")}
                    {m.reactions.length > 1 && <span>{m.reactions.length}</span>}
                  </button>
                )}
                {m.failed && (
                  <button className="cx-retry" onClick={() => retry(m)}>Not sent. Tap to retry</button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!atBottom && (
        <button className="cx-jump" onClick={() => scrollToBottom(true)} aria-label="Jump to latest message">
          {newWhileUp > 0 && <span className="cx-jump-count">{newWhileUp}</span>}
          <svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      )}

      {error && <p className="cx-error cx-error-bar">{error}</p>}

      <div className="cx-compose-wrap">
        {panel === "emoji" && (
          <div className="cx-popover cx-emoji" role="dialog" aria-label="Emoji">
            {EMOJIS.map((e) => (
              <button key={e} type="button" onClick={() => insertEmoji(e)}>{e}</button>
            ))}
          </div>
        )}
        {panel === "propose" && role === "host" && !room && (
          <ProposePopover onClose={() => setPanel(null)} onPropose={(iso, note) => act(() => proposeDate(appId, iso, note))} />
        )}

        {forward && (
          <div className="cx-replying">
            <span className="cx-quote">
              <strong>↪ Forwarding {forward.author_name}'s message</strong>
              <span>{forward.body}</span>
            </span>
            <button type="button" className="cx-icon-btn" onClick={onForwardEnd} aria-label="Cancel forwarding">✕</button>
          </div>
        )}
        {replyTo && (
          <div className="cx-replying">
            <span className="cx-quote">
              <strong>Replying to {replyTo.author_name}</strong>
              <span>{replyTo.body}</span>
            </span>
            <button type="button" className="cx-icon-btn" onClick={() => setReplyTo(null)} aria-label="Cancel reply">✕</button>
          </div>
        )}

        <form className="cx-compose" onSubmit={send}>
          <button type="button" className={`cx-icon-btn ${panel === "emoji" ? "active" : ""}`} data-panel-toggle onClick={() => setPanel(panel === "emoji" ? null : "emoji")} aria-label="Emoji">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="9" cy="10" r="1.2" fill="currentColor" /><circle cx="15" cy="10" r="1.2" fill="currentColor" /><path d="M8.5 14.5c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          </button>
          {role === "host" && !room && (
            <button type="button" className={`cx-icon-btn ${panel === "propose" ? "active" : ""}`} data-panel-toggle onClick={() => setPanel(panel === "propose" ? null : "propose")} aria-label="Propose a recording time" title="Propose a recording time">
              <svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M12 13v4M10 15h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
            </button>
          )}
          <textarea
            ref={inputRef}
            rows={1}
            value={text}
            maxLength={4000}
            placeholder={forward ? "Add a comment (optional)" : room ? "Message the hosts" : "Type a message"}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            aria-label="Message"
          />
          <button className="cx-send" disabled={!text.trim() && !forward} aria-label="Send">
            <svg viewBox="0 0 24 24"><path d="M4 12l16-8-6.5 16-2.5-6.5L4 12z" fill="currentColor" /></svg>
          </button>
        </form>
      </div>
    </div>
    </>
  );
}
