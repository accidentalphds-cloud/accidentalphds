import "server-only";
import type { Binary } from "mongodb";
import { db } from "./mongo";
import { forbidden, notFound } from "./api";
import type { SessionUser } from "./auth";

/*
  MongoDB collections (field names match what the browser code uses):
    profiles        _id = user id
    applications    _id = uuid, user_id = owner
    notes           _id = application id   (hosts only; never sent to guests)
    messages        _id = uuid, application_id
    host_messages   _id = uuid             (hosts only; never sent to guests)
    question_docs   _id = application id
    recordings      _id = uuid, application_id
    cv_files        _id = application id   (the original CV; opened through /api/applications/[id]/cv)
    episodes, insights, hosts   site content (seeded)
    articles        _id = web address (slug); status "draft" (hosts only) or "published"
    subscribers     _id = email address of a newsletter subscriber; token = their unsubscribe link
    settings        key = "schedule" (publishing rhythm) or "article-drafts" (first drafts were added)
*/

export interface ProfileDoc {
  _id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  location: string | null;
  role: string | null;
  institution: string | null;
  field: string | null;
  profile_link: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApplicationDoc {
  _id: string;
  user_id: string;
  created_at: string;
  name: string;
  email: string;
  phone: string | null;
  location: string | null;
  role: string;
  institution: string | null;
  field: string;
  topic: string;
  story: string | null;
  themes: string[];
  format: string;
  available_from: string | null;
  preferred_time: string | null;
  profile_link: string | null;
  referral: string | null;
  experience: string | null;
  cv_text: string | null;
  cv_json: Record<string, unknown> | null;
  cv_file?: { name: string; type: string; size: number } | null; // the original is in cv_files
  status: "new" | "reviewed" | "shortlisted" | "invited" | "scheduled" | "declined";
  recording_at: string | null;
  read_at: string | null;
  edited_at?: string | null; // the guest's latest change after applying
  edited_fields?: string[]; // what changed since the hosts last looked
  edit_seen_at?: string | null; // the edited_at the hosts have looked at
  host_last_read_at: string | null;
  guest_last_read_at: string | null;
}

/** The message being answered, as it was quoted (body is null once the original is deleted) */
export interface ReplyRef {
  id: string;
  author_name: string;
  body: string | null;
}

/** One per person: "host" or "guest" in guest chats, the typed name in the hosts chat */
export interface Reaction {
  by: string;
  emoji: string;
}

/** Quote for a reply; null when the original is missing or deleted */
export const quoteOf = (m: { _id: string; author_name: string; body: string | null; deleted_at?: string | null } | null): ReplyRef | null =>
  m && !m.deleted_at ? { id: m._id, author_name: m.author_name, body: (m.body || "").slice(0, 200) } : null;

export interface MessageDoc {
  _id: string;
  application_id: string;
  created_at: string;
  author_id: string;
  author_name: string;
  sender: "host" | "guest";
  kind: "text" | "proposal";
  body: string | null;
  proposed_at: string | null;
  proposal_status: "pending" | "accepted" | "declined" | null; // withdrawn ones are deleted
  reply_to?: ReplyRef | null;
  reactions?: Reaction[];
  deleted_at?: string | null; // text erased, a "deleted" note stays in the chat
}

/** A guest-chat message forwarded to the hosts (body is null once the original is deleted) */
export interface ForwardedRef {
  id: string;
  application_id: string;
  guest_name: string; // whose chat it came from
  author_name: string;
  body: string | null;
}

export interface HostMessageDoc {
  _id: string;
  created_at: string;
  author_id: string;
  author_name: string; // typed by the host
  body: string;
  forwarded?: ForwardedRef | null;
  reply_to?: ReplyRef | null;
  reactions?: Reaction[];
  deleted_at?: string | null;
}

export interface QuestionDoc {
  _id: string;
  content_html: string;
  version: number;
  updated_at: string;
  updated_by_name: string | null;
  updated_by_role: "host" | "guest" | null;
  host_approved_at: string | null;
  host_approved_by: string | null;
  guest_approved_at: string | null;
}

export interface RecordingDoc {
  _id: string;
  application_id: string;
  kind: "main" | "backup";
  mime: string;
  storage?: "r2" | "drive"; // missing = r2 (older recordings)
  key: string; // R2: file path · Drive: file id, once finished
  upload_id: string; // R2: upload id · Drive: upload link
  link?: string | null; // Drive: the page where the file opens
  parts: { PartNumber: number; size: number }[]; // pieces the browser reported; storage is checked when joining
  bytes: number;
  status: "uploading" | "complete" | "failed";
  started_at: string;
  updated_at: string; // last time a piece arrived
  completed_at: string | null;
  duration_ms: number | null;
  recorded_by: { id: string; name: string };
}

export interface CvFileDoc {
  _id: string;
  name: string;
  type: string;
  size: number;
  data: Binary;
  created_at: string;
}

export const col = {
  profiles: () => db.collection<ProfileDoc>("profiles"),
  applications: () => db.collection<ApplicationDoc>("applications"),
  notes: () => db.collection<{ _id: string; notes: string | null; updated_at: string }>("notes"),
  messages: () => db.collection<MessageDoc>("messages"),
  hostMessages: () => db.collection<HostMessageDoc>("host_messages"),
  questions: () => db.collection<QuestionDoc>("question_docs"),
  recordings: () => db.collection<RecordingDoc>("recordings"),
  cvFiles: () => db.collection<CvFileDoc>("cv_files"),
  hosts: () => db.collection<{ _id: string; email: string; name: string; display_name: string; role: string; location: string; bio: string; photo: string; order: number }>("hosts")
};

export const nowIso = () => new Date().toISOString();

/** The host's first name as shown in chat (from the hosts list, else from their account name) */
export async function displayName(user: SessionUser): Promise<string> {
  if (user.role === "host") {
    const h = await col.hosts().findOne({ email: user.email.toLowerCase() }, { projection: { display_name: 1 } });
    if (h?.display_name) return h.display_name;
  }
  const p = await col.profiles().findOne({ _id: user.id }, { projection: { full_name: 1 } });
  return p?.full_name || user.name || (user.role === "host" ? "Host" : "Guest");
}

/** Make sure a profile exists for this user (created on first use) */
export async function ensureProfile(user: SessionUser): Promise<ProfileDoc> {
  const now = nowIso();
  const res = await col.profiles().findOneAndUpdate(
    { _id: user.id },
    {
      $setOnInsert: {
        email: user.email.toLowerCase(), full_name: user.name || null, phone: null, location: null, role: null,
        institution: null, field: null, profile_link: null, created_at: now, updated_at: now
      }
    },
    { upsert: true, returnDocument: "after" }
  );
  return res!;
}

/**
 * The application, if this user may see it: hosts see all; guests only their own.
 * Anything else is reported as "not found" so guests can't probe other people's ids.
 */
export async function getApplicationFor(user: SessionUser, id: string): Promise<ApplicationDoc> {
  const app = await col.applications().findOne({ _id: id });
  if (!app || (user.role !== "host" && app.user_id !== user.id)) throw notFound("Application not found");
  return app;
}

/** Fields a guest may see about their own application (hosts see everything) */
export function forViewer(app: ApplicationDoc, user: SessionUser) {
  const { _id, ...rest } = app;
  return { id: _id, ...rest };
}

export function assertHost(user: SessionUser) {
  if (user.role !== "host") throw forbidden("Only hosts can do this");
}

interface ConversationMeta {
  unread: number;
  last: unknown;
  proposed_at: string | null; // newest recording time still waiting for the guest's answer
}

/** Unread counts, last message and open proposal for a list of applications */
export async function conversationMeta(appIds: string[], fromSender: "host" | "guest", lastReadKey: "host_last_read_at" | "guest_last_read_at", apps: ApplicationDoc[]) {
  if (!appIds.length) return new Map<string, ConversationMeta>();
  const msgs = await col.messages()
    .find({ application_id: { $in: appIds } }, { projection: { application_id: 1, sender: 1, created_at: 1, kind: 1, body: 1, author_name: 1, deleted_at: 1, proposed_at: 1, proposal_status: 1 } })
    .sort({ created_at: 1 })
    .toArray();
  const byApp = new Map(apps.map((a) => [a._id, a]));
  const meta = new Map<string, ConversationMeta>();
  for (const id of appIds) meta.set(id, { unread: 0, last: null, proposed_at: null });
  for (const m of msgs) {
    const entry = meta.get(m.application_id)!;
    const since = byApp.get(m.application_id)?.[lastReadKey];
    if (m.sender === fromSender && !m.deleted_at && (!since || m.created_at > since)) entry.unread += 1;
    if (m.kind === "proposal" && m.proposal_status === "pending") entry.proposed_at = m.proposed_at;
    entry.last = {
      body: m.deleted_at ? "Message deleted" : m.kind === "proposal" ? "📅 Proposed a recording time" : (m.body || "").slice(0, 140),
      sender: m.sender,
      author_name: m.author_name,
      created_at: m.created_at
    };
  }
  return meta;
}
