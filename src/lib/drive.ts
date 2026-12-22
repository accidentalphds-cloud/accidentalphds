import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { ApiError } from "./api";
import { env, googleEnabled, isHostEmail } from "./env";
import { db } from "./mongo";

/*
  Recordings in the show's own Google Drive.
  - A host connects it once (/api/drive/connect). Google then gives us a long-lived key ("refresh token"),
    kept encrypted in the database; it never reaches a browser.
  - We ask only for "drive.file": the site can see and change only the files it created itself.
  - Like with R2, the recording host's browser sends the pieces straight to Google, using an upload
    link that works for that one file only.
*/
const SCOPE = "https://www.googleapis.com/auth/drive.file";
const FOLDER = "The Accidental PhDs recordings";
const FILE_FIELDS = "id,size,webViewLink";
// tests can point this at a stand-in for Google; never used on the live site
const fake = process.env.NODE_ENV !== "production" ? process.env.DRIVE_FAKE_GOOGLE : undefined;
const AUTH = fake ? `${fake}/auth` : "https://accounts.google.com/o/oauth2/v2/auth";
const OAUTH = fake || "https://oauth2.googleapis.com";
const API = fake || "https://www.googleapis.com";

interface DriveSettings {
  _id: "drive";
  email: string;
  token: string; // encrypted refresh token
  folder_id: string | null;
  connected_at: string;
  broken: boolean; // Google no longer accepts the key: connect again
}
const settings = () => db.collection<DriveSettings>("settings");

/* ---------- keep the key unreadable in the database ---------- */
const secret = createHash("sha256").update(`drive:${env.BETTER_AUTH_SECRET}`).digest();
function encrypt(text: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", secret, iv);
  const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}
function decrypt(value: string) {
  const [iv, tag, body] = value.split(".").map((p) => Buffer.from(p, "base64url"));
  const d = createDecipheriv("aes-256-gcm", secret, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]).toString("utf8");
}

/* ---------- connecting ---------- */
export const driveCallbackUrl = () => `${env.BETTER_AUTH_URL.replace(/\/$/, "")}/api/drive/callback`;

export async function driveStatus() {
  const s = googleEnabled ? await settings().findOne({ _id: "drive" }) : null;
  return { available: googleEnabled, connected: Boolean(s && !s.broken), broken: Boolean(s?.broken), email: s?.email ?? null };
}

export function consentUrl(state: string) {
  const q = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID, redirect_uri: driveCallbackUrl(), response_type: "code", scope: SCOPE,
    access_type: "offline", prompt: "consent", state
  });
  if (env.HOST_EMAILS[0]) q.set("login_hint", env.HOST_EMAILS[0]);
  return `${AUTH}?${q}`;
}

async function tokenRequest(params: Record<string, string>) {
  const res = await fetch(`${OAUTH}/token`, {
    method: "POST", cache: "no-store",
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...params })
  });
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error?: string };
  return { ok: res.ok, ...data };
}

/** Finish connecting. Only a host's own Google account is accepted, so recordings can't land in a stranger's Drive. */
export async function connectDrive(code: string): Promise<"ok" | "failed" | "no-permission" | "wrong-account"> {
  const t = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: driveCallbackUrl() });
  if (!t.ok || !t.access_token || !t.refresh_token) {
    console.error("[drive] connect", t.error);
    return "failed";
  }
  if (!(t.scope || "").split(" ").includes(SCOPE)) return "no-permission"; // the Drive box was left unticked
  const res = await fetch(`${API}/drive/v3/about?fields=user(emailAddress)`, { headers: { Authorization: `Bearer ${t.access_token}` }, cache: "no-store" });
  if (!res.ok) {
    console.error("[drive] about", res.status, (await res.text()).slice(0, 300));
    return "failed";
  }
  const email = ((await res.json()) as { user?: { emailAddress?: string } }).user?.emailAddress?.toLowerCase() || "";
  if (!isHostEmail(email)) return "wrong-account";
  const old = await settings().findOne({ _id: "drive" });
  await settings().updateOne(
    { _id: "drive" },
    { $set: { email, token: encrypt(t.refresh_token), folder_id: old?.email === email ? old.folder_id : null, connected_at: new Date().toISOString(), broken: false } },
    { upsert: true }
  );
  cached = null;
  return "ok";
}

let cached: { token: string; until: number; from: string } | null = null;
async function accessToken() {
  const s = await settings().findOne({ _id: "drive" });
  if (!s || s.broken) throw new ApiError(503, "Google Drive isn't connected");
  if (cached && cached.from === s.token && cached.until > Date.now()) return cached.token;
  const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: decrypt(s.token) });
  if (!t.ok || !t.access_token) {
    if (t.error === "invalid_grant") {
      await settings().updateOne({ _id: "drive", token: s.token }, { $set: { broken: true } });
      throw new ApiError(503, "Google Drive was disconnected. Connect it again in Admin, under Recordings.");
    }
    throw new ApiError(502, "Google Drive didn't answer. Please try again.");
  }
  cached = { token: t.access_token, until: Date.now() + ((t.expires_in || 3600) - 300) * 1000, from: s.token };
  return cached.token;
}

async function call(path: string, init: RequestInit & { json?: unknown } = {}) {
  const { json, ...rest } = init;
  return fetch(`${API}${path}`, {
    ...rest, cache: "no-store",
    headers: { Authorization: `Bearer ${await accessToken()}`, ...(json ? { "Content-Type": "application/json" } : {}), ...(init.headers as Record<string, string>) },
    ...(json ? { body: JSON.stringify(json) } : {})
  });
}

async function fail(what: string, res: Response): Promise<never> {
  const text = (await res.text()).slice(0, 500);
  console.error("[drive]", what, res.status, text);
  if (/storageQuotaExceeded/.test(text)) throw new ApiError(507, "The Google Drive is full. Free up some space or get more storage.");
  throw new ApiError(502, "Google Drive refused this. Please try again.");
}

/** The recordings folder (made again if someone deleted it) */
async function folderId() {
  const s = await settings().findOne({ _id: "drive" });
  if (s?.folder_id) {
    const res = await call(`/drive/v3/files/${encodeURIComponent(s.folder_id)}?fields=id,trashed`);
    if (res.ok && !((await res.json()) as { trashed?: boolean }).trashed) return s.folder_id;
    if (!res.ok && res.status !== 404) await fail("folder", res);
  }
  const res = await call("/drive/v3/files?fields=id", { method: "POST", json: { name: FOLDER, mimeType: "application/vnd.google-apps.folder" } });
  if (!res.ok) await fail("new folder", res);
  const { id } = (await res.json()) as { id: string };
  await settings().updateOne({ _id: "drive" }, { $set: { folder_id: id } });
  return id;
}

/* ---------- uploading one recording ---------- */
export interface DriveFile { id: string; size?: string; webViewLink?: string }

/** Start a file; returns the upload link. `origin` = the site whose pages may send the pieces. */
export async function startDriveUpload(name: string, mime: string, origin: string) {
  const res = await call(`/upload/drive/v3/files?uploadType=resumable&fields=${FILE_FIELDS}`, {
    method: "POST", headers: { Origin: origin, "X-Upload-Content-Type": mime }, json: { name, mimeType: mime, parents: [await folderId()] }
  });
  const link = res.headers.get("location");
  if (!res.ok || !link) return fail("start upload", res);
  return link;
}

async function ask(link: string, range: string): Promise<{ file: DriveFile } | { file: null; received: number }> {
  const res = await fetch(link, { method: "PUT", headers: { "Content-Range": range }, body: "", cache: "no-store" });
  if (res.status === 200 || res.status === 201) return { file: (await res.json()) as DriveFile };
  if (res.status === 308) {
    const last = /-(\d+)$/.exec(res.headers.get("range") || "")?.[1];
    return { file: null, received: last === undefined ? 0 : Number(last) + 1 };
  }
  if (res.status === 404 || res.status === 410) throw new ApiError(410, "This upload has expired in Google Drive.");
  return fail("upload state", res);
}

/** How much of the file Google has: the finished file, or the number of bytes so far */
export const driveUploadState = (link: string) => ask(link, "bytes */*");

/** Close the file with what has arrived. null = nothing arrived. */
export async function finishDriveUpload(link: string): Promise<DriveFile | null> {
  const now = await driveUploadState(link);
  if (now.file) return now.file;
  if (!now.received) { await cancelDriveUpload(link); return null; }
  const end = await ask(link, `bytes */${now.received}`);
  if (!end.file) throw new ApiError(502, "Google Drive couldn't finish the file. Please try again.");
  return end.file;
}

export async function cancelDriveUpload(link: string) {
  await fetch(link, { method: "DELETE", cache: "no-store" }).catch(() => {});
}

/** Move a recording to the Drive's bin (Google keeps it there for 30 days) */
export async function binDriveFile(id: string) {
  const res = await call(`/drive/v3/files/${encodeURIComponent(id)}?fields=id`, { method: "PATCH", json: { trashed: true } });
  if (!res.ok && res.status !== 404) await fail("bin", res);
}
