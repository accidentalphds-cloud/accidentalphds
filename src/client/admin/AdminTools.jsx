import { useCallback, useEffect, useRef, useState } from "react";
import { TOPICS } from "@/content/site";
import ArticleBody, { readingTime } from "../components/ArticleBody.jsx";
import { nextRelease, scheduleText } from "../schedule.js";
import { fmtLong, startOfToday } from "../utils.js";
import { api } from "./backend.js";

/* Admin → Questions, Articles, Newsletter and Schedule. (Applications live in AdminApp.jsx) */
const SECTIONS = [["applications", "Applications"], ["questions", "Questions"], ["articles", "Articles"], ["newsletter", "Newsletter"], ["schedule", "Schedule"]];
const day = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const ASKED_EVENT = "aphds-asked-changed";

export function AdminSections({ current, onPick }) {
  const { data, load } = useLoad("/api/ask");
  useEffect(() => {
    window.addEventListener(ASKED_EVENT, load);
    window.addEventListener("focus", load); // coming back to this tab
    return () => {
      window.removeEventListener(ASKED_EVENT, load);
      window.removeEventListener("focus", load);
    };
  }, [load]);
  const fresh = data?.questions.filter((q) => q.status === "new").length || 0;
  return (
    <div className="admin-sections" role="group" aria-label="Admin sections">
      {SECTIONS.map(([v, l]) => <button key={v} type="button" aria-pressed={v === current} onClick={() => onPick(v)}>{l}{v === "questions" && fresh > 0 && <b className="admin-new" aria-label={`${fresh} new`}>{fresh}</b>}</button>)}
    </div>
  );
}

/** Loads one of the lists; `data` is null until it arrives */
function useLoad(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const load = useCallback(() => api(path).then((d) => { setData(d); setError(""); }, (e) => setError(`Couldn't load this: ${e.message}`)), [path]);
  useEffect(() => { load(); }, [load]);
  return { data, error, load };
}

/** ask: the "Are you sure?" dialog */
export default function AdminTools({ section, onSection, ask }) {
  const unsaved = useRef(false); // an open article has changes that aren't saved
  const setUnsaved = useCallback((v) => { unsaved.current = v; }, []);
  const mayLeave = async () => {
    if (!unsaved.current) return true;
    const ok = await ask("Your latest changes to this article aren't saved.", { title: "Leave without saving?", confirmLabel: "Leave", danger: true });
    if (ok) unsaved.current = false;
    return ok;
  };
  return (
    <main className="tools">
      <AdminSections current={section} onPick={async (s) => { if (s !== section && await mayLeave()) onSection(s); }} />
      {section === "questions" && <Asked ask={ask} />}
      {section === "articles" && <Articles ask={ask} setUnsaved={setUnsaved} mayLeave={mayLeave} />}
      {section === "newsletter" && <Subscribers ask={ask} />}
      {section === "schedule" && <SchedulePlan />}
    </main>
  );
}

/* ---------------- questions from listeners ---------------- */
const ASKED = [["new", "New"], ["planned", "For an episode"], ["answered", "Answered"]];

function Asked({ ask }) {
  const { data, error, load } = useLoad("/api/ask");
  const [show, setShow] = useState("new");
  const [failed, setFailed] = useState("");
  const all = data?.questions || [];
  const list = all.filter((q) => q.status === show);

  const change = async (q, options) => {
    setFailed("");
    await api(`/api/ask/${q.id}`, options).catch((e) => setFailed(e.message));
    await load();
    window.dispatchEvent(new Event(ASKED_EVENT));
  };
  const remove = async (q) => {
    if (await ask("This can't be undone.", { title: "Delete this question?", confirmLabel: "Delete", danger: true })) change(q, { method: "DELETE" });
  };

  return (
    <>
      <h1>Questions from listeners</h1>
      <div className="filter-chips" role="group" aria-label="Show questions">
        {ASKED.map(([v, l]) => (
          <button key={v} type="button" className={`chip ${show === v ? "active" : ""}`} aria-pressed={show === v} onClick={() => setShow(v)}>
            {l} {all.filter((q) => q.status === v).length}
          </button>
        ))}
      </div>
      {(error || failed) && <p className="form-error" role="alert">{error || failed}</p>}
      {!data && !error && <p className="admin-muted">Loading…</p>}
      {data && !list.length && <p className="admin-muted">{show === "new" ? "No new questions." : "Nothing here yet."}</p>}
      <ul className="tools-list">
        {list.map((q) => (
          <li key={q.id} className="tools-card asked">
            <p className="asked-text">{q.question}</p>
            <p className="admin-muted">{q.name || "No name given"} · {day(q.created_at)}{q.email && <> · <a href={`mailto:${encodeURIComponent(q.email)}?subject=${encodeURIComponent("Your question to The Accidental PhDs")}`}>{q.email}</a></>}</p>
            <div className="tools-actions">
              {ASKED.filter(([v]) => v !== q.status).map(([v, l]) => (
                <button key={v} className="btn btn-ghost btn-xs" onClick={() => change(q, { method: "PATCH", body: { status: v } })}>{v === "new" ? "Back to new" : l}</button>
              ))}
              <button className="btn btn-ghost btn-xs admin-danger push" onClick={() => remove(q)}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/* ---------------- articles ---------------- */
function Articles({ ask, setUnsaved, mayLeave }) {
  const { data, error, load } = useLoad("/api/articles");
  const [open, setOpen] = useState(null); // an article, or {} for a new one

  if (open) {
    return <Editor key={open.id || "new"} article={open} ask={ask} setUnsaved={setUnsaved}
      onSaved={(a) => { setOpen(a); load(); }}
      onClose={async (gone) => { if (gone === true || await mayLeave()) { setOpen(null); load(); } }} />;
  }
  const list = data?.articles || [];
  const drafts = list.filter((a) => a.status === "draft").length;
  return (
    <>
      <div className="tools-head">
        <h1>Articles</h1>
        <button className="btn btn-primary btn-small" onClick={() => setOpen({})}>+ New article</button>
      </div>
      {drafts > 0 && <p className="admin-demo">{drafts} {drafts === 1 ? "draft is" : "drafts are"} waiting. Visitors can&apos;t see drafts. Open one, read it, correct anything, then publish it.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!data && !error && <p className="admin-muted">Loading…</p>}
      {data && !list.length && <p className="admin-muted">No articles yet.</p>}
      <ul className="tools-list">
        {list.map((a) => (
          <li key={a.id}>
            <button className="tools-row" onClick={() => setOpen(a)}>
              <span><strong>{a.title}</strong><small>{a.topic} · {readingTime(a.body)}{a.published_at && a.status === "published" ? ` · published ${day(a.published_at)}` : ""}</small></span>
              <span className={`tools-state ${a.status === "published" ? "is-live" : ""}`}>{a.status === "published" ? "On the site" : "Draft"}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

const formOf = (a) => ({
  title: a.title || "", topic: a.topic || TOPICS[0], summary: a.summary || "", body: a.body || "",
  video: a.video_id ? `https://www.youtube.com/watch?v=${a.video_id}` : ""
});

function Editor({ article, ask, setUnsaved, onSaved, onClose }) {
  const [form, setForm] = useState(() => formOf(article));
  const [preview, setPreview] = useState(Boolean(article.id)); // an existing article opens ready to read
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const live = article.status === "published";
  const dirty = JSON.stringify(form) !== JSON.stringify(formOf(article));

  useEffect(() => {
    setUnsaved(dirty);
    if (!dirty) return;
    const warn = (e) => e.preventDefault(); // closing the browser tab
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, setUnsaved]);

  const set = (k) => (e) => { setNote(""); setForm((f) => ({ ...f, [k]: e.target.value })); };

  const save = async (status, done) => {
    setBusy(true);
    setError("");
    setNote("");
    try {
      const { article: a } = article.id
        ? await api(`/api/articles/${article.id}`, { method: "PATCH", body: { ...form, status, seen: article.updated_at } })
        : await api("/api/articles", { method: "POST", body: form });
      setForm(formOf(a));
      onSaved(a);
      setNote(done);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!await ask("This can't be undone.", { title: `Delete "${article.title}"?`, confirmLabel: "Delete", danger: true })) return;
    try {
      await api(`/api/articles/${article.id}`, { method: "DELETE" });
      setUnsaved(false);
      onClose(true);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      <div className="tools-head">
        <button className="btn btn-ghost btn-xs" onClick={onClose}>← All articles</button>
        <span className={`tools-state ${live ? "is-live" : ""}`}>{live ? "On the site" : article.id ? "Draft: only hosts see it" : "New"}</span>
      </div>
      <div className="tools-actions">
        <button className="btn btn-ghost btn-xs" onClick={() => setPreview((p) => !p)}>{preview ? "✏️ Edit" : "👁 Read"}</button>
        <button className="btn btn-ghost btn-xs" disabled={busy || !dirty} onClick={() => save(article.status || "draft", live ? "✓ Saved and updated on the site" : "✓ Saved")}>Save</button>
        {article.id && (live
          ? <button className="btn btn-ghost btn-xs" disabled={busy} onClick={() => save("draft", "✓ Taken off the site")}>Take off the site</button>
          : <button className="btn btn-primary btn-xs" disabled={busy} onClick={() => save("published", "✓ Published")}>Publish</button>)}
        {live && <a className="btn btn-ghost btn-xs" href={`/insights/${article.id}`} target="_blank" rel="noopener noreferrer">Open on the site ↗</a>}
        {note && !dirty && <span className="tools-ok" role="status">{note}</span>}
        {article.id && <button className="btn btn-ghost btn-xs admin-danger push" disabled={busy} onClick={remove}>Delete</button>}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {preview ? (
        <div className="tools-preview insights-page">
          <div className="article">
            <h1>{form.title}</h1>
            <p className="card-meta"><span className="badge topic-tag">{form.topic}</span><span>{readingTime(form.body)}</span></p>
            <p className="article-summary">{form.summary}</p>
            <ArticleBody text={form.body} />
          </div>
        </div>
      ) : (
        <div className="tools-card">
          <label className="field"><span>Title</span><input value={form.title} maxLength={120} onChange={set("title")} /></label>
          <div className="field-row">
            <label className="field"><span>Topic</span><select value={form.topic} onChange={set("topic")}>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select></label>
            <label className="field"><span>YouTube link (optional)</span><input value={form.video} placeholder="https://www.youtube.com/watch?v=…" onChange={set("video")} /></label>
          </div>
          <label className="field"><span>Short summary (also shown in Google)</span><textarea rows={3} maxLength={220} value={form.summary} onChange={set("summary")} /></label>
          <label className="field"><span>Article</span><textarea className="body" value={form.body} onChange={set("body")} /></label>
          <p className="admin-muted">Leave an empty line between paragraphs. Start a line with <b>##</b> for a heading, <b>-</b> for a list, <b>1.</b> for steps or <b>&gt;</b> for a tip box. Write <b>**bold**</b> and <b>[link text](https://…)</b>.</p>
        </div>
      )}
    </>
  );
}

/* ---------------- newsletter ---------------- */
// a cell starting with = + - @ would be run as a formula by Excel, so it gets a ' in front
const cell = (v) => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;

function Subscribers({ ask }) {
  const { data, error, load } = useLoad("/api/newsletter");
  const [failed, setFailed] = useState("");
  const list = data?.subscribers || [];

  const download = () => {
    const rows = [["email", "signed_up", "unsubscribe_link"], ...list.map((s) => [s.email, s.created_at, s.unsubscribe])];
    const url = URL.createObjectURL(new Blob([`\uFEFF${rows.map((r) => r.map(cell).join(",")).join("\r\n")}`], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "newsletter-subscribers.csv" });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  const remove = async (s) => {
    if (!await ask("They won't be on the list any more.", { title: `Remove ${s.email}?`, confirmLabel: "Remove", danger: true })) return;
    setFailed("");
    await api("/api/newsletter", { method: "DELETE", body: { email: s.email } }).catch((e) => setFailed(e.message));
    load();
  };

  return (
    <>
      <div className="tools-head">
        <h1>Newsletter</h1>
        <button className="btn btn-primary btn-small" disabled={!list.length} onClick={download}>Download list</button>
      </div>
      <p className="admin-demo">The website collects the addresses but doesn&apos;t send emails yet. Addresses aren&apos;t checked, so when you choose a sending service, ask people to confirm first. Every newsletter must include that person&apos;s unsubscribe link, which is in the downloaded list.</p>
      {(error || failed) && <p className="form-error" role="alert">{error || failed}</p>}
      {!data && !error && <p className="admin-muted">Loading…</p>}
      {data && <p className="admin-muted">{list.length} {list.length === 1 ? "subscriber" : "subscribers"}</p>}
      <ul className="tools-list">
        {list.map((s) => (
          <li key={s.email} className="tools-row">
            <span>{s.email}<small>Signed up {day(s.created_at)}</small></span>
            <button className="btn btn-ghost btn-xs admin-danger" onClick={() => remove(s)}>Remove</button>
          </li>
        ))}
      </ul>
    </>
  );
}

/* ---------------- publishing schedule ---------------- */
function SchedulePlan() {
  const { data, error, load } = useLoad("/api/schedule");
  return (
    <>
      <h1>Publishing schedule</h1>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!data && !error && <p className="admin-muted">Loading…</p>}
      {data && <Rhythm key={JSON.stringify(data.schedule)} saved={data.schedule} onSaved={load} />}
      {data && (
        <>
          <h2>Episodes</h2>
          <p className="admin-muted">An episode moves from &quot;Upcoming&quot; to &quot;Latest&quot; on its release date, once it has a YouTube link.</p>
          {[...data.episodes].reverse().map((e) => <EpisodePlan key={`${e.number}${e.releaseDate}${e.youtubeUrl}`} ep={e} onSaved={load} />)}
        </>
      )}
    </>
  );
}

function Rhythm({ saved, onSaved }) {
  const [every, setEvery] = useState(saved?.every || "");
  const [anchor, setAnchor] = useState(saved?.anchor || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dirty = every !== (saved?.every || "") || (every && anchor !== (saved?.anchor || ""));
  const plan = every && anchor ? { every, anchor } : null;

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await api("/api/schedule", { method: "PUT", body: every ? { every, anchor } : { every: null } });
      await onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="tools-card">
      <h2>How often do you publish?</h2>
      <div className="field-row">
        <label className="field"><span>Rhythm</span>
          <select value={every} onChange={(e) => setEvery(e.target.value)}>
            <option value="">Don&apos;t show a schedule</option>
            <option value="week">Every week</option>
            <option value="two-weeks">Every two weeks</option>
            <option value="month">Once a month</option>
          </select>
        </label>
        {every && <label className="field"><span>Date of the next episode</span><input type="date" value={anchor} onChange={(e) => setAnchor(e.target.value)} /></label>}
      </div>
      <p className="admin-muted">
        {plan ? <>Visitors will see: <strong>{scheduleText(plan)}. Next one: {fmtLong(nextRelease(plan, startOfToday()))}.</strong></>
          : every ? "Choose the date of the next episode. Its weekday becomes your publishing day."
          : "Visitors don't see any promise about when episodes come out."}
      </p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="tools-actions"><button className="btn btn-primary btn-xs" disabled={busy || !dirty || Boolean(every && !anchor)} onClick={save}>{busy ? "Saving…" : "Save"}</button></div>
    </div>
  );
}

function EpisodePlan({ ep, onSaved }) {
  const [date, setDate] = useState(ep.releaseDate || "");
  const [youtube, setYoutube] = useState(ep.youtubeUrl || "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await api(`/api/episodes/${ep.number}`, { method: "PATCH", body: { releaseDate: date, youtube } });
      await onSaved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };
  return (
    <div className="tools-ep">
      <div><strong>{ep.title}</strong><small className="admin-muted"> {ep.label || `Ep ${ep.number}`}</small>{error && <p className="form-error" role="alert">{error}</p>}</div>
      <label className="field"><span>Release date</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <label className="field"><span>YouTube link</span><input value={youtube} placeholder="Add it when it's out" onChange={(e) => setYoutube(e.target.value)} /></label>
      <button className="btn btn-ghost btn-xs" disabled={busy || (date === (ep.releaseDate || "") && youtube === (ep.youtubeUrl || ""))} onClick={save}>{busy ? "Saving…" : "Save"}</button>
    </div>
  );
}
