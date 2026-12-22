import { useEffect, useRef, useState } from "react";
import { SITE_CONFIG } from "../data/siteData.js";
import { cvToText, formFieldsFromCv } from "../cv/parseCv.js";
import CvUpload from "./CvUpload.jsx";
import AuthForm from "../account/AuthForm.jsx";
import useUser from "../chat/useUser.js";
import { cvFileUrl, editApplication, sendCvFile, getMyProfile, saveApplication, toRecord, updateMyProfile } from "../admin/backend.js";

const ROLES = [
  "PhD student", "PhD graduate", "Postdoctoral researcher", "Faculty / Professor",
  "Industry researcher", "Left academia", "Considering a PhD", "Other"
];
const THEMES = [
  "Research life", "Mental health", "Careers", "Funding",
  "Writing & publishing", "Leaving academia", "Science communication"
];
const TIMES = ["Weekday mornings", "Weekday afternoons", "Weekday evenings", "Weekends"];
const REFERRALS = ["YouTube", "Instagram", "LinkedIn", "A friend or colleague", "One of the hosts", "Other"];

/** Names used in the "Please complete: ..." message */
const FIELD_LABELS = {
  name: "Full name",
  email: "Email",
  role: "Current role",
  field: "Field of research",
  topic: "What you'd like to talk about",
  format: "Recording format",
  consent: "the consent checkbox at the bottom"
};

/** Is a required field filled in? (radio groups need one option checked) */
const isFilled = (form, el) => {
  if (el.type === "radio") return !!form.querySelector(`input[name="${el.name}"]:checked`);
  if (el.type === "checkbox") return el.checked;
  return el.value.trim() !== "" && el.checkValidity();
};

/* ---------------- "Be a Guest" section: login first, then the form ---------------- */
export default function GuestForm() {
  const { user, loading } = useUser();
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    setProfile(null);
    if (user && !user.isHost) getMyProfile().then((p) => setProfile(p || { id: user.id, email: user.email })).catch(() => setProfile({ id: user.id, email: user.email }));
  }, [user]);

  let right;
  if (loading || (user && !user.isHost && !profile)) right = <div key="loading" className="guest-form guest-loading">Loading…</div>;
  else if (!user)
    right = (
      <div key="auth" className="guest-auth">
        <AuthForm intro="To apply, create a free guest account (or log in). Your profile is saved, the form fills itself in, and you can chat with the hosts about your episode and recording date." />
      </div>
    );
  else if (user.isHost)
    right = (
      <div className="guest-form">
        <p>You're signed in with a host account. <a href="/admin">Open the admin page</a> to read applications.</p>
      </div>
    );
  else right = <ApplicationForm key={profile.id} profile={profile} accountEmail={user.email} />;

  return (
    <section id="guest" className="section">
      <div className="container guest-wrap">
        <div className="guest-intro">
          <p className="eyebrow">Join the conversation</p>
          <h2>Be a Guest on the Show</h2>
          <p>
            Are you a PhD student, researcher, professor, or someone who left academia with a story to tell? We'd love
            to hear from you.
          </p>
          <ul className="checklist">
            <li>Create a free guest account</li>
            <li>Apply in a few minutes (your CV can fill it in)</li>
            <li>Chat with the hosts right here on the website</li>
            <li>Pick your recording date with one click</li>
          </ul>
          {user && !user.isHost && (
            <a href="/account" className="btn btn-ghost guest-profile-link">My profile &amp; messages →</a>
          )}
        </div>
        {right}
      </div>
    </section>
  );
}

/* ---------------- the application form (for logged-in guests) ---------------- */
/** With `app`, it changes an application already sent: filled in with its answers, then onSaved(application) */
export function ApplicationForm({ profile, accountEmail, app = null, onSaved, onCancel }) {
  const start = app ? { ...app, full_name: app.name } : profile;
  const [savedCv] = useState(app?.cv_json || null); // as it was when they opened the form (the page refreshes in the background)
  const themesPicked = Array.isArray(app?.themes) ? app.themes : String(app?.themes || "").split(/\s*,\s*/);
  const formRef = useRef(null);
  const successRef = useRef(null);
  const [invalid, setInvalid] = useState(() => new Set());
  const [status, setStatus] = useState("idle"); // idle | sending | sent
  const [error, setError] = useState("");
  const [demo, setDemo] = useState(false);
  const [cv, setCv] = useState(savedCv); // details read from an uploaded CV
  const [cvFile, setCvFile] = useState(null); // its original, sent once the application is saved
  const [fileProblem, setFileProblem] = useState("");
  const [autoFilled, setAutoFilled] = useState([]);

  /** Fill empty form fields from the CV; never overwrite what the visitor typed */
  const applyCv = (parsed, file) => {
    setCv(parsed);
    setCvFile(file);
    const form = formRef.current;
    const filled = [];
    for (const [name, value] of Object.entries(formFieldsFromCv(parsed))) {
      const el = form?.elements[name];
      if (!el || !value || el.value.trim()) continue;
      if (el.tagName === "SELECT" && ![...el.options].some((o) => o.value === value)) continue;
      el.value = value;
      filled.push(name);
    }
    setAutoFilled(filled);
    if (filled.length) {
      const next = new Set(invalid);
      filled.forEach((n) => next.delete(n));
      setInvalid(next);
    }
  };

  const removeCv = () => {
    setCv(null);
    setCvFile(null);
    setAutoFilled([]);
  };

  const cls = (name) => (invalid.has(name) ? "invalid" : undefined);

  const clearInvalid = (e) => {
    const { name } = e.target;
    if (invalid.has(name)) {
      const next = new Set(invalid);
      next.delete(name);
      setInvalid(next);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const form = formRef.current;
    setError("");

    // Validate required fields
    const bad = new Set();
    let firstBad = null;
    form.querySelectorAll("[required]").forEach((el) => {
      if (!isFilled(form, el)) {
        bad.add(el.name);
        firstBad ??= el;
      }
    });
    setInvalid(bad);
    if (firstBad) {
      const missing = [...bad].map((n) => {
        if (n === "email" && form.elements.email.value.trim()) return "a valid email address";
        return FIELD_LABELS[n] || n;
      });
      setError(`Almost there! Please complete: ${missing.join(", ")}.`);
      // bring the first problem into view (below the sticky header) and focus it
      const target = firstBad.type === "checkbox" ? firstBad.closest("label") : firstBad.type === "radio" ? firstBad.closest(".field") : firstBad;
      (target || firstBad).scrollIntoView({ behavior: "smooth", block: "center" });
      firstBad.focus({ preventScroll: true });
      return;
    }
    if (form.elements._gotcha.value) return; // spam bot

    // Collect data; checkbox groups are joined into one string
    const data = {};
    for (const [k, v] of new FormData(form).entries()) {
      if (k === "_gotcha") continue;
      data[k] = data[k] ? `${data[k]}, ${v}` : v;
    }
    if (cv) data.cv = cvToText(cv); // the details read from it, as text
    data._subject = `Guest application: ${data.name}`;

    setStatus("sending");
    if (app) {
      try {
        const saved = await editApplication(app.id, data, cv === savedCv ? undefined : cv);
        const sent = cv && cvFile ? await sendCvFile(app.id, cvFile) : {};
        onSaved(sent.application || saved, sent.problem);
      } catch (ex) {
        setStatus("idle");
        setError(`Sorry, your changes couldn't be saved (${ex.message}). Please try again.`);
      }
      return;
    }
    try {
      // 1. Save it where the hosts' dashboard can read it (database, or this browser in demo mode)
      const { id, where } = await saveApplication(toRecord(data, cv));
      if (cv && cvFile) setFileProblem((await sendCvFile(id, cvFile)).problem || "");
      setDemo(where === "demo");
      // keep the guest's profile up to date with what they just entered
      updateMyProfile({
        full_name: data.name, phone: data.phone, location: data.location, role: data.role,
        institution: data.institution, field: data.field, profile_link: data.profile_link
      }).catch(() => {});
      // 2. Optional email notification through Formspree
      if (SITE_CONFIG.formEndpoint) {
        fetch(SITE_CONFIG.formEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(data)
        }).catch(() => {}); // the application is already saved; a failed email shouldn't block it
      }
      setStatus("sent");
      requestAnimationFrame(() => successRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
    } catch (ex) {
      setStatus("idle");
      setError(
        `Sorry, your application couldn't be sent (${ex.message}). Please try again` +
          (SITE_CONFIG.email ? `, or email us at ${SITE_CONFIG.email}.` : " in a few minutes.")
      );
    }
  };

  return (
    <>
        {status === "sent" ? (
          <div className="form-success" ref={successRef}>
            <div className="success-icon">✓</div>
            <h3>Thanks, application received!</h3>
            <p>Your profile has been updated. The hosts will reply in your chat, usually within two weeks.</p>
            {fileProblem && <p className="form-error" role="alert">{fileProblem} You can do that in My profile → Application.</p>}
            <a href="/account" className="btn btn-primary success-cta">Go to my profile &amp; chat →</a>
            {demo && (
              <p className="demo-note">
                Demo mode: no database is connected yet, so this application was saved only in this browser. Hosts can
                try the dashboard at <a href="#/admin">/#/admin</a>. See README.md to connect Supabase.
              </p>
            )}
          </div>
        ) : (
          <form ref={formRef} className="guest-form" noValidate onSubmit={handleSubmit} onInput={clearInvalid} onChange={clearInvalid}>
            <fieldset>
              <legend>Your CV <small>(optional)</small></legend>
              {app?.cv_text && !savedCv && !cv && <p className="admin-muted">Your CV details are already in your application. Uploading a file here replaces them.</p>}
              <CvUpload cv={cv} file={cvFile} savedFile={app?.cv_file ? { url: cvFileUrl(app.id), info: app.cv_file, stamp: app.edited_at } : null} onParsed={applyCv} onRemove={removeCv} editing={!!app} saved={!!savedCv && cv === savedCv} />
              {autoFilled.length > 0 && (
                <p className="cv-filled-note">
                  Filled in from your CV: {autoFilled.length} field{autoFilled.length > 1 ? "s" : ""}. Fields you had
                  already typed were left as they were.
                </p>
              )}
            </fieldset>

            <fieldset>
              <legend>About you</legend>
              <div className="field-row">
                <label className="field">
                  <span>Full name <b>*</b></span>
                  <input type="text" name="name" required autoComplete="name" className={cls("name")} defaultValue={start.full_name || ""} />
                </label>
                <label className="field">
                  <span>Email <b>*</b></span>
                  <input type="email" name="email" required autoComplete="email" className={cls("email")} defaultValue={accountEmail} readOnly title="This is your account email" />
                </label>
              </div>
              <div className="field-row">
                <label className="field">
                  <span>Phone / WhatsApp</span>
                  <input type="tel" name="phone" autoComplete="tel" defaultValue={start.phone || ""} />
                </label>
                <label className="field">
                  <span>City, Country</span>
                  <input type="text" name="location" defaultValue={start.location || ""} />
                </label>
              </div>
              <div className="field-row">
                <label className="field">
                  <span>Current role <b>*</b></span>
                  <select name="role" required defaultValue={start.role || ""} className={cls("role")}>
                    <option value="">Select one</option>
                    {ROLES.map((r) => <option key={r}>{r}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span>Institution / Organisation</span>
                  <input type="text" name="institution" defaultValue={start.institution || ""} />
                </label>
              </div>
              <label className="field">
                <span>Field of research <b>*</b></span>
                <input type="text" name="field" required placeholder="e.g. Marine biology, Machine learning, History" className={cls("field")} defaultValue={start.field || ""} />
              </label>
            </fieldset>

            <fieldset>
              <legend>Your story</legend>
              <label className="field">
                <span>What would you like to talk about? <b>*</b></span>
                <textarea name="topic" rows={4} required placeholder="A topic, a lesson, an experience you want to share" className={cls("topic")} defaultValue={app?.topic || ""} />
              </label>
              <label className="field">
                <span>What's your "accidental" story?</span>
                <textarea name="story" rows={3} placeholder="How did you end up in research? Plans that went sideways are welcome." defaultValue={app?.story || ""} />
              </label>
              <div className="field">
                <span>Topics you're comfortable discussing</span>
                <div className="chip-options">
                  {THEMES.map((t) => (
                    <label key={t}>
                      <input type="checkbox" name="themes" value={t} defaultChecked={themesPicked.includes(t)} />
                      <i>{t}</i>
                    </label>
                  ))}
                </div>
              </div>
            </fieldset>

            <fieldset>
              <legend>Logistics</legend>
              <div className="field">
                <span>Recording format <b>*</b></span>
                <div className={`radio-options ${cls("format") ?? ""}`}>
                  <label><input type="radio" name="format" value="Remote" required defaultChecked={app?.format === "Remote"} /> Remote (video call)</label>
                  <label><input type="radio" name="format" value="In person" defaultChecked={app?.format === "In person"} /> In person</label>
                  <label><input type="radio" name="format" value="Either" defaultChecked={app?.format === "Either"} /> Either works</label>
                </div>
              </div>
              <div className="field-row">
                <label className="field">
                  <span>Earliest date you're available</span>
                  <input type="date" name="available_from" defaultValue={app?.available_from || ""} />
                </label>
                <label className="field">
                  <span>Preferred time</span>
                  <select name="preferred_time" defaultValue={app?.preferred_time || ""}>
                    <option value="">No preference</option>
                    {TIMES.map((t) => <option key={t}>{t}</option>)}
                  </select>
                </label>
              </div>
              <div className="field-row">
                <label className="field">
                  <span>LinkedIn / website / Google Scholar</span>
                  <input type="url" name="profile_link" placeholder="https://" defaultValue={start.profile_link || ""} />
                </label>
                <label className="field">
                  <span>How did you hear about us?</span>
                  <select name="referral" defaultValue={app?.referral || ""}>
                    <option value="">Select one</option>
                    {REFERRALS.map((r) => <option key={r}>{r}</option>)}
                  </select>
                </label>
              </div>
              <div className="field">
                <span>Have you been on a podcast before?</span>
                <div className="radio-options">
                  <label><input type="radio" name="experience" value="Yes" defaultChecked={app?.experience === "Yes"} /> Yes</label>
                  <label><input type="radio" name="experience" value="No" defaultChecked={app?.experience === "No"} /> No, first time</label>
                </div>
              </div>
            </fieldset>

            {/* Spam trap: humans never see this */}
            <input type="text" name="_gotcha" className="hp" tabIndex={-1} autoComplete="off" aria-hidden="true" />

            {!app && <label className={`consent ${cls("consent") ?? ""}`}>
              <input type="checkbox" name="consent" required />
              <span>
                I agree that my profile and application (including my CV) are stored securely, that
                only the three hosts can read them, and that they may message me here about appearing on the podcast. <b>*</b>
              </span>
            </label>}

            {error && <p className="form-error" role="alert">{error}</p>}
            {app ? (
              <div className="acct-actions">
                <button type="submit" className="btn btn-primary" disabled={status === "sending"}>{status === "sending" ? "Saving…" : "Save changes"}</button>
                <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={status === "sending"}>Cancel</button>
              </div>
            ) : (
              <button type="submit" className="btn btn-primary btn-block" disabled={status === "sending"}>
                {status === "sending" ? "Sending…" : "Send my application"}
              </button>
            )}
          </form>
        )}
    </>
  );
}
