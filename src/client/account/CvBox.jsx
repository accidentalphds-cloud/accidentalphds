import { useRef, useState } from "react";
import { cvFileUrl, editApplication, sendCvFile } from "../admin/backend.js";
import CvFile from "../components/CvFile.jsx";

/* The CV in a sent application: see the original, as the hosts do, add one, or replace it in one step (read and saved at once) */
export default function CvBox({ app, onSaved }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const hasCv = Boolean(app.cv_json || app.cv_text);
  const missing = hasCv && !app.cv_file; // sent before we kept originals

  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const [{ readCvFile }, { parseCv, cvToText }] = await Promise.all([import("../cv/readCvFile.js"), import("../cv/parseCv.js")]);
      const { lines, links, meta } = await readCvFile(file);
      const cv = parseCv(lines, links, meta);
      const saved = await editApplication(app.id, { ...app, cv: cvToText(cv) }, cv);
      const sent = await sendCvFile(app.id, file);
      onSaved(sent.application || saved);
      if (sent.problem) setError(sent.problem);
      setOpen(true);
    } catch (err) {
      setError(err.message || "Sorry, your CV couldn't be saved. Please try again.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <>
      <div className={`acct-cv ${app.cv_file ? "" : "missing"}`}>
        <span>
          {!hasCv
            ? "📄 You haven't added your CV yet. It helps the hosts prepare."
            : missing
              ? "📄 The hosts now see your original CV file. Please upload it again so they can open it."
              : "✓ Your CV is included. The hosts see this exact file."}
        </span>
        <span className="acct-cv-actions">
          {app.cv_file && <a className="btn btn-ghost btn-xs" href={cvFileUrl(app.id)} target="_blank" rel="noopener">{app.cv_file.type === "application/pdf" ? "Open CV" : "Download CV"}</a>}
          {app.cv_file?.type === "application/pdf" && <button type="button" className="btn btn-ghost btn-xs" onClick={() => setOpen((o) => !o)}>{open ? "Hide CV" : "Show CV"}</button>}
          <button type="button" className={`btn btn-xs ${app.cv_file ? "btn-ghost" : "btn-primary"}`} disabled={busy} onClick={() => inputRef.current.click()}>
            {busy ? "Saving your CV…" : !hasCv ? "Add my CV" : missing ? "Upload my CV again" : "Replace CV"}
          </button>
        </span>
        <input
          ref={inputRef}
          type="file"
          hidden
          aria-label="Your CV (PDF or Word)"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={(e) => upload(e.target.files?.[0])}
        />
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {open && app.cv_file?.type === "application/pdf" && <CvFile url={cvFileUrl(app.id)} info={app.cv_file} stamp={app.edited_at} />}
    </>
  );
}
