import { useEffect, useMemo, useState } from "react";
import { HOSTS } from "../data/siteData.js";
import { deleteHostMessage, listHostMessages, reactToHostMessage, sendHostMessage } from "../admin/backend.js";
import ChatThread, { HostsAvatar } from "./ChatThread.jsx";

/* Private chat between the hosts. Guests can't open it: the server refuses anyone who isn't a host. */

export const HOST_CHAT_EVENT = "aphds-host-chat"; // fired by the dashboard when a host writes
const NAME_KEY = "aphds-host-chat-name";
const SEEN_KEY = "aphds-host-chat-seen";
const read = (key) => { try { return localStorage.getItem(key) || ""; } catch { return ""; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch { /* private mode */ } };
const same = (a, b) => (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();

const onHostChat = (fn) => {
  window.addEventListener(HOST_CHAT_EVENT, fn);
  return () => window.removeEventListener(HOST_CHAT_EVENT, fn);
};

/** How many host messages arrived since this browser last had the hosts chat open */
export function useHostChatUnread(open) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (open) { setCount(0); return; }
    let live = true;
    const check = () =>
      listHostMessages()
        .then((msgs) => {
          const seen = read(SEEN_KEY);
          const me = read(NAME_KEY);
          if (live) setCount(msgs.filter((m) => !m.deleted_at && m.created_at > seen && !same(m.author_name, me)).length);
        })
        .catch(() => {});
    check();
    const stop = onHostChat(check);
    return () => { live = false; stop(); };
  }, [open]);
  return count;
}

/** forward: a guest-chat message waiting to be sent here ({ id, guest_name, author_name, body }) */
export default function HostChat({ switcher, forward, onForwardEnd }) {
  const [name, setName] = useState(() => read(NAME_KEY));
  const [draft, setDraft] = useState(() => read(NAME_KEY) || read("aphds-call-name"));
  const [editing, setEditing] = useState(!name);
  const [seenAt] = useState(() => read(SEEN_KEY));

  const room = useMemo(() => ({
    isMine: (m) => same(m.author_name, name),
    me: name,
    list: listHostMessages,
    send: (body, replyTo, forwardOf) => sendHostMessage(name, body, replyTo, forwardOf),
    remove: deleteHostMessage,
    react: (id, emoji) => reactToHostMessage(id, name, emoji),
    isMyReaction: (r) => same(r.by, name),
    seen: (msgs) => msgs.length && write(SEEN_KEY, msgs[msgs.length - 1].created_at),
    subscribe: onHostChat
  }), [name]);

  if (editing) {
    const start = (e) => {
      e.preventDefault();
      const n = draft.trim();
      if (!n) return;
      write(NAME_KEY, n);
      setName(n);
      setEditing(false);
    };
    return (
      <form className="cx hc-name" onSubmit={start}>
        {switcher}
        <h3>🔒 Hosts chat</h3>
        <p className="admin-muted">Only the hosts can read this chat. Guests never see it.</p>
        <label className="field">
          <span>Your name</span>
          <input value={draft} maxLength={60} required autoFocus onChange={(e) => setDraft(e.target.value)} placeholder="Write your name" />
        </label>
        <div className="hc-names">
          {HOSTS.map((h) => {
            const first = h.name.split(" ")[0];
            return <button type="button" key={h.name} className={`chip ${same(draft, first) ? "active" : ""}`} onClick={() => setDraft(first)}>{first}</button>;
          })}
        </div>
        <button className="btn btn-primary btn-block" disabled={!draft.trim()}>Open hosts chat</button>
      </form>
    );
  }

  return (
    <ChatThread
      appId="hosts"
      role="host"
      room={room}
      forward={forward}
      onForwardEnd={onForwardEnd}
      title="Hosts chat"
      subtitle="🔒 Only hosts can see this"
      avatar={<HostsAvatar />}
      switcher={switcher}
      actions={
        <button className="btn btn-ghost btn-xs" onClick={() => setEditing(true)} title="Change your name">✎ {name}</button>
      }
      myLastReadAt={seenAt}
      emptyHint="No messages yet. Only the hosts can read what you write here."
    />
  );
}
