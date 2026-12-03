"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, Suspense, lazy } from "react";
import { HOSTS, SITE_CONFIG } from "../data/siteData.js";
import {
  GUEST_STATUS, backendConfigured, getMyProfile, guestSignOut, myApplications, updateMyProfile
} from "../admin/backend.js";
import useUser from "../chat/useUser.js";
import ChatThread, { HostsAvatar } from "../chat/ChatThread.jsx";
// the Word-style editor is large, so it's only downloaded when the Questions tab is opened
const QuestionsDoc = lazy(() => import("../questions/QuestionsDoc.jsx"));
import { fmtWhen } from "../chat/time.js";
import CalendarMenu from "../chat/CalendarMenu.jsx";
import AuthForm from "./AuthForm.jsx";

const ROLES = [
  "PhD student", "PhD graduate", "Postdoctoral researcher", "Faculty / Professor",
  "Industry researcher", "Left academia", "Considering a PhD", "Other"
];

/* ---------------- profile card ---------------- */
function ProfileCard({ profile, onSaved }) {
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
          <div className="acct-avatar" aria-hidden="true">
            {(profile.full_name || profile.email || "?").split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
          </div>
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

/* ---------------- one application: chat + questions ---------------- */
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

function ApplicationPanel({ app, onChanged }) {
  const [tab, setTab] = useState("chat");
  return (
    <section className="acct-card acct-app">
      <div className="acct-app-head">
        <div>
          <h2>Your application</h2>
          <p className="admin-muted">Sent {new Date(app.created_at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}</p>
        </div>
        <span className={`admin-status s-${app.status}`}>{GUEST_STATUS[app.status] || "Received"}</span>
      </div>

      <details className="acct-summary">
        <summary>What you sent</summary>
        <p><strong>Topic:</strong> {app.topic}</p>
        {app.story && <p><strong>Your story:</strong> {app.story}</p>}
        {app.format && <p><strong>Format:</strong> {app.format}</p>}
        {app.cv_text && <p className="admin-muted">CV details were included.</p>}
      </details>

      <div className="admin-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "chat"} className={tab === "chat" ? "active" : ""} onClick={() => setTab("chat")}>
          💬 Chat with the hosts {app.unread > 0 && tab !== "chat" && <span className="unread-dot">{app.unread}</span>}
        </button>
        <button role="tab" aria-selected={tab === "questions"} className={tab === "questions" ? "active" : ""} onClick={() => setTab("questions")}>
          📝 Episode questions
        </button>
      </div>

      {tab === "chat" ? (
        <ChatThread
          appId={app.id}
          role="guest"
          title="The Accidental PhDs hosts"
          subtitle={HOSTS.map((h) => h.name.split(" ")[0]).join(", ")}
          avatar={<HostsAvatar />}
          banner={app.recording_at ? <RecordingPin app={app} /> : null}
          otherLastReadAt={app.host_last_read_at}
          myLastReadAt={app.guest_last_read_at}
          onChanged={onChanged}
          emptyHint="Say hello to the hosts! They'll reply here and suggest a recording date you can accept with one tap."
        />
      ) : (
        <Suspense fallback={<div className="qd-loading">Opening the questions…</div>}><QuestionsDoc appId={app.id} role="guest" guestName={app.name} /></Suspense>
      )}
    </section>
  );
}

/* ---------------- page ---------------- */
export default function AccountApp() {
  const { user, loading } = useUser();
  const [profile, setProfile] = useState(null);
  const [apps, setApps] = useState(null);
  const [selected, setSelected] = useState(null);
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

  return (
    <div className="acct">
      <header className="admin-top">
        <Link href="/" className="admin-top-left" style={{ textDecoration: "none", color: "inherit" }}>
          {SITE_CONFIG.logo && <img src={SITE_CONFIG.logo} alt="" className="logo-img" />}
          <div>
            <strong>The Accidental PhDs</strong>
            <span className="admin-muted">{user && !user.isHost ? `Signed in as ${user.email}` : "Guest area"}</span>
          </div>
        </Link>
        <div className="admin-top-right">
          <Link className="btn btn-ghost btn-xs" href="/">View website</Link>
          {user && !user.isHost && <button className="btn btn-ghost btn-xs" onClick={guestSignOut}>Log out</button>}
        </div>
      </header>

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
          {error && <p className="form-error">{error}</p>}
          {!backendConfigured && (
            <p className="admin-demo">
              <strong>Demo mode:</strong> your account, application and messages are stored in this browser only.
            </p>
          )}
          <div className="acct-grid">
            <div className="acct-side">
              {profile && <ProfileCard profile={profile} onSaved={setProfile} />}
              {apps && apps.length > 1 && (
                <section className="acct-card">
                  <h2>Your applications</h2>
                  <ul className="acct-app-list">
                    {apps.map((a) => (
                      <li key={a.id}>
                        <button className={a.id === selected ? "active" : ""} onClick={() => setSelected(a.id)}>
                          <span>{new Date(a.created_at).toLocaleDateString()} · {a.topic.slice(0, 40)}{a.topic.length > 40 ? "…" : ""}</span>
                          {a.unread > 0 && <span className="unread-badge">{a.unread}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
            <div className="acct-main">
              {apps === null && <p className="admin-muted">Loading your applications…</p>}
              {apps && apps.length === 0 && (
                <section className="acct-card acct-empty">
                  <h2>You haven't applied yet</h2>
                  <p className="admin-muted">Fill in the guest form to apply. Once you have, you can chat with the hosts here.</p>
                  <Link className="btn btn-primary" href="/#guest">Apply to be a guest</Link>
                </section>
              )}
              {app && <ApplicationPanel key={app.id} app={app} onChanged={load} />}
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
