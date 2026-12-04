"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, Suspense, lazy } from "react";
import Header from "../components/Header.jsx";
import {
  GUEST_STATUS, backendConfigured, getMyProfile, guestSignOut, myApplications, updateMyProfile
} from "../admin/backend.js";
import useUser from "../chat/useUser.js";
import ChatThread from "../chat/ChatThread.jsx";
// the Word-style editor is large, so it's only downloaded when the Questions tab is opened
const QuestionsDoc = lazy(() => import("../questions/QuestionsDoc.jsx"));
import { fmtWhen } from "../chat/time.js";
import CalendarMenu from "../chat/CalendarMenu.jsx";
import AuthForm from "./AuthForm.jsx";

const ROLES = [
  "PhD student", "PhD graduate", "Postdoctoral researcher", "Faculty / Professor",
  "Industry researcher", "Left academia", "Considering a PhD", "Other"
];

/* ---------------- profile picture: Google photo when there is one, else initials ---------------- */
function Avatar({ user, profile, image, small = false }) {
  const src = image ?? user?.image;
  const name = profile?.full_name || user?.name || user?.email || "?";
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <span className={`acct-avatar ${small ? "sm" : ""}`} aria-hidden="true">
      {src ? <img src={src} alt="" referrerPolicy="no-referrer" /> : initials}
    </span>
  );
}

/* ---------------- profile card ---------------- */
function ProfileCard({ profile, image, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(profile);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setForm(profile), [profile]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      onSaved(await updateMyProfile(form));
      setEditing(false);
    } catch (ex) {
      setError(ex.message);
    } finally {
      setBusy(false);
    }
  };

  const rows = [
    ["Email", profile.email],
    ["Phone / WhatsApp", profile.phone],
    ["Location", profile.location],
    ["Current role", profile.role],
    ["Institution", profile.institution],
    ["Field of research", profile.field],
    ["Profile link", profile.profile_link]
  ];

  if (!editing) {
    return (
      <section className="acct-card">
        <div className="acct-card-head">
          <Avatar profile={profile} image={image} />
          <div>
            <h2>{profile.full_name || "Your name"}</h2>
            <p className="admin-muted">Guest profile · joined {new Date(profile.created_at).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p>
          </div>
        </div>
        <dl className="acct-rows">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v || <span className="admin-muted">Not added</span>}</dd>
            </div>
          ))}
        </dl>
        <button className="btn btn-ghost btn-xs" onClick={() => setEditing(true)}>Edit profile</button>
      </section>
    );
  }

  return (
    <form className="acct-card" onSubmit={save}>
      <h2>Edit profile</h2>
      <label className="field"><span>Full name</span><input value={form.full_name || ""} onChange={set("full_name")} required /></label>
      <div className="field-row">
        <label className="field"><span>Phone / WhatsApp</span><input value={form.phone || ""} onChange={set("phone")} /></label>
        <label className="field"><span>City, Country</span><input value={form.location || ""} onChange={set("location")} /></label>
      </div>
      <div className="field-row">
        <label className="field">
          <span>Current role</span>
          <select value={form.role || ""} onChange={set("role")}>
            <option value="">Select one</option>
            {ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
        </label>
        <label className="field"><span>Institution</span><input value={form.institution || ""} onChange={set("institution")} /></label>
      </div>
      <label className="field"><span>Field of research</span><input value={form.field || ""} onChange={set("field")} /></label>
      <label className="field"><span>LinkedIn / website / Google Scholar</span><input type="url" value={form.profile_link || ""} onChange={set("profile_link")} placeholder="https://" /></label>
      {error && <p className="form-error">{error}</p>}
      <div className="acct-actions">
        <button className="btn btn-primary btn-xs" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
        <button type="button" className="btn btn-ghost btn-xs" onClick={() => { setForm(profile); setEditing(false); }}>Cancel</button>
      </div>
    </form>
  );
}

/* ---------------- one application: details, chat, questions ---------------- */
function RecordingPin({ app }) {
  return (
    <>
      <span>📌 Recording confirmed: <strong>{fmtWhen(app.recording_at)}</strong></span>
      <button className="cx-btn primary" onClick={() => window.open(`/call/${app.id}`, "_blank")}>🎥 Join recording room</button>
      <CalendarMenu
        start={app.recording_at}
        title="The Accidental PhDs: podcast recording"
        description={`Podcast recording with the hosts of The Accidental PhDs.
Topic: ${app.topic}
Join the recording room from your profile: ${window.location.origin}/call/${app.id}`}
      />
    </>
  );
}

function ApplicationDetails({ app }) {
  return (
    <section className="acct-card acct-app">
      <div className="acct-app-head">
        <div>
          <h2>Your application</h2>
          <p className="admin-muted">Sent {new Date(app.created_at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}</p>
        </div>
        <span className={`admin-status s-${app.status}`}>{GUEST_STATUS[app.status] || "Received"}</span>
      </div>
      {app.recording_at && (
        <p className="acct-note">📌 Recording confirmed: <strong>{fmtWhen(app.recording_at)}</strong>. Open the Chat tab to join the recording room.</p>
      )}
      <div className="acct-summary acct-summary-open">
        <p><strong>Topic:</strong> {app.topic}</p>
        {app.story && <p><strong>Your story:</strong> {app.story}</p>}
        {app.format && <p><strong>Format:</strong> {app.format}</p>}
        {app.cv_text && <p className="admin-muted">CV details were included.</p>}
      </div>
    </section>
  );
}

// once the hosts invite the guest (or a recording time is confirmed) the chat shows a video-call button
const invitedToCall = (app) => app.status === "invited" || app.status === "scheduled" || Boolean(app.recording_at);

function ApplicationChat({ app, onChanged }) {
  return (
    <div className="acct-view">
      <ChatThread
        appId={app.id}
        role="guest"
        title="The Accidental PhDs"
        actions={invitedToCall(app) ? (
          <button
            type="button"
            className="cx-video-btn"
            onClick={() => window.open(`/call/${app.id}`, "_blank")}
            aria-label="Join the video call"
            title="Join the video call"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="6" width="14" height="12" rx="2" />
              <path d="m16 10 6-3v10l-6-3z" />
            </svg>
          </button>
        ) : null}
        banner={app.recording_at ? <RecordingPin app={app} /> : null}
        otherLastReadAt={app.host_last_read_at}
        myLastReadAt={app.guest_last_read_at}
        onChanged={onChanged}
        emptyHint="Say hello to the hosts! They'll reply here and suggest a recording date you can accept with one tap."
      />
    </div>
  );
}

/* ---------------- page ---------------- */
const TABS = [
  ["application", "📄 Application"],
  ["chat", "💬 Chat"],
  ["questions", "📝 Questions"]
];

export default function AccountApp() {
  const { user, loading } = useUser();
  const [profile, setProfile] = useState(null);
  const [apps, setApps] = useState(null);
  const [selected, setSelected] = useState(null);
  const [view, setView] = useState(null); // null = pick a sensible default below
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [p, a] = await Promise.all([getMyProfile(), myApplications()]);
      setProfile(p);
      setApps(a);
      setSelected((s) => s && a.some((x) => x.id === s) ? s : a[0]?.id ?? null);
    } catch (ex) {
      setError(ex.message);
    }
  }, []);

  useEffect(() => {
    document.title = "My profile | The Accidental PhDs";
    return () => { document.title = "The Accidental PhDs | Podcast"; };
  }, []);

  useEffect(() => {
    if (user && !user.isHost) load();
    if (!user) { setProfile(null); setApps(null); }
  }, [user, load]);

  // refresh unread counts / status every so often
  useEffect(() => {
    if (!user || user.isHost) return;
    const t = setInterval(() => document.visibilityState === "visible" && load(), 15000);
    return () => clearInterval(t);
  }, [user, load]);

  const app = apps?.find((a) => a.id === selected);
  // with an application, open on the chat; without one, on the application (which invites them to apply)
  const current = view === "profile" ? "profile" : app ? view || "chat" : "application";
  const tabs = app ? TABS : TABS.slice(0, 1);
  const go = (v) => { setView(v); window.scrollTo({ top: 0 }); };

  return (
    <div className="acct">
      <Header base="/" />

      {loading && <p className="admin-muted acct-center">Loading…</p>}

      {!loading && !user && (
        <div className="acct-center">
          <div className="acct-auth">
            <h1>Guest area</h1>
            <p className="admin-muted">Create a free account to apply as a guest, follow your application and chat with the hosts.</p>
            <AuthForm />
          </div>
        </div>
      )}

      {!loading && user?.isHost && (
        <div className="acct-center">
          <p>You're signed in with a host account. <a href="/admin">Open the host dashboard</a>.</p>
        </div>
      )}

      {!loading && user && !user.isHost && (
        <main className="acct-body">
          {/* one row: profile picture (opens the profile), then the application's sections */}
          <nav className="acct-tabs" role="tablist" aria-label="Your guest area">
            <button
              role="tab"
              aria-selected={current === "profile"}
              aria-label="My profile"
              title="My profile"
              className={`acct-me ${current === "profile" ? "active" : ""}`}
              onClick={() => go("profile")}
            >
              <Avatar user={user} profile={profile} small />
            </button>
            {tabs.map(([v, label]) => (
              <button key={v} role="tab" aria-selected={current === v} className={current === v ? "active" : ""} onClick={() => go(v)}>
                {label}
                {v === "chat" && app?.unread > 0 && current !== "chat" && <span className="unread-dot">{app.unread}</span>}
              </button>
            ))}
          </nav>

          {error && <p className="form-error">{error}</p>}
          {!backendConfigured && (
            <p className="admin-demo">
              <strong>Demo mode:</strong> your account, application and messages are stored in this browser only.
            </p>
          )}

          {apps && apps.length > 1 && current !== "profile" && (
            <div className="acct-app-switch">
              {apps.map((a) => (
                <button key={a.id} className={`chip ${a.id === selected ? "active" : ""}`} onClick={() => setSelected(a.id)}>
                  {new Date(a.created_at).toLocaleDateString()} · {a.topic.slice(0, 30)}{a.topic.length > 30 ? "…" : ""}
                  {a.unread > 0 && <span className="admin-count">{a.unread}</span>}
                </button>
              ))}
            </div>
          )}

          {current === "profile" && profile && (
            <>
              <ProfileCard profile={profile} image={user.image} onSaved={setProfile} />
              <div className="acct-signout">
                <span className="admin-muted">Signed in as {user.email}</span>
                <button className="btn btn-ghost btn-xs" onClick={guestSignOut}>Log out</button>
              </div>
            </>
          )}

          {current !== "profile" && apps === null && <p className="admin-muted">Loading your applications…</p>}
          {current !== "profile" && apps && apps.length === 0 && (
            <section className="acct-card acct-empty">
              <h2>You haven't applied yet</h2>
              <p className="admin-muted">Fill in the guest form to apply. Once you have, you can chat with the hosts here.</p>
              <Link className="btn btn-primary" href="/#guest">Apply to be a guest</Link>
            </section>
          )}
          {app && current === "application" && <ApplicationDetails app={app} />}
          {app && current === "chat" && <ApplicationChat key={app.id} app={app} onChanged={load} />}
          {app && current === "questions" && (
            <div className="acct-view">
              <Suspense fallback={<div className="qd-loading">Opening the questions…</div>}>
                <QuestionsDoc key={app.id} appId={app.id} role="guest" guestName={app.name} />
              </Suspense>
            </div>
          )}
        </main>
      )}
    </div>
  );
}
