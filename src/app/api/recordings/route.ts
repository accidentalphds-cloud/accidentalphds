import { randomUUID } from "node:crypto";
import { ApiError, readJson, requireHost, route } from "@/lib/api";
import { col, displayName, getApplicationFor, nowIso, type RecordingDoc } from "@/lib/data";
import { driveStatus, startDriveUpload } from "@/lib/drive";
import { env, r2Enabled } from "@/lib/env";
import { ensureBucket, startUpload } from "@/lib/r2";
import { recordingCreateSchema } from "@/lib/validation";

/** No piece for this long while still "uploading" means the recorder's computer stopped (crash, closed tab, network) */
const STALLED_AFTER_MS = 2 * 60 * 1000;

const outRec = ({ _id, upload_id, parts, key, ...r }: RecordingDoc) => {
  void upload_id; void key;
  const last = new Date(r.updated_at || r.started_at).getTime();
  return { id: _id, parts_uploaded: parts.length, ...r, interrupted: r.status === "uploading" && Date.now() - last > STALLED_AFTER_MS };
};

/** Hosts: recordings of one episode (?application_id=...) */
export const GET = route(async (req) => {
  const user = await requireHost(req);
  const appId = new URL(req.url).searchParams.get("application_id");
  if (!appId) throw new ApiError(400, "application_id is required");
  await getApplicationFor(user, appId);
  const list = await col.recordings().find({ application_id: appId }).sort({ started_at: -1 }).toArray();
  const drive = await driveStatus();
  return Response.json({ recordings: list.map(outRec), cloud: r2Enabled || drive.connected, drive });
});

/** Hosts: start uploading a recording to Google Drive if it is connected, else R2 (pieces follow while recording) */
export const POST = route(async (req) => {
  const inDrive = (await driveStatus()).connected;
  if (!inDrive && !r2Enabled) throw new ApiError(503, "Cloud storage for recordings isn't set up yet. Recordings are still saved on this computer.");
  const user = await requireHost(req);
  const input = await readJson(req, recordingCreateSchema);
  const app = await getApplicationFor(user, input.application_id);
  // free Drives are small and every host records a copy: only the main one goes there by itself
  if (inDrive && input.kind === "backup" && !input.by_hand) throw new ApiError(503, "Backup copies stay on this computer.");
  const id = randomUUID();
  const ext = input.mime.includes("mp4") ? "mp4" : "webm";
  const day = new Date(input.started_at).toISOString().slice(0, 10);
  const key = inDrive ? "" : `recordings/${app._id}/${day}-${id}.${ext}`;
  const mime = input.mime.split(";")[0];
  const name = await displayName(user);
  let uploadId: string;
  if (inDrive) {
    const time = new Date(input.started_at).toISOString().slice(11, 16).replace(":", ".");
    const file = `${app.name} - ${day} ${time} UTC${input.kind === "backup" ? " (backup)" : ""}.${ext}`;
    const site = new URL(env.BETTER_AUTH_URL).origin;
    uploadId = await startDriveUpload(file, mime, process.env.NODE_ENV === "production" ? site : req.headers.get("origin") || site);
  } else {
    await ensureBucket();
    uploadId = await startUpload(key, mime);
  }
  const doc: RecordingDoc = {
    _id: id,
    application_id: app._id,
    kind: input.kind,
    mime: input.mime,
    key,
    storage: inDrive ? "drive" : "r2",
    upload_id: uploadId,
    link: null,
    parts: [],
    bytes: 0,
    status: "uploading",
    started_at: new Date(input.started_at).toISOString(),
    updated_at: nowIso(),
    completed_at: null,
    duration_ms: null,
    recorded_by: { id: user.id, name }
  };
  await col.recordings().insertOne(doc);
  return Response.json({ recording: outRec(doc) }, { status: 201 });
});

