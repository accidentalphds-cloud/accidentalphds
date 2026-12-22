"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, Suspense, lazy } from "react";
import { SITE_CONFIG } from "../data/siteData.js";
import CvPreview from "../components/CvPreview.jsx";
import { isOldCv } from "../cv/version.js";
import ChatThread, { Avatar } from "../chat/ChatThread.jsx";
import HostChat, { HOST_CHAT_EVENT, useHostChatUnread } from "../chat/HostChat.jsx";
import GoogleButton from "../components/GoogleButton.jsx";
import useConfirm from "../components/useConfirm.jsx";
import Header from "../components/Header.jsx";
// the Word-style editor is large, so it's only downloaded when the Questions tab is opened
const QuestionsDoc = lazy(() => import("../questions/QuestionsDoc.jsx"));
import { fmtWhen, myTimeZone, toLocalInput } from "../chat/time.js";
import RecordingWhen from "../chat/RecordingWhen.jsx";
import CalendarMenu from "../chat/CalendarMenu.jsx";
import { CloudRecordings, SavedRecordings } from "../call/SavedRecordings.jsx";
import {
  backendConfigured, currentHost, deleteApplication, editedParts, hasNewEdit, cvFileUrl, listApplications, saveNotes, sendMessage, signIn, signOut, subscribe, updateApplication
} from "./backend.js";

/* Hosts work with three groups. Older applications may still hold a finer status (reviewed, shortlisted, scheduled) */
const GROUPS = [["open", "Not invited"], ["invited", "Invited"], ["declined", "Declined"]];
const GROUP_STATUS = { open: "new", invited: "invited", declined: "declined" }; // what choosing a group saves
const groupLabel = Object.fromEntries(GROUPS);
const groupOf = (status) => (status === "invited" || status === "scheduled" ? "invited" : status === "declined" ? "declined" : "open");
const fmtDate = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const fmtDateTime = (iso) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

const safeUrl = (u) => {
  try {
    const url = new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`);
    return /^https?:$/.test(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
};

/* ---------------- login ---------------- */
function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      onLogin(await signIn(email.trim(), password));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-login-wrap">
      <form className="admin-login" onSubmit={submit}>
        {SITE_CONFIG.logo && <img src={SITE_CONFIG.logo} alt="" className="admin-login-logo" />}
        <h1>Host login</h1>
        <p className="admin-muted">Sign in to read guest applications.</p>
        <GoogleButton returnTo="/admin" />
        {!backendConfigured && (
          <p className="admin-demo">
            <strong>Demo mode.</strong> No database is connected yet, so any email and password will work, and you'll
            see applications saved in this browser only.
          </p>
        )}
        <label className="field">
          <span>Email</span>
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span>Password</span>
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        <Link href="/" className="admin-back">← Back to the website</Link>
      </form>
    </div>
  );
}

/* ---------------- one application ---------------- */
function Detail({ app, onChange, onSaveNotes, onDelete, onBack, onRefresh }) {
  const [status, setStatus] = useState(app.status);
  const [notes, setNotes] = useState(app.host_notes || "");
  const [when, setWhen] = useState(toLocalInput(app.recording_at)); // recording date, in this device's time zone
  const [message, setMessage] = useState(""); // goes to the guest's chat on save
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showRawCv, setShowRawCv] = useState(false);
  const [tab, setTab] = useState(app.unread > 0 ? "chat" : "application");

  const [chatWith, setChatWith] = useState("guest"); // "guest" | "hosts"
  const [forward, setForward] = useState(null); // guest message on its way to the hosts chat
  const [hasDrive, setHasDrive] = useState(false); // Google Drive connected
  const [uploads, setUploads] = useState(0); // copies sent to Drive from this computer: refresh the list
  const hostUnread = useHostChatUnread(tab === "chat" && chatWith === "hosts");

  useEffect(() => {
    setStatus(app.status);
    setNotes(app.host_notes || "");
    setSaved(false);
    setMessage("");
    setSaveError("");
    setShowRawCv(false);
  }, [app.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // a date proposed in the chat, or another host, may change the status while this is open
  useEffect(() => setStatus(app.status), [app.id, app.status]);

  // the guest may accept a proposed date while this is open: show it, never save an old one over it
  useEffect(() => setWhen(toLocalInput(app.recording_at)), [app.id, app.recording_at]);

  const whenChanged = groupOf(status) === "invited" && when !== toLocalInput(app.recording_at);
  const dirty = whenChanged || status !== app.status || notes !== (app.host_notes || "") || message.trim() !== "";
  const save = async () => {
    setSaving(true);
    setSaveError("");
    try {
      const changes = {};
      if (status !== app.status) changes.status = status;
      if (whenChanged) changes.recording_at = when ? new Date(when).toISOString() : null;
      if (Object.keys(changes).length) await onChange(app.id, changes);
      if (notes !== (app.host_notes || "")) await onSaveNotes(app.id, notes || null);
      if (message.trim()) {
        await sendMessage(app.id, message.trim());
        setMessage("");
        onRefresh?.();
      }
      setSaved(true);
    } catch (ex) {
      setSaveError(ex.message || "Couldn't save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  // bring the tab row up under the site header so the whole chat, typing box included, is on screen
  const tabsRef = useRef(null);
  const openChat = () => setTab("chat");
  useEffect(() => {
    if (tab !== "chat") return;
    // once the chat is drawn, scroll the page just enough that its bottom (the typing box) is on screen
    const id = requestAnimationFrame(() => {
      const cx = tabsRef.current?.parentElement?.querySelector(".cx");
      if (!cx) return;
      const overflow = cx.getBoundingClientRect().bottom - window.innerHeight + 12;
      if (overflow > 0) window.scrollBy({ top: overflow });
    });
    return () => cancelAnimationFrame(id);
  }, [tab, chatWith, app.id]);

  // sits inside the chat's own header
  const chatSwitch = (
    <div className="hc-switch" role="group" aria-label="Who to chat with">
      <button type="button" className={chatWith === "guest" ? "active" : ""} aria-pressed={chatWith === "guest"} title={`Chat with ${app.name}`} onClick={() => { setChatWith("guest"); setForward(null); }}>
        <span className="hc-icon" aria-hidden="true">💬</span>
        <span className="hc-label">{app.name.split(" ")[0]}</span>
        {app.unread > 0 && chatWith !== "guest" && <span className="unread-dot">{app.unread}</span>}
      </button>
      <button type="button" className={chatWith === "hosts" ? "active" : ""} aria-pressed={chatWith === "hosts"} title="Private chat, only for hosts" onClick={() => setChatWith("hosts")}>
        <span aria-hidden="true">🔒</span>
        <span className="hc-label">Hosts</span>
        {hostUnread > 0 && <span className="unread-dot">{hostUnread}</span>}
      </button>
    </div>
  );

  // looking at the application counts as having seen what the guest changed
  const newEdit = hasNewEdit(app) ? app.edited_at : null;
  useEffect(() => {
    if (tab === "application" && newEdit) onChange(app.id, { edit_seen_at: newEdit }).catch(() => {});
  }, [tab, newEdit, app.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const profile = app.profile_link && safeUrl(app.profile_link);
  const facts = [
    ["Current role", app.role],
    ["Institution", app.institution],
    ["Field of research", app.field],
    ["Location", app.location],
    ["Recording format", app.format],
    ["Available from", app.available_from],
    ["Preferred time", app.preferred_time],
    ["Been on a podcast before", app.experience],
    ["Heard about us via", app.referral]
  ].filter(([, v]) => v);
  // stored as a list; older records may have a comma-separated string
  const themes = (Array.isArray(app.themes) ? app.themes : String(app.themes || "").split(",")).map((t) => t.trim()).filter(Boolean);

  return (
    <article className="admin-detail">
      <button className="admin-back-mobile btn btn-ghost btn-xs" onClick={onBack}>← All applications</button>
      <header className="admin-detail-head">
        <div>
          <h2>{app.name}</h2>
          <p className="admin-muted">Applied {fmtDateTime(app.created_at)}</p>
          <div className="admin-contact">
            <a href={`mailto:${app.email}`}>✉ {app.email}</a>
            {app.phone && <a href={`tel:${app.phone.replace(/[^\d+]/g, "")}`}>☎ {app.phone}</a>}
            {profile && <a href={profile} target="_blank" rel="noopener noreferrer nofollow">↗ Profile link</a>}
          </div>
        </div>
      </header>

      <div className="admin-tabs" role="tablist" ref={tabsRef}>
        <button role="tab" aria-selected={tab === "application"} className={tab === "application" ? "active" : ""} onClick={() => setTab("application")}>
          📄 Application {newEdit && tab !== "application" && <span className="admin-unsaved" title="Updated by the guest">•</span>}
        </button>
        <button role="tab" aria-selected={tab === "status"} className={tab === "status" ? "active" : ""} onClick={() => setTab("status")}>
          📋 Status {dirty && tab !== "status" && <span className="admin-unsaved" title="Unsaved changes">•</span>}
        </button>
        <button role="tab" aria-selected={tab === "chat"} className={tab === "chat" ? "active" : ""} onClick={openChat}>
          💬 Chat {app.unread + hostUnread > 0 && tab !== "chat" && <span className="unread-dot">{app.unread + hostUnread}</span>}
        </button>
        <button role="tab" aria-selected={tab === "questions"} className={tab === "questions" ? "active" : ""} onClick={() => setTab("questions")}>
          📝 Questions
        </button>
        <button
          className="admin-call-btn"
          onClick={() => window.open(`/call/${app.id}`, "_blank")}
          aria-label="Open the recording room (video call)"
          title="Open the recording room (video call)"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="6" width="14" height="12" rx="2" />
            <path d="m16 10 6-3v10l-6-3z" />
          </svg>
        </button>
        <button
          role="tab"
          aria-selected={tab === "recordings"}
          aria-label="Recordings"
          title="Recordings"
          className={`admin-tab-icon ${tab === "recordings" ? "active" : ""}`}
          onClick={() => setTab("recordings")}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="9" />
            <circle cx="12" cy="12" r="4" fill="currentColor" />
          </svg>
        </button>
      </div>

      {tab === "status" && (
        <div className="admin-review">
          <label className="field">
            <span>Status</span>
            <select
              value={groupOf(status)}
              onChange={(e) => {
                // choosing the group it is already in keeps the stored status as it was
                setStatus(e.target.value === groupOf(app.status) ? app.status : GROUP_STATUS[e.target.value]);
                setSaved(false);
              }}
            >
              {GROUPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          {groupOf(status) === "invited" && (
            <div className="field">
              <label htmlFor="rec-when">Recording date and time <em className="admin-muted">(your time zone: {myTimeZone()})</em></label>
              <div className="admin-when">
                <input id="rec-when" type="datetime-local" value={when} onChange={(e) => { setWhen(e.target.value); setSaved(false); }} />
                {when && <button type="button" className="btn btn-ghost btn-xs" onClick={() => { setWhen(""); setSaved(false); }}>Clear</button>}
              </div>
              {app.proposed_at && (
                <em className="admin-when-hint is-proposed">🕓 Proposed in chat: {fmtWhen(app.proposed_at)}, waiting for a reply. Saving a date here replaces it.</em>
              )}
              <em className="admin-muted admin-when-hint">{app.name.split(" ")[0]} will see the date you save as the confirmed recording, in their own time zone.</em>
            </div>
          )}
          <label className="field">
            <span>Message to {app.name.split(" ")[0]} <em className="admin-muted">(sent to their chat when you save)</em></span>
            <textarea rows={3} value={message} maxLength={4000} onChange={(e) => { setMessage(e.target.value); setSaved(false); }} placeholder="e.g. Great news, we'd love to have you on the show!" />
          </label>
          <label className="field">
            <span>Private host notes <em className="admin-muted">(only hosts see these)</em></span>
            <textarea rows={3} value={notes} onChange={(e) => { setNotes(e.target.value); setSaved(false); }} placeholder="Only hosts can see these" />
          </label>
          {saveError && <p className="form-error">{saveError}</p>}
          <div className="admin-review-actions">
            <button className="btn btn-primary btn-xs" onClick={save} disabled={!dirty || saving}>
              {saving ? "Saving…" : saved && !dirty ? "Saved ✓" : "Save"}
            </button>
            <button className="btn btn-ghost btn-xs admin-danger" onClick={() => onDelete(app)}>Delete</button>
          </div>
        </div>
      )}

      {tab === "recordings" && (
        <div className="admin-recordings">
          <CloudRecordings appId={app.id} refreshKey={uploads} onDrive={setHasDrive} />
          <SavedRecordings
            drive={hasDrive}
            onUploaded={() => setUploads((n) => n + 1)}
            appId={app.id}
            info={{ app: { name: app.name } }}
            title="On this computer"
            emptyText="No copies on this computer. Each host's browser keeps its own copy of what it recorded."
          />
        </div>
      )}

      {tab === "chat" && chatWith === "hosts" && <HostChat switcher={chatSwitch} forward={forward} onForwardEnd={() => setForward(null)} />}

      {tab === "chat" && chatWith === "guest" && (
        <ChatThread
          appId={app.id}
          role="host"
          title={app.name}
          subtitle={[app.role, app.institution].filter(Boolean).join(" · ") || app.email}
          avatar={<Avatar name={app.name} size={40} />}
          switcher={chatSwitch}
          banner={app.recording_at ? (
            <>
              <RecordingWhen at={app.recording_at} />
              <CalendarMenu
                start={app.recording_at}
                title={`Podcast recording with ${app.name}`}
                description={`The Accidental PhDs recording.
Topic: ${app.topic}
Recording room: ${window.location.origin}/call/${app.id}`}
              />
            </>
          ) : null}
          otherLastReadAt={app.guest_last_read_at}
          myLastReadAt={app.host_last_read_at}
          onChanged={onRefresh}
          onForward={(m) => { setForward({ ...m, guest_name: app.name }); setChatWith("hosts"); }}
          emptyHint={`No messages yet. Say hello to ${app.name.split(" ")[0]}, or tap the calendar button to propose a recording time.`}
        />
      )}

      {tab === "questions" && <Suspense fallback={<div className="qd-loading">Opening the questions…</div>}><QuestionsDoc appId={app.id} role="host" guestName={app.name} /></Suspense>}

      {tab === "application" && (
        <>
        {app.edited_at && <p className="admin-edited">✏️ {app.name.split(" ")[0]} updated this on {fmtDateTime(app.edited_at)}: <strong>{editedParts(app)}</strong></p>}
        {facts.length > 0 && (
          <dl className="admin-facts">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        )}

        {themes.length > 0 && (
          <div className="admin-block">
            <h3>Comfortable discussing</h3>
            <ul className="admin-tags">{themes.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        )}
        <div className="admin-block">
          <h3>What they'd like to talk about</h3>
          <p className="admin-text">{app.topic}</p>
        </div>
        {app.story && (
          <div className="admin-block">
            <h3>Their "accidental" story</h3>
            <p className="admin-text">{app.story}</p>
          </div>
        )}

        <div className="admin-block">
          <div className="admin-block-head">
            <h3>CV</h3>
            {app.cv_file && (
              <a className="btn btn-primary btn-xs" href={cvFileUrl(app.id)} target="_blank" rel="noopener" title={app.cv_file.name}>
                {app.cv_file.type === "application/pdf" ? "Open original CV" : "Download original CV"}
              </a>
            )}
            {app.cv_text && app.cv_json && (
              <button className="btn btn-ghost btn-xs" onClick={() => setShowRawCv((s) => !s)}>
                {showRawCv ? "Show formatted" : "Show as plain text"}
              </button>
            )}
          </div>
          {!app.cv_json && !app.cv_text && <p className="admin-muted">No CV yet. You can ask {app.name.split(" ")[0]} for it in the chat: they can add it in their Application tab.</p>}
          {app.cv_json && !app.cv_file && !isOldCv(app.cv_json) && (
            <p className="admin-muted">The original file isn&apos;t stored. {app.name.split(" ")[0]} can add it by uploading the CV again in their Application tab.</p>
          )}
          {isOldCv(app.cv_json) && (
            <p className="admin-edited">⚠️ This CV was uploaded before we improved the CV reader, so parts may look wrong. {app.name.split(" ")[0]} can fix it: My profile → Application → Upload my CV again.</p>
          )}
          {app.cv_json && !showRawCv && <CvPreview cv={app.cv_json} />}
          {app.cv_text && (showRawCv || !app.cv_json) && <pre className="admin-cv-text">{app.cv_text}</pre>}
        </div>
        </>
      )}
    </article>
  );
}

/* ---------------- dashboard ---------------- */
/* what happened when a host came back from connecting Google Drive */
const DRIVE_RESULTS = {
  ok: "✅ Google Drive is connected. New recordings will be saved there.",
  cancelled: "Google Drive wasn't connected: the request was cancelled.",
  "no-permission": "Google Drive wasn't connected: please tick the box that allows access to Google Drive, then try again.",
  "wrong-account": "Google Drive wasn't connected: please choose the show's Google account, not another one.",
  failed: "Google Drive couldn't be connected. Please try again."
};
function DriveResult() {
  const [text, setText] = useState(() => DRIVE_RESULTS[new URLSearchParams(window.location.search).get("drive")] || "");
  useEffect(() => { if (text) window.history.replaceState(window.history.state, "", "/admin"); }, [text]);
  if (!text) return null;
  return <p className="admin-demo admin-demo-bar" role="status">{text} <button className="cx-btn" onClick={() => setText("")}>OK</button></p>;
}

function Dashboard({ host, onSignOut }) {
  const [confirmDialog, ask] = useConfirm();
  const [apps, setApps] = useState(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);

  const load = useCallback(async () => {
    setError("");
    try {
      setApps(await listApplications());
    } catch (err) {
      setError(`Couldn't load applications: ${err.message}`);
      setApps([]);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  // live updates (Redis) for new applications and messages, plus a slow backup check
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && load(), 60000); // backup
    const stop = subscribe({ hosts: 1 }, (ev) => {
      if (ev.type === "host-chat" || ev.type === "resync") window.dispatchEvent(new Event(HOST_CHAT_EVENT));
      if (ev.type !== "host-chat") load();
    }); // live: new applications, guest messages, accepted dates
    return () => { clearInterval(t); stop(); };
  }, [load]);

  const counts = useMemo(() => {
    const c = {};
    for (const [g] of GROUPS) c[g] = (apps || []).filter((a) => groupOf(a.status) === g).length;
    return c;
  }, [apps]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const activity = (a) => [a.created_at, a.last?.created_at || "", hasNewEdit(a) ? a.edited_at : ""].sort().pop();
    return [...(apps || [])].sort((x, y) => activity(y).localeCompare(activity(x))).filter(
      (a) =>
        (filter === "all" || groupOf(a.status) === filter) &&
        (!q || [a.name, a.email, a.institution, a.field, a.topic, a.cv_text].some((v) => v && v.toLowerCase().includes(q)))
    );
  }, [apps, query, filter]);

  const selected = apps?.find((a) => a.id === selectedId) || null;

  const patch = async (id, changes) => {
    await updateApplication(id, changes);
    setApps((list) => list.map((a) => (a.id === id ? { ...a, ...changes } : a)));
  };

  const notesSave = async (id, notes) => {
    await saveNotes(id, notes);
    setApps((list) => list.map((a) => (a.id === id ? { ...a, host_notes: notes } : a)));
  };

  const open = (a) => {
    setSelectedId(a.id);
    if (!a.read_at) patch(a.id, { read_at: new Date().toISOString() }).catch(() => {});
  };

  const remove = async (a) => {
    const ok = await ask("Their application, messages and questions will be removed. This can't be undone.", { title: `Delete ${a.name}'s application?`, confirmLabel: "Delete", danger: true });
    if (!ok) return;
    try {
      await deleteApplication(a.id);
      setApps((list) => list.filter((x) => x.id !== a.id));
      setSelectedId(null);
    } catch (err) {
      setError(`Couldn't delete: ${err.message}`);
    }
  };

  return (
    <div className="admin">
      {confirmDialog}
      <Header base="/" />
      <DriveResult />

      {!backendConfigured && (
        <p className="admin-demo admin-demo-bar">
          <strong>Demo mode:</strong> showing applications saved in this browser only. Connect Supabase (see README.md)
          so applications from every visitor arrive here.
        </p>
      )}
      {error && <p className="form-error admin-error" role="alert">{error}</p>}

      <div className={`admin-body ${selected ? "has-selection" : ""}`}>
        <aside className="admin-list">
          <div className="admin-search-row">
            <input
              className="admin-search"
              type="search"
              placeholder="Search name, email, field, CV…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button className="admin-icon-btn" onClick={load} title="Refresh" aria-label="Refresh">↻</button>
          </div>
          <div className="admin-filters">
            {GROUPS.map(([v, l]) => (
              // tapping the chosen group again shows everyone
              <button
                key={v}
                type="button"
                className={`chip g-${v} ${filter === v ? "active" : ""}`}
                aria-pressed={filter === v}
                onClick={() => setFilter((f) => (f === v ? "all" : v))}
              >
                {l} <span className="admin-count">{counts[v] || 0}</span>
              </button>
            ))}
          </div>

          {apps === null && <p className="admin-muted">Loading…</p>}
          {apps && !apps.length && (
            <p className="admin-muted admin-empty">No applications yet. They'll appear here as soon as someone applies.</p>
          )}
          {apps && apps.length > 0 && !shown.length && <p className="admin-muted admin-empty">No applications match.</p>}

          <ul>
            {shown.map((a) => (
              <li key={a.id}>
                <button className={`admin-row g-${groupOf(a.status)} ${a.id === selectedId ? "active" : ""} ${a.unread > 0 ? "has-unread" : ""}`} onClick={() => open(a)}>
                  <span className="admin-row-top">
                    <span className="admin-row-name">
                      {!a.read_at && <i className="admin-unread" title="Not opened yet" />}
                      {a.name}
                    </span>
                    <span className="admin-group">{groupLabel[groupOf(a.status)]}</span>
                  </span>
                  <span className="admin-row-sub">{[a.role, a.institution].filter(Boolean).join(" · ") || a.email}</span>
                  {groupOf(a.status) !== "invited" ? (
                    <span className="admin-row-meta">Applied {fmtDate(a.created_at)}</span>
                  ) : (
                    <>
                      {a.recording_at && <span className="admin-row-meta admin-row-rec">🎙 Recording: {fmtDateTime(a.recording_at)}</span>}
                      {a.proposed_at && <span className="admin-row-meta admin-row-rec is-proposed">🕓 Proposed: {fmtDateTime(a.proposed_at)} <em>(waiting for reply)</em></span>}
                      {!a.recording_at && !a.proposed_at && <span className="admin-row-meta">🎙 No recording date yet</span>}
                    </>
                  )}
                  {a.topic && <span className="admin-row-topic"><b>Topic:</b> {a.topic}</span>}
                  {hasNewEdit(a) && <span className="admin-row-edited">✏️ Updated: {editedParts(a)}</span>}
                  {a.unread > 0 && (
                    <span className="admin-row-new">💬 {a.unread} new {a.unread === 1 ? "message" : "messages"}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>

          <div className="admin-signed-in">
            <span className="admin-muted">Signed in as {host.email}</span>
            <button className="btn btn-ghost btn-xs" onClick={onSignOut}>Sign out</button>
          </div>
        </aside>

        <main className="admin-main">
          {selected ? (
            <Detail
              key={selected.id}
              app={selected}
              onChange={patch}
              onSaveNotes={notesSave}
              onDelete={remove}
              onBack={() => setSelectedId(null)}
              onRefresh={load}
            />
          ) : (
            <div className="admin-placeholder">
              <p>Select an application to read it.</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

/* ---------------- entry ---------------- */
export default function AdminApp() {
  const [host, setHost] = useState(undefined); // undefined = checking

  useEffect(() => {
    document.title = "Admin | The Accidental PhDs";
    currentHost().then(setHost).catch(() => setHost(null));
    return () => { document.title = "The Accidental PhDs | Podcast"; };
  }, []);

  if (host === undefined) return <div className="admin-login-wrap"><p className="admin-muted">Loading…</p></div>;
  if (!host) return <Login onLogin={setHost} />;
  return <Dashboard host={host} onSignOut={async () => { await signOut(); setHost(null); }} />;
}
