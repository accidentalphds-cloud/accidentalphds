/*
  Browser-side data layer. Same functions the screens always used, now backed by:
  - Better Auth (email/password + Google) for logins
  - the Next.js API (/api/...) on MongoDB, which checks every request
  - Server-Sent Events from Redis for live updates
*/
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();
export const backendConfigured = true; // there's always a real backend now (kept for older screens)

/* ---------------- request helper ---------------- */
export async function api(path, { method = "GET", body, raw, headers, keepalive } = {}) {
  const res = await fetch(path, {
    method,
    keepalive,
    credentials: "same-origin",
    headers: raw ? headers : body !== undefined ? { "Content-Type": "application/json", ...headers } : headers,
    body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined)
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

/* ---------------- live updates (Server-Sent Events) ---------------- */
/** subscribe({ app: id } | { call: id } | { hosts: 1 }, (event) => …) → stop() */
export function subscribe(params, onEvent) {
  const qs = new URLSearchParams(params).toString();
  const es = new EventSource(`/api/stream?${qs}`);
  const handler = (e) => {
    try { onEvent(JSON.parse(e.data), e.type); } catch { /* ignore malformed */ }
  };
  for (const type of ["app", "call", "hosts"]) es.addEventListener(type, handler);
  // after a reconnect, anything sent while disconnected was missed: tell the screen to re-check
  let connected = false;
  es.addEventListener("ready", () => {
    if (connected) onEvent({ type: "resync" }, "ready");
    connected = true;
  });
  return () => es.close();
}

/* ---------------- settings ---------------- */
let configPromise = null;
// a failed check isn't remembered, so the next call asks again; fields are null when unknown
export const getConfig = () =>
  (configPromise ??= api("/api/config").catch(() => {
    configPromise = null;
    return { google: null, recordingsCloud: null };
  }));

/* ---------------- auth state listeners (header, pages) ---------------- */
const listeners = new Set();
let cached; // undefined = unknown, null = logged out, { user, profile }
function emitAuth() {
  cached = undefined;
  listeners.forEach((fn) => fn());
}
export function onAuthChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
async function me() {
  if (cached !== undefined) return cached;
  const data = await api("/api/me");
  cached = data.user ? data : null;
  return cached;
}

export const GUEST_STATUS = {
  new: "Received",
  reviewed: "Under review",
  shortlisted: "Under review",
  invited: "Invited",
  scheduled: "Recording scheduled",
  declined: "Closed"
};

export const PROFILE_FIELDS = ["full_name", "phone", "location", "role", "institution", "field", "profile_link"];

/* ---------------- accounts ---------------- */
const authError = (error, fallback) => new Error(error?.message || fallback);

/** The logged-in account: { id, email, name, role, isHost } or null */
export async function getUser() {
  const d = await me().catch(() => null);
  return d ? { ...d.user, isHost: d.user.role === "host" } : null;
}

export async function guestSignUp({ name, email, password }) {
  const { error } = await authClient.signUp.email({ name: name.trim(), email: email.trim().toLowerCase(), password });
  if (error) {
    throw authError(error, "Couldn't create the account.");
  }
  emitAuth();
  return { needsConfirmation: false };
}

export async function guestSignIn(email, password) {
  const { error } = await authClient.signIn.email({ email: email.trim().toLowerCase(), password });
  if (error) throw authError(error.status === 401 ? { message: "Wrong email or password." } : error, "Couldn't log in.");
  emitAuth();
}

/** Continue with Google; comes back to `returnTo` afterwards */
export async function signInWithGoogle(returnTo = window.location.pathname) {
  const { error } = await authClient.signIn.social({ provider: "google", callbackURL: returnTo });
  if (error) throw authError(error, "Couldn't start Google login.");
}

export async function guestSignOut() {
  await authClient.signOut();
  emitAuth();
}

export async function getMyProfile() {
  const d = await me();
  return d?.profile ?? null;
}

export async function updateMyProfile(patch) {
  const body = {};
  for (const f of PROFILE_FIELDS) if (f in patch) body[f] = patch[f] ?? "";
  const { profile } = await api("/api/me", { method: "PATCH", body });
  if (cached) cached = { ...cached, profile };
  return profile;
}

/* ---------------- applications ---------------- */
/** Turn the guest form's data + parsed CV into the API's shape */
export function toRecord(data, cv) {
  const s = (v) => (v == null ? "" : String(v).trim());
  return {
    name: s(data.name),
    phone: s(data.phone),
    location: s(data.location),
    role: s(data.role),
    institution: s(data.institution),
    field: s(data.field),
    topic: s(data.topic),
    story: s(data.story),
    themes: s(data.themes) ? s(data.themes).split(/\s*,\s*/).filter(Boolean) : [],
    format: s(data.format),
    available_from: s(data.available_from),
    preferred_time: s(data.preferred_time),
    profile_link: s(data.profile_link),
    referral: s(data.referral),
    experience: s(data.experience),
    consent: data.consent === "on" || data.consent === true,
    cv_text: data.cv ? String(data.cv).slice(0, 60000) : "",
    cv_json: cv || null
  };
}

export async function saveApplication(record) {
  const { application } = await api("/api/applications", { method: "POST", body: record });
  emitAuth(); // profile was updated too
  return { id: application.id, where: "database" };
}

/** Guest: change an application already sent. cv: undefined = keep it, null = remove it, else the newly read CV */
export async function editApplication(id, data, cv) {
  const { consent, cv_text, cv_json, ...body } = toRecord(data, cv);
  void consent;
  if (cv !== undefined) body.cv = cv ? { text: cv_text, json: cv_json } : null;
  const { application } = await api(`/api/applications/${id}`, { method: "PUT", body });
  emitAuth(); // the profile may have changed too
  return application;
}

/** Guest: keep the original of the CV just saved. Never throws: the CV's details are already safe. → { application } or { problem } */
export async function sendCvFile(id, file) {
  try {
    if (file.size > 4 * 1024 * 1024) throw new Error("The original file is larger than 4 MB");
    return await api(`/api/applications/${id}/cv?name=${encodeURIComponent(file.name)}`, {
      method: "PUT", raw: file, headers: { "Content-Type": "application/octet-stream" }
    });
  } catch (err) {
    return { problem: `Your CV's details were saved, but the original file wasn't (${err.message}). To add it, upload your CV again.` };
  }
}
export const cvFileUrl = (id) => `/api/applications/${id}/cv`;

/** Parts of an application as people know them, for "Updated: CV, Phone" */
const PART_NAMES = {
  name: "Name", phone: "Phone", location: "Location", role: "Current role", institution: "Institution", field: "Field of research",
  topic: "Topic", story: "Story", themes: "Topics to discuss", format: "Recording format", available_from: "Available from",
  preferred_time: "Preferred time", profile_link: "Profile link", referral: "How they heard about us", experience: "Podcast experience", cv: "CV"
};
export const editedParts = (app) => (app.edited_fields || []).map((f) => PART_NAMES[f] || f).join(", ");
export const hasNewEdit = (app) => Boolean(app.edited_at && app.edit_seen_at !== app.edited_at);

/** The guest's own applications (with unread host messages) */
export async function myApplications() {
  const { applications } = await api("/api/applications");
  return applications;
}

/* ---------------- hosts ---------------- */
export async function currentHost() {
  const u = await getUser();
  return u?.isHost ? { email: u.email, name: u.name } : null;
}

export async function signIn(email, password) {
  await guestSignIn(email, password);
  const u = await getUser();
  if (!u?.isHost) {
    await guestSignOut();
    throw new Error("This account isn't a host account, so it can't open the dashboard.");
  }
  return { email: u.email };
}

export const signOut = guestSignOut;

/** All applications for hosts, with private notes and unread guest messages */
export async function listApplications() {
  const { applications } = await api("/api/applications");
  return applications;
}

export async function updateApplication(id, patch) {
  const body = {};
  if (patch.status) body.status = patch.status;
  if (patch.recording_at !== undefined) body.recording_at = patch.recording_at; // null clears it
  if (patch.read_at) body.read = true;
  if (patch.edit_seen_at) body.edit_seen_at = patch.edit_seen_at;
  if (!Object.keys(body).length) return; // read receipts go through markRead()
  await api(`/api/applications/${id}`, { method: "PATCH", body });
}

export async function saveNotes(id, notes) {
  await api(`/api/applications/${id}/notes`, { method: "PUT", body: { notes } });
}

export async function deleteApplication(id) {
  await api(`/api/applications/${id}`, { method: "DELETE" });
}

/* ---------------- chat ---------------- */
export async function listMessages(appId) {
  const { messages } = await api(`/api/applications/${appId}/messages`);
  return messages;
}

export async function sendMessage(appId, body, replyTo) {
  const text = body.trim();
  if (!text) return;
  await api(`/api/applications/${appId}/messages`, { method: "POST", body: { body: text, reply_to: replyTo || null } });
}

/** emoji null takes your reaction away */
export async function reactToMessage(messageId, emoji) {
  await api(`/api/messages/${messageId}`, { method: "PATCH", body: { action: "react", emoji } });
}

export async function deleteMessage(messageId) {
  await api(`/api/messages/${messageId}`, { method: "DELETE" });
}

/** The hosts' private chat (the server refuses guests) */
export async function listHostMessages() {
  const { messages } = await api("/api/host-chat");
  return messages;
}

export async function sendHostMessage(authorName, body, replyTo, forwardOf) {
  await api("/api/host-chat", { method: "POST", body: { author_name: authorName, body: body.trim(), reply_to: replyTo || null, forward_of: forwardOf || null } });
}

export async function reactToHostMessage(messageId, authorName, emoji) {
  await api(`/api/host-chat/${messageId}`, { method: "PATCH", body: { author_name: authorName, emoji } });
}

export async function deleteHostMessage(messageId) {
  await api(`/api/host-chat/${messageId}`, { method: "DELETE" });
}

export async function proposeDate(appId, isoDate, note) {
  await api(`/api/applications/${appId}/proposals`, { method: "POST", body: { proposed_at: isoDate, note: note || "" } });
}

export async function withdrawProposal(messageId) {
  await api(`/api/messages/${messageId}`, { method: "PATCH", body: { action: "withdraw" } });
}

export async function respondToProposal(messageId, accept) {
  await api(`/api/messages/${messageId}`, { method: "PATCH", body: { action: "respond", accept } });
}

export async function markRead(appId) {
  await api(`/api/applications/${appId}/read`, { method: "POST" });
}

/* ---------------- episode questions ---------------- */
export const isFinalised = (doc) => Boolean(doc?.host_approved_at && doc?.guest_approved_at);

export async function getQuestionDoc(appId) {
  const { doc } = await api(`/api/applications/${appId}/questions`);
  return doc;
}

/** { ok: true, doc } or { conflict: true, doc } */
export async function saveQuestionDoc(appId, html, expectedVersion) {
  try {
    const { doc } = await api(`/api/applications/${appId}/questions`, {
      method: "PUT",
      body: { html: String(html || ""), expected_version: expectedVersion ?? null }
    });
    return { ok: true, doc };
  } catch (err) {
    if (err.status === 409) return { conflict: true, doc: err.data?.doc ?? null };
    throw err;
  }
}

export async function setQuestionApproval(appId, approve, expectedVersion) {
  try {
    const { doc } = await api(`/api/applications/${appId}/questions`, {
      method: "POST",
      body: { approve, expected_version: expectedVersion }
    });
    return { ok: true, doc };
  } catch (err) {
    if (err.status === 409) return { conflict: true, doc: err.data?.doc ?? null };
    throw err;
  }
}

/* ---------------- recording room ---------------- */
/** { app, me: { name, role } } — throws Error("LOGIN") / Error("NOT_ALLOWED") */
export async function getCallInfo(appId) {
  try {
    return await api(`/api/call/${encodeURIComponent(appId)}`);
  } catch (err) {
    if (err.status === 401) throw new Error("LOGIN");
    if (err.status === 404 || err.status === 403) throw new Error("NOT_ALLOWED");
    throw err;
  }
}

export async function sendSignal(appId, msg) {
  // "bye" is sent while the tab closes: keepalive lets it finish after the page is gone
  await api(`/api/call/${encodeURIComponent(appId)}/signal`, { method: "POST", body: msg, keepalive: msg.type === "bye" });
}

/* ---------------- cloud recordings (Google Drive or Cloudflare R2) ---------------- */
export async function startCloudRecording({ application_id, kind, mime, started_at, by_hand }) {
  const { recording } = await api("/api/recordings", { method: "POST", body: { application_id, kind, mime, started_at, by_hand } });
  return recording;
}

/** One recording piece: get a link, send the bytes straight to storage, then tell the server it arrived.
    offset = where in the file this piece starts; retry = an earlier try failed */
export async function uploadRecordingPart(recordingId, partNumber, blob, isLast, offset, retry) {
  const path = `/api/recordings/${recordingId}/parts/${partNumber}`;
  const { url, drive, received, finished } = await api(`${path}${retry ? "?check=1" : ""}`, { method: "POST", body: {} });
  if (drive) {
    const end = offset + blob.size;
    const from = received ?? offset; // part of it may have arrived before the connection broke
    if (from < offset) throw new Error("an earlier piece is missing in Google Drive");
    if (!finished && from < end) {
      const res = await fetch(url, {
        method: "PUT",
        headers: { "Content-Range": `bytes ${from}-${end - 1}/${isLast ? end : "*"}` },
        body: blob.slice(from - offset)
      });
      // 308 = "got it, send the next piece"; 200/201 = the whole file is there
      if (!res.ok && res.status !== 308) throw Object.assign(new Error(`Google Drive refused the piece (${res.status})`), { status: res.status });
      const last = /-(\d+)$/.exec(res.headers.get("range") || "")?.[1];
      if (res.status === 308 && last && Number(last) + 1 < end) throw new Error("Google Drive took only part of the piece");
    }
    return api(path, { method: "PUT", body: { size: blob.size, last: !!isLast } });
  }
  const res = await fetch(url, { method: "PUT", body: blob });
  if (!res.ok) throw Object.assign(new Error(`storage refused the piece (${res.status})`), { status: res.status });
  return api(path, { method: "PUT", body: { size: blob.size, last: !!isLast } });
}

export async function completeCloudRecording(recordingId, durationMs) {
  return api(`/api/recordings/${recordingId}/complete`, { method: "POST", body: { duration_ms: Math.round(durationMs || 0) } });
}

export async function listCloudRecordings(appId) {
  return api(`/api/recordings?application_id=${encodeURIComponent(appId)}`);
}

export async function deleteCloudRecording(recordingId) {
  await api(`/api/recordings/${recordingId}`, { method: "DELETE" });
}

export const cloudRecordingDownloadUrl = (recordingId) => `/api/recordings/${recordingId}`;
