"use client";
/*
  Recording lists, used in the recording room and in the host dashboard.
  - SavedRecordings: copies kept on this computer (saved every second while recording).
  - CloudRecordings: copies uploaded to Google Drive (or Cloudflare R2) while recording.
*/
import { useCallback, useEffect, useState } from "react";
import useConfirm from "../components/useConfirm.jsx";
import { cloudRecordingDownloadUrl, completeCloudRecording, deleteCloudRecording, listCloudRecordings } from "../admin/backend.js";
import { deleteLocalRecording, downloadBlob, extFor, fmtBytes, fmtDuration, listLocalRecordings, recordingBlob, uploadLocalRecording } from "./recorder.js";

export const fileName = (info, startedAt, kind, mime) => {
  const d = new Date(startedAt).toISOString().slice(0, 10);
  const guest = (info.app.name || "guest").replace(/[\\/:*?"<>|]/g, "");
  return `The Accidental PhDs - ${guest} - ${d}${kind === "backup" ? " (backup)" : ""}.${extFor(mime)}`;
};

const fmtStart = (t) => new Date(t).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function Player({ playing, onClose }) {
  if (!playing) return null;
  return (
    <div className="confirm-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cr-player" role="dialog" aria-label="Recording player">
        <div className="cr-player-head">
          <strong>Recording · {playing.label}</strong>
          <button className="cx-btn" onClick={onClose}>Close</button>
        </div>
        <video src={playing.url} controls autoPlay playsInline />
      </div>
    </div>
  );
}

/* ---------------- copies on this computer ---------------- */
export function SavedRecordings({ appId, info, refreshKey, title = "Recordings on this computer", emptyText = null, drive = false, onUploaded }) {
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState("");
  const [confirmDialog, ask] = useConfirm();
  const [playing, setPlaying] = useState(null); // { url, label }
  const [sending, setSending] = useState({}); // recording id → "12 MB of 80 MB" | "done" | { error }
  const load = useCallback(() => listLocalRecordings(appId).then(setList).catch(() => setList([])), [appId]);
  useEffect(() => { load(); }, [load, refreshKey]);
  if (!list) return null;
  if (!list.length) {
    return emptyText ? <div className="cr-saved"><h3>{title}</h3><p className="admin-muted">{emptyText}</p></div> : null;
  }
  const watch = async (r) => {
    setBusy(r.id);
    try {
      const url = URL.createObjectURL(await recordingBlob(r.id));
      setPlaying({ url, label: `${fmtStart(r.startedAt)} · ${fmtDuration(r.durationMs)}` });
    } finally { setBusy(""); }
  };
  const closePlayer = () => { if (playing) URL.revokeObjectURL(playing.url); setPlaying(null); };
  const download = async (r) => {
    setBusy(r.id);
    try { downloadBlob(await recordingBlob(r.id), fileName(info, r.startedAt, r.kind, r.mime)); } finally { setBusy(""); }
  };
  const toDrive = async (r) => {
    const say = (v) => setSending((s) => ({ ...s, [r.id]: v }));
    say("Starting…");
    try {
      await uploadLocalRecording(r, (s) => say(`${fmtBytes(s.bytes)} of ${fmtBytes(r.bytes)}`));
      say("done");
      onUploaded?.();
    } catch (e) { say({ error: e.message }); }
  };
  const remove = async (r) => {
    const ok = await ask("Make sure you've downloaded it first. This can't be undone.", { title: "Delete this recording from this computer?", confirmLabel: "Delete", danger: true });
    if (!ok) return;
    await deleteLocalRecording(r.id);
    load();
  };
  return (
    <div className="cr-saved">
      {confirmDialog}
      <Player playing={playing} onClose={closePlayer} />
      <h3>{title}</h3>
      {list.map((r) => (
        <div key={r.id} className={`cr-saved-row ${r.finished ? "" : "unfinished"}`}>
          <div>
            <strong>{fmtStart(r.startedAt)}</strong>
            <span>
              {r.kind === "backup" ? "Backup copy · " : ""}{fmtDuration(r.durationMs)} · {fmtBytes(r.bytes)}
              {!r.finished && " · ⚠ unfinished (saved up to the moment it stopped)"}
            </span>
            {sending[r.id]?.error && <span className="cr-saved-error">{sending[r.id].error}</span>}
          </div>
          <div className="cr-saved-actions">
            <button className="cx-btn" onClick={() => watch(r)} disabled={busy === r.id}>▶ Watch</button>
            <button className="cx-btn primary" onClick={() => download(r)} disabled={busy === r.id}>{busy === r.id ? "Preparing…" : "Download"}</button>
            {drive && (
              <button className="cx-btn" onClick={() => toDrive(r)} disabled={typeof sending[r.id] === "string"}>
                {sending[r.id] === "done" ? "✓ In Drive" : typeof sending[r.id] === "string" ? `☁ ${sending[r.id]}` : "Save to Drive"}
              </button>
            )}
            <button className="cx-btn" onClick={() => remove(r)}>Delete</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------- copies in cloud storage (hosts) ---------------- */
export function CloudRecordings({ appId, refreshKey, onDrive }) {
  const [data, setData] = useState(null); // { recordings, cloud } or { error }
  const [busy, setBusy] = useState("");
  const [confirmDialog, ask] = useConfirm();
  const [playing, setPlaying] = useState(null);
  const load = useCallback(
    () => listCloudRecordings(appId).then((d) => { setData(d); onDrive?.(Boolean(d.drive?.connected)); }).catch((e) => setData({ error: e.message || "Couldn't load the recordings" })),
    [appId, onDrive]
  );
  useEffect(() => {
    load();
    const t = setInterval(load, 15000); // uploads in progress grow while a call is running
    return () => clearInterval(t);
  }, [load, refreshKey]);

  if (!data) return <div className="cr-saved"><h3>Saved online</h3><p className="admin-muted">Loading…</p></div>;
  if (data.error) return <div className="cr-saved"><h3>Saved online</h3><p className="admin-error">{data.error}</p></div>;

  const drive = data.drive;
  const finish = async (r) => {
    setBusy(r.id);
    try { await completeCloudRecording(r.id, 0); await load(); } finally { setBusy(""); }
  };
  const remove = async (r) => {
    const ok = await ask(r.storage === "drive"
      ? "It moves to the Google Drive bin, where Google keeps it for 30 days."
      : "It will be removed from cloud storage for all hosts. This can't be undone.", { title: "Delete this recording?", confirmLabel: "Delete", danger: true });
    if (!ok) return;
    setBusy(r.id);
    try { await deleteCloudRecording(r.id); await load(); } finally { setBusy(""); }
  };

  return (
    <div className="cr-saved">
      {confirmDialog}
      <Player playing={playing} onClose={() => setPlaying(null)} />
      <h3>{drive?.available ? "In Google Drive" : "In cloud storage"}</h3>
      {drive?.connected && <p className="admin-muted">✅ Connected to {drive.email}. New recordings are saved there while you record.</p>}
      {drive?.available && !drive.connected && (
        <div className="cr-drive">
          <p>{drive.broken
            ? "Google Drive was disconnected, so new recordings are kept only on the hosts' computers."
            : "Connect the show's Google Drive once, and every recording is saved there while you record. Until then, recordings are kept only on the hosts' computers."}</p>
          <a className="cx-btn primary" href="/api/drive/connect">{drive.broken ? "Connect again" : "Connect Google Drive"}</a>
        </div>
      )}
      {!data.cloud && !drive?.available && !data.recordings.length && (
        <p className="admin-muted">Cloud storage isn't set up, so recordings are kept only on the hosts' computers.</p>
      )}
      {data.cloud && !data.recordings.length && (
        <p className="admin-muted">Nothing yet. Recordings upload here automatically while you record in the recording room.</p>
      )}
      {data.recordings.map((r) => {
        const label = `${fmtStart(r.started_at)}${r.duration_ms ? ` · ${fmtDuration(r.duration_ms)}` : ""}`;
        return (
          <div key={r.id} className={`cr-saved-row ${r.status === "complete" ? "" : "unfinished"}`}>
            <div>
              <strong>{fmtStart(r.started_at)}</strong>
              <span>
                {r.kind === "backup" ? "Backup copy · " : ""}by {r.recorded_by?.name || "a host"}
                {r.duration_ms ? ` · ${fmtDuration(r.duration_ms)}` : ""}
                {r.bytes ? ` · ${fmtBytes(r.bytes)}` : ""}
                {r.status === "uploading" && !r.interrupted && " · ⏺ uploading while recording…"}
                {r.interrupted && " · ⚠ upload stopped part-way (the recorder's computer went offline)"}
              </span>
            </div>
            <div className="cr-saved-actions">
              {r.status === "complete" && r.storage === "drive" && (
                <a className="cx-btn primary" href={cloudRecordingDownloadUrl(r.id)} target="_blank" rel="noreferrer">Open in Drive</a>
              )}
              {r.status === "complete" && r.storage !== "drive" && (
                <>
                  <button className="cx-btn" onClick={() => setPlaying({ url: cloudRecordingDownloadUrl(r.id), label })}>▶ Watch</button>
                  <a className="cx-btn primary" href={cloudRecordingDownloadUrl(r.id)}>Download</a>
                </>
              )}
              {r.interrupted && (
                <button className="cx-btn primary" onClick={() => finish(r)} disabled={busy === r.id} title="Turn the pieces that arrived into a playable file">
                  {busy === r.id ? "Finishing…" : "Save what arrived"}
                </button>
              )}
              {(r.status === "complete" || r.interrupted) && (
                <button className="cx-btn" onClick={() => remove(r)} disabled={busy === r.id}>Delete</button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
