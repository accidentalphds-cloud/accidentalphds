import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { HOSTS } from "../data/siteData.js";
import {
  listMessages, markRead, proposeDate, respondToProposal, sendMessage, subscribe, withdrawProposal
} from "../admin/backend.js";
import { fmtWhen, myTimeZone } from "./time.js";

/*
  Messenger-style conversation used by guests (role="guest") and hosts (role="host").
  `room` swaps in another conversation (the hosts' private chat): { isMine, me, list, send, seen, subscribe }.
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
const PROPOSAL_STATE = { pending: "Waiting for a reply", accepted: "Accepted", declined: "Declined", withdrawn: "Withdrawn" };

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

/* ================================================================ */
export default function ChatThread({
  appId, role, title, subtitle, avatar, actions, banner, otherLastReadAt, myLastReadAt, onChanged, emptyHint, room
}) {
  const roomRef = useRef(room);
  roomRef.current = room;
  const isMine = (m) => (room ? room.isMine(m) : m.sender === role);
  const [messages, setMessages] = useState(null);
  const [pending, setPending] = useState([]); // optimistic messages while sending
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [panel, setPanel] = useState(null); // "emoji" | "propose" | null
  const [newWhileUp, setNewWhileUp] = useState(0);
  const [atBottom, setAtBottom] = useState(true);

  const bodyRef = useRef(null);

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
    setPending([]);
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), POLL_MS); // backup
    // live updates: new messages / proposals right away; read receipts and accepted dates refresh the page around the chat
    const stop = roomRef.current ? roomRef.current.subscribe(load) : subscribe({ app: appId }, (ev) => {
      if (ev.type === "message" || ev.type === "proposal" || ev.type === "resync") load();
      if (ev.type === "read" || ev.type === "scheduled" || ev.type === "status" || ev.type === "resync") onChangedRef.current?.("changed");
    });
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(t); stop(); document.removeEventListener("visibilitychange", onVisible); };
  }, [load]);

  /* ----- build the list: day separators, unread divider, grouping ----- */
  const all = useMemo(() => [...(messages || []), ...pending], [messages, pending]);

  if (messages && unreadMarker.current === undefined) {
    const since = unreadFrom.current;
    const unread = messages.filter((m) => !isMine(m) && (!since || m.created_at > since));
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
    if (!el || messages === null) return;
    if (firstLoad.current) {
      firstLoad.current = false;
      const divider = el.querySelector(".cx-unread");
      if (divider) el.scrollTop = divider.offsetTop - 60;
      else el.scrollTop = el.scrollHeight;
      return;
    }
    const last = all[all.length - 1];
    if (atBottom || (last && isMine(last))) scrollToBottom(true);
    else setNewWhileUp((n) => n + 1);
  }, [items.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const onScroll = () => {
    const el = bodyRef.current;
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
      await (room ? room.send(tmp.body) : sendMessage(appId, tmp.body, role));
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
    if (!body) return;
    const tmp = { id: `tmp-${Date.now()}`, body, created_at: new Date().toISOString(), sender: role, author_name: room?.me, kind: "text", pending: true };
    setPending((p) => [...p, tmp]);
    setText("");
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
    <div className="cx">
      <header className="cx-head">
        {avatar}
        <div className="cx-head-text">
          <strong>{title}</strong>
          {subtitle && <span>{subtitle}</span>}
        </div>
        {actions && <div className="cx-head-actions">{actions}</div>}
      </header>

      {banner && <div className="cx-pinned">{banner}</div>}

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
          return (
            <div key={it.key} className={`cx-row ${mine ? "out" : "in"} ${it.groupStart ? "first" : ""}`}>
              {!mine && (
                <div className="cx-row-avatar">
                  {it.groupStart && <Avatar name={m.author_name || "Guest"} photo={host?.photo} size={30} />}
                </div>
              )}
              <div className={`cx-bubble ${m.failed ? "failed" : ""}`}>
                {showAuthor && (
                  <span className="cx-author">
                    {mine && role === "host" && !room ? `${m.author_name || "Host"} (host)` : m.author_name || (m.sender === "host" ? "Host" : "Guest")}
                    {!mine && !room && m.sender === "host" && <em className="cx-host-tag">Host</em>}
                  </span>
                )}
                <span className="cx-text"><Linkified text={m.body || ""} /></span>
                <span className="cx-meta">
                  {timeOnly(m.created_at)}
                  {mine && <Ticks state={tickState(m)} />}
                </span>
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

        <form className="cx-compose" onSubmit={send}>
          <button type="button" className={`cx-icon-btn ${panel === "emoji" ? "active" : ""}`} onClick={() => setPanel(panel === "emoji" ? null : "emoji")} aria-label="Emoji">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" /><circle cx="9" cy="10" r="1.2" fill="currentColor" /><circle cx="15" cy="10" r="1.2" fill="currentColor" /><path d="M8.5 14.5c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          </button>
          {role === "host" && !room && (
            <button type="button" className={`cx-icon-btn ${panel === "propose" ? "active" : ""}`} onClick={() => setPanel(panel === "propose" ? null : "propose")} aria-label="Propose a recording time" title="Propose a recording time">
              <svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /><path d="M12 13v4M10 15h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
            </button>
          )}
          <textarea
            ref={inputRef}
            rows={1}
            value={text}
            maxLength={4000}
            placeholder={room ? "Message the hosts" : "Type a message"}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            aria-label="Message"
          />
          <button className="cx-send" disabled={!text.trim()} aria-label="Send">
            <svg viewBox="0 0 24 24"><path d="M4 12l16-8-6.5 16-2.5-6.5L4 12z" fill="currentColor" /></svg>
          </button>
        </form>
      </div>
    </div>
  );
}
