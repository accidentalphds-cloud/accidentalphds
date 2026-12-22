import { useRef, useState } from "react";
import { readCvFile } from "../cv/readCvFile.js";
import { parseCv } from "../cv/parseCv.js";
import CvPreview from "./CvPreview.jsx";

/*
  CV upload for the guest form.
  The file is read in the visitor's browser. onParsed(details, file): the form keeps the file and
  sends it to the hosts only when the guest submits.
  editing: the application was already sent; saved: the CV shown is the one already in it.
*/
export default function CvUpload({ cv, onParsed, onRemove, editing = false, saved = false }) {
  const inputRef = useRef(null);
  const [status, setStatus] = useState("idle"); // idle | reading | error
  const [error, setError] = useState("");
  const [fileName, setFileName] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [open, setOpen] = useState(!saved);

  const handleFile = async (file) => {
    if (!file) return;
    setStatus("reading");
    setError("");
    setFileName(file.name);
    try {
      const { lines, links, meta } = await readCvFile(file);
      const parsed = parseCv(lines, links, meta);
      onParsed(parsed, file);
      setStatus("idle");
      setOpen(true);
    } catch (err) {
      setStatus("error");
      setError(err.message || "Sorry, we couldn't read that file.");
    } finally {
      // so choosing the same file again works
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    handleFile(e.dataTransfer.files?.[0]);
  };

  return (
    <div className="cv-upload">
      {!cv && (
        <label
          className={`cv-drop ${dragOver ? "drag" : ""} ${status === "reading" ? "busy" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        >
          {/* no name attribute: the file is sent on its own, after the form */}
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => handleFile(e.target.files?.[0])}
            disabled={status === "reading"}
          />
          <span className="cv-drop-icon" aria-hidden="true">{status === "reading" ? "⏳" : "📄"}</span>
          <span className="cv-drop-title">
            {status === "reading" ? `Reading ${fileName}…` : editing ? "Upload your CV" : "Upload your CV to fill this in faster"}
          </span>
          <span className="cv-drop-hint">PDF or Word (.docx), up to 10 MB · drag and drop or click to choose</span>
        </label>
      )}

      {status === "error" && <p className="form-error" role="alert">{error}</p>}

      {cv && (
        <div className="cv-result">
          <div className="cv-result-bar">
            <div>
              <strong>{saved ? "✓ Your CV is in your application." : `✓ Your CV has been read${fileName ? ` from ${fileName}` : ""}.`}</strong>
              <span>
                {saved ? "To send a newer one, remove this first and then upload the new file." : (
                  <>
                    {editing
                      ? "Anything still empty in the form below was filled in from it, so please check it. The hosts get your CV when you save your changes."
                      : "We've filled in the form below from it, so please check it. Your CV is sent to the hosts only when you submit your application."}
                  </>
                )}
              </span>
            </div>
            <div className="cv-result-actions">
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => setOpen((o) => !o)}>
                {open ? "Hide CV" : "Show CV"}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => { onRemove(); setFileName(""); setStatus("idle"); }}
              >
                Remove
              </button>
            </div>
          </div>
          {open && <CvPreview cv={cv} />}
        </div>
      )}
    </div>
  );
}
