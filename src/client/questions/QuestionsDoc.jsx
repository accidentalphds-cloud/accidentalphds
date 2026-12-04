import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import Highlight from "@tiptap/extension-highlight";
import TextAlign from "@tiptap/extension-text-align";
import { getQuestionDoc, isFinalised, saveQuestionDoc, setQuestionApproval, subscribe } from "../admin/backend.js";
import useConfirm from "../components/useConfirm.jsx";

/*
  Shared "Episode questions" document, editable by the hosts and the guest, Word-style.
  - autosaves a moment after you stop typing
  - checks every few seconds for the other side's changes
  - never silently overwrites: if both edited at once, you choose what to keep
  - finalised when a host AND the guest approve; any later edit needs fresh approval
*/

const AUTOSAVE_MS = 1500;
const POLL_MS = 20000;

const ago = (iso) => {
  const s = Math.round((Date.now() - new Date(iso)) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString([], { day: "numeric", month: "short" });
};
const fmtDate = (iso) => new Date(iso).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const templateFor = (name) => {
  const first = (name || "our guest").split(" ")[0];
  return `<h1>Episode questions: ${first.replace(/[<>&]/g, "")}</h1>
<p><em>Draft. Hosts and guest can both edit this. Press "Approve" when you're happy with it.</em></p>
<h2>1. Introduction</h2>
<ol><li><p>Could you introduce yourself and your research in a few sentences?</p></li><li><p>Our trademark question: are you an accidental PhD? How did you end up doing a PhD?</p></li></ol>
<h2>2. The research</h2>
<ol><li><p>What big question is your research trying to answer?</p></li><li><p>What does a typical day in your research look like?</p></li><li><p>Why does this research matter for people outside academia?</p></li></ol>
<h2>3. Life as a researcher</h2>
<ol><li><p>What has been the hardest moment of your PhD so far, and how did you get through it?</p></li><li><p>What advice would you give to someone who wants to follow your path?</p></li></ol>
<h2>4. Rapid fire</h2>
<ul><li><p>Coffee or tea?</p></li><li><p>One book every researcher should read?</p></li><li><p>Lab, field or desk?</p></li></ul>
<h2>5. Closing</h2>
<ol><li><p>Where can listeners follow your work?</p></li></ol>`;
};

/* ---------------- toolbar ---------------- */
const Icon = ({ d, label }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /><title>{label}</title></svg>
);
const ICONS = {
  undo: "M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 010 11H11",
  redo: "M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 000 11H13",
  bullet: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  ordered: "M10 6h10M10 12h10M10 18h10M4 4.5h1.5V9M3.8 14.2c.3-.6.9-.9 1.5-.8.7.1 1.1.7.9 1.3-.2.7-2.4 2.3-2.4 2.3h2.6",
  left: "M4 6h16M4 10h10M4 14h16M4 18h10",
  center: "M4 6h16M7 10h10M4 14h16M7 18h10",
  right: "M4 6h16M10 10h10M4 14h16M10 18h10",
  quote: "M7 7h4v4c0 3-1.5 5-4 6M14 7h4v4c0 3-1.5 5-4 6",
  hr: "M4 12h16",
  clear: "M6 6h12M12 6l-3 12M15 15l5 5M20 15l-5 5",
  edit: "M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4",
  download: "M12 4v11M7 10l5 5 5-5M5 20h14",
  print: "M7 9V4h10v5M7 17H5a1 1 0 01-1-1v-5a2 2 0 012-2h12a2 2 0 012 2v5a1 1 0 01-1 1h-2M7 14h10v6H7z"
};

/* one toolbar button; keeps focus in the document when clicked */
function TB({ on, onClick, title, children, dis, off }) {
  return (
    <button type="button" className={`qd-tb ${on ? "on" : ""}`} onMouseDown={(e) => e.preventDefault()} onClick={onClick} title={title} aria-label={title} aria-pressed={on} disabled={off || dis}>
      {children}
    </button>
  );
}

function Toolbar({ editor, disabled }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"), italic: e.isActive("italic"), underline: e.isActive("underline"), strike: e.isActive("strike"),
      highlight: e.isActive("highlight"), bullet: e.isActive("bulletList"), ordered: e.isActive("orderedList"), quote: e.isActive("blockquote"),
      left: e.isActive({ textAlign: "left" }), center: e.isActive({ textAlign: "center" }), right: e.isActive({ textAlign: "right" }),
      style: e.isActive("heading", { level: 1 }) ? "h1" : e.isActive("heading", { level: 2 }) ? "h2" : e.isActive("heading", { level: 3 }) ? "h3" : "p",
      canUndo: e.can().undo(), canRedo: e.can().redo()
    })
  });
  const c = () => editor.chain().focus();
  return (
    <div className="qd-toolbar" role="toolbar" aria-label="Formatting">
      <div className="qd-group">
        <TB off={disabled} title="Undo (Ctrl+Z)" onClick={() => c().undo().run()} dis={!s.canUndo}><Icon d={ICONS.undo} label="Undo" /></TB>
        <TB off={disabled} title="Redo (Ctrl+Y)" onClick={() => c().redo().run()} dis={!s.canRedo}><Icon d={ICONS.redo} label="Redo" /></TB>
      </div>
      <div className="qd-group">
        <select
          className="qd-style"
          value={s.style}
          disabled={disabled}
          onChange={(e) => {
            const v = e.target.value;
            if (v === "p") c().setParagraph().run();
            else c().toggleHeading({ level: Number(v[1]) }).run();
          }}
          aria-label="Text style"
        >
          <option value="p">Normal text</option>
          <option value="h1">Title</option>
          <option value="h2">Heading</option>
          <option value="h3">Subheading</option>
        </select>
      </div>
      <div className="qd-group">
        <TB off={disabled} title="Bold (Ctrl+B)" on={s.bold} onClick={() => c().toggleBold().run()}><b>B</b></TB>
        <TB off={disabled} title="Italic (Ctrl+I)" on={s.italic} onClick={() => c().toggleItalic().run()}><i>I</i></TB>
        <TB off={disabled} title="Underline (Ctrl+U)" on={s.underline} onClick={() => c().toggleUnderline().run()}><u>U</u></TB>
        <TB off={disabled} title="Strikethrough" on={s.strike} onClick={() => c().toggleStrike().run()}><s>S</s></TB>
        <TB off={disabled} title="Highlight" on={s.highlight} onClick={() => c().toggleHighlight().run()}><span className="qd-hl">A</span></TB>
      </div>
      <div className="qd-group">
        <TB off={disabled} title="Bulleted list" on={s.bullet} onClick={() => c().toggleBulletList().run()}><Icon d={ICONS.bullet} label="Bulleted list" /></TB>
        <TB off={disabled} title="Numbered list" on={s.ordered} onClick={() => c().toggleOrderedList().run()}><Icon d={ICONS.ordered} label="Numbered list" /></TB>
        <TB off={disabled} title="Quote" on={s.quote} onClick={() => c().toggleBlockquote().run()}><Icon d={ICONS.quote} label="Quote" /></TB>
      </div>
      <div className="qd-group">
        <TB off={disabled} title="Align left" on={s.left} onClick={() => c().setTextAlign("left").run()}><Icon d={ICONS.left} label="Align left" /></TB>
        <TB off={disabled} title="Centre" on={s.center} onClick={() => c().setTextAlign("center").run()}><Icon d={ICONS.center} label="Centre" /></TB>
        <TB off={disabled} title="Align right" on={s.right} onClick={() => c().setTextAlign("right").run()}><Icon d={ICONS.right} label="Align right" /></TB>
      </div>
      <div className="qd-group">
        <TB off={disabled} title="Horizontal line" onClick={() => c().setHorizontalRule().run()}><Icon d={ICONS.hr} label="Horizontal line" /></TB>
        <TB off={disabled} title="Clear formatting" onClick={() => c().unsetAllMarks().clearNodes().run()}><Icon d={ICONS.clear} label="Clear formatting" /></TB>
      </div>
    </div>
  );
}

/* ---------------- download as Word ---------------- */
function downloadDoc(html, guestName) {
  const page = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>Episode questions</title>
<style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.4}h1{font-size:20pt}h2{font-size:14pt;color:#c2410c}h3{font-size:12pt}mark{background:#fff59d}blockquote{border-left:3px solid #ccc;margin-left:0;padding-left:10pt;color:#555}</style>
</head><body>${html}</body></html>`;
  const url = URL.createObjectURL(new Blob(["﻿", page], { type: "application/msword" }));
  const a = Object.assign(document.createElement("a"), {
    href: url,
    download: `Episode questions - ${(guestName || "guest").replace(/[\\/:*?"<>|]/g, "")}.doc`
  });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ================================================================ */
export default function QuestionsDoc({ appId, role, guestName }) {
  const [doc, setDoc] = useState(undefined); // undefined = loading, null = not started
  const [save, setSave] = useState("idle"); // idle | dirty | saving | saved | error
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(null); // the other person's latest doc
  const [notice, setNotice] = useState("");
  const [confirmDialog, ask] = useConfirm();

  const baseVersion = useRef(null); // version the editor content is based on
  const lastSavedHtml = useRef("");
  const timer = useRef(null);
  const savingRef = useRef(false);
  const saveRef = useRef(null); // always the latest saveNow (the editor callbacks keep the first one)
  const latestHtml = useRef(null); // newest text, so it can still be saved when the tab is switched

  const finalised = isFinalised(doc);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: true } }),
      Highlight,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Placeholder.configure({ placeholder: role === "host" ? "Write the questions here, or start from the template…" : "Write your ideas or suggested questions here…" }),
      CharacterCount
    ],
    content: "",
    editable: false,
    onUpdate: ({ editor: e }) => {
      latestHtml.current = e.isEmpty ? "" : e.getHTML();
      if (latestHtml.current === lastSavedHtml.current) return; // nothing really changed
      setSave("dirty");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => saveRef.current?.(), AUTOSAVE_MS);
    }
  });

  const words = useEditorState({ editor, selector: ({ editor: e }) => e?.storage.characterCount?.words() ?? 0 });

  const applyDoc = useCallback((d, { replaceContent }) => {
    setDoc(d);
    baseVersion.current = d?.version ?? null;
    if (replaceContent && editor) {
      const html = d?.content_html || "";
      lastSavedHtml.current = html;
      latestHtml.current = null;
      editor.commands.setContent(html, { emitUpdate: false });
    }
  }, [editor]);

  /* ----- initial load ----- */
  useEffect(() => {
    if (!editor) return;
    let alive = true;
    getQuestionDoc(appId)
      .then((d) => alive && applyDoc(d, { replaceContent: true }))
      .catch((e) => alive && (setError(e.message), setDoc(null)));
    return () => { alive = false; clearTimeout(timer.current); };
  }, [appId, editor, applyDoc]);

  // (false = don't fire a "content changed" event just for switching edit mode)
  useEffect(() => { editor?.setEditable(doc !== undefined && !finalised && !conflict, false); }, [editor, doc, finalised, conflict]);

  /* ----- saving ----- */
  const saveNow = useCallback(async () => {
    if (!editor || savingRef.current) return;
    clearTimeout(timer.current);
    const html = editor.isEmpty ? "" : editor.getHTML();
    if (html === lastSavedHtml.current) { setSave("saved"); return; }
    savingRef.current = true;
    setSave("saving");
    try {
      const r = await saveQuestionDoc(appId, html, baseVersion.current, role);
      if (r.conflict) {
        setConflict(r.doc);
        setSave("dirty");
      } else {
        lastSavedHtml.current = html;
        applyDoc(r.doc, { replaceContent: false });
        setSave("saved");
        setError("");
      }
    } catch (e) {
      setError(e.message);
      setSave("error");
    } finally {
      savingRef.current = false;
    }
  }, [editor, appId, role, applyDoc]); // eslint-disable-line react-hooks/exhaustive-deps
  saveRef.current = saveNow;

  // save before leaving the page / switching tab
  useEffect(() => {
    const beforeUnload = (e) => { if (save === "dirty" || save === "saving") { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [save]);
  // switching tab / closing the panel: save whatever hasn't been saved yet
  useEffect(() => () => {
    clearTimeout(timer.current);
    const html = latestHtml.current;
    if (html !== null && html !== lastSavedHtml.current && !savingRef.current) {
      saveQuestionDoc(appId, html, baseVersion.current, role).catch(() => {});
    }
  }, [appId, role]);

  /* ----- see the other side's changes ----- */
  useEffect(() => {
    if (!editor) return;
    const check = async () => {
      if (document.visibilityState !== "visible" || conflict) return;
      try {
        const d = await getQuestionDoc(appId);
        if (!d) return;
        const changedText = d.version !== baseVersion.current;
        const dirty = editor.getHTML() !== lastSavedHtml.current && !(editor.isEmpty && lastSavedHtml.current === "");
        if (changedText && !dirty) {
          applyDoc(d, { replaceContent: true });
          setNotice(`Updated by ${d.updated_by_name || (d.updated_by_role === "host" ? "a host" : "the guest")}`);
          setTimeout(() => setNotice(""), 4000);
        } else if (!changedText) {
          setDoc(d); // approvals may have changed
        }
      } catch { /* try again next time */ }
    };
    const t = setInterval(check, POLL_MS); // backup in case the live connection drops
    // live: someone saved or approved → check right away
    const stop = subscribe({ app: appId }, (ev) => { if (ev.type === "questions" || ev.type === "resync") check(); });
    return () => { clearInterval(t); stop(); };
  }, [editor, appId, conflict, applyDoc]);

  /* ----- conflict choices ----- */
  const loadTheirs = () => {
    latestHtml.current = null;
    applyDoc(conflict, { replaceContent: true });
    setConflict(null);
    setSave("saved");
  };
  const keepMine = () => {
    baseVersion.current = conflict?.version ?? null;
    setDoc(conflict);
    setConflict(null);
    setTimeout(saveNow, 0);
  };

  /* ----- approvals ----- */
  const approve = async (yes) => {
    setError("");
    if (save === "dirty") await saveNow();
    try {
      const r = await setQuestionApproval(appId, yes, baseVersion.current, role);
      if (r.conflict) {
        applyDoc(r.doc, { replaceContent: true });
        setNotice("The questions changed just now. Please read the latest version before approving.");
        setTimeout(() => setNotice(""), 6000);
      } else setDoc(r.doc);
    } catch (e) {
      setError(e.message);
    }
  };

  // finalised → editing: reopening removes the approvals, so check first
  const editFinal = async () => {
    const ok = await ask("The questions will open in the editor again, and the host and the guest will both need to approve them again.", {
      title: "Edit the finalised questions?",
      confirmLabel: "Edit"
    });
    if (ok) await approve(false);
  };

  const useTemplate = () => {
    editor.commands.setContent(templateFor(guestName), { emitUpdate: true });
    editor.commands.focus("end");
  };

  /* ----- render ----- */
  const myApproved = role === "host" ? doc?.host_approved_at : doc?.guest_approved_at;
  const saveLabel =
    save === "saving" ? "Saving…" : save === "dirty" ? "Unsaved changes" : save === "error" ? "Not saved" : doc ? "All changes saved" : "";

  const download = () => downloadDoc(editor?.getHTML() || "", guestName);
  const pdfView = finalised && !conflict;

  return (
    <div className={`qd ${pdfView ? "qd-final" : ""}`}>
      {confirmDialog}
      {!pdfView && (<>
      <div className="qd-bar">
        <div className="qd-title">
          <span className="qd-doc-icon" aria-hidden="true">W</span>
          <div>
            <strong>Episode questions{guestName ? `: ${guestName.split(" ")[0]}` : ""}</strong>
            <span>
              {doc?.updated_at
                ? `Last edited by ${doc.updated_by_name || "someone"} (${doc.updated_by_role === "host" ? "host" : "guest"}) ${ago(doc.updated_at)}`
                : doc === undefined ? "Opening…" : "Not started yet"}
              {saveLabel && <em className={`qd-save s-${save}`}> · {saveLabel}</em>}
            </span>
          </div>
        </div>
        <div className="qd-actions">
          <button type="button" className="cx-btn" onClick={download} disabled={!editor || editor.isEmpty}>
            ⬇ Word
          </button>
        </div>
      </div>

      {/* approvals */}
      <div className="qd-approval">
        <span className="qd-chips">
          <span className={`qd-chip ${doc?.host_approved_at ? "ok" : ""}`}>{doc?.host_approved_at ? `✓ Host approved (${doc.host_approved_by || "host"})` : "⏳ Host approval"}</span>
          <span className={`qd-chip ${doc?.guest_approved_at ? "ok" : ""}`}>{doc?.guest_approved_at ? "✓ Guest approved" : "⏳ Guest approval"}</span>
        </span>
        {doc && (myApproved ? (
          <button className="cx-btn" onClick={() => approve(false)}>Withdraw my approval</button>
        ) : (
          <button className="cx-btn primary" onClick={() => approve(true)} disabled={!doc.content_html}>
            ✓ Approve {role === "host" ? "as host" : "these questions"}
          </button>
        ))}
      </div>
      </>)}

      {conflict && (
        <div className="qd-conflict" role="alert">
          <span>
            ⚠️ <strong>{conflict.updated_by_name || "Someone"}</strong> changed the questions while you were editing.
          </span>
          <span className="qd-conflict-actions">
            <button className="cx-btn" onClick={loadTheirs}>Load their version</button>
            <button className="cx-btn primary" onClick={keepMine}>Keep mine (replace theirs)</button>
          </span>
        </div>
      )}
      {notice && <div className="qd-notice">{notice}</div>}
      {error && <p className="cx-error cx-error-bar">{error}</p>}

      {!finalised && editor && <Toolbar editor={editor} disabled={!!conflict || doc === undefined} />}

      <div className="qd-canvas" onClick={() => !finalised && editor?.commands.focus()}>
        <div className={`qd-page ${finalised ? "locked" : ""}`}>
          {pdfView && (
            <div className="qd-page-tools" role="toolbar" aria-label="Finalised questions">
              <button type="button" onClick={editFinal} title="Edit (reopens the questions)" aria-label="Edit"><Icon d={ICONS.edit} label="Edit" /></button>
              <button type="button" onClick={download} title="Download as Word" aria-label="Download as Word"><Icon d={ICONS.download} label="Download as Word" /></button>
              <button type="button" onClick={() => window.print()} title="Print or save as PDF" aria-label="Print or save as PDF"><Icon d={ICONS.print} label="Print or save as PDF" /></button>
            </div>
          )}
          {doc === null && editor?.isEmpty && role === "host" && (
            <div className="qd-start" onClick={(e) => e.stopPropagation()}>
              <p>No questions yet for this guest.</p>
              <button className="cx-btn primary" onClick={useTemplate}>Start from the question template</button>
              <span>or just click below and start typing</span>
            </div>
          )}
          {doc === null && role === "guest" && (
            <p className="qd-guest-hint">The hosts will share their questions here before the recording. You can also add your own ideas, and edit their draft once it's here.</p>
          )}
          <EditorContent editor={editor} className="qd-editor" />
        </div>
      </div>

      {pdfView && (
        <p className="qd-final-note">
          ✅ Finalised · approved by {doc.host_approved_by || "a host"} (host) on {fmtDate(doc.host_approved_at)} and by the guest on {fmtDate(doc.guest_approved_at)}
        </p>
      )}

      {!pdfView && <div className="qd-status">
        <span>{words} word{words === 1 ? "" : "s"}</span>
        <span>{doc?.version ? `Version ${doc.version}` : "Draft"}</span>
        <span>{finalised ? "🔒 Locked" : "✏️ Editing: hosts + guest"}</span>
      </div>}
    </div>
  );
}
