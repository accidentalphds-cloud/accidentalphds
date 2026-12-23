import { z } from "zod";
import { TOPICS } from "@/content/site";

/*
  Every input the API accepts is described here. The server parses requests with these schemas,
  so anything malformed, too long, or unexpected is rejected with a clear 400 error.
*/

export const ROLES = [
  "PhD student", "PhD graduate", "Postdoctoral researcher", "Faculty / Professor",
  "Industry researcher", "Left academia", "Considering a PhD", "Other"
] as const;
export const THEMES = [
  "Research life", "Mental health", "Careers", "Funding",
  "Writing & publishing", "Leaving academia", "Science communication"
] as const;
export const FORMATS = ["Remote", "In person", "Either"] as const;
export const TIMES = ["Weekday mornings", "Weekday afternoons", "Weekday evenings", "Weekends"] as const;
export const REFERRALS = ["YouTube", "Instagram", "LinkedIn", "A friend or colleague", "One of the hosts", "Other"] as const;
export const STATUSES = ["new", "reviewed", "shortlisted", "invited", "scheduled", "declined"] as const;

/** Trimmed text with a max length; empty becomes null */
const text = (max: number) =>
  z.string().trim().max(max, `Must be at most ${max} characters`).transform((s) => (s === "" ? null : s));
const optionalText = (max: number) => text(max).nullish().transform((v) => v ?? null);
const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.union([z.enum(values), z.literal(""), z.null()]).optional().transform((v) => (v ? v : null));

const httpUrl = z
  .union([
    z.literal(""),
    z.url({ protocol: /^https?$/, message: "Must be a web address starting with http:// or https://" }).max(500)
  ])
  .nullish()
  .transform((v) => (v ? v : null));

const phone = z
  .union([z.literal(""), z.string().trim().max(60).regex(/^[+()\d\s.-]{6,}$/, "Doesn't look like a phone number")])
  .nullish()
  .transform((v) => (v ? v : null));

/* ---------- profile ---------- */
export const profileUpdateSchema = z
  .object({
    full_name: z.string().trim().min(1, "Please enter your name").max(200).optional(),
    phone,
    location: optionalText(200),
    role: optionalEnum(ROLES),
    institution: optionalText(300),
    field: optionalText(300),
    profile_link: httpUrl
  })
  .strict();

/* ---------- CV details (read in the browser; the original file is saved separately) ---------- */
const cvJson = z
  .looseObject({
    name: z.string().max(300).optional(),
    headline: z.array(z.string().max(500)).max(10).optional(),
    contact: z.looseObject({}).optional(),
    sections: z.array(z.looseObject({ title: z.string().max(200), kind: z.string().max(20) })).max(40).optional()
  })
  .refine((v) => JSON.stringify(v).length <= 250_000, "CV details are too large");

/* ---------- application ---------- */
export const applicationCreateSchema = z
  .object({
    name: z.string().trim().min(1, "Please enter your full name").max(200),
    phone,
    location: optionalText(200),
    role: z.enum(ROLES, { message: "Please choose your current role" }),
    institution: optionalText(300),
    field: z.string().trim().min(1, "Please enter your field of research").max(300),
    topic: z.string().trim().min(1, "Please tell us what you'd like to talk about").max(5000),
    story: optionalText(5000),
    themes: z.array(z.enum(THEMES)).max(THEMES.length).default([]),
    format: z.enum(FORMATS, { message: "Please choose a recording format" }),
    available_from: z
      .union([z.literal(""), z.iso.date({ message: "Not a valid date" })])
      .nullish()
      .transform((v) => (v ? v : null)),
    preferred_time: optionalEnum(TIMES),
    profile_link: httpUrl,
    referral: optionalEnum(REFERRALS),
    experience: optionalEnum(["Yes", "No"] as const),
    consent: z.literal(true, { message: "Please tick the consent box" }),
    cv_text: optionalText(60_000),
    cv_json: cvJson.nullish().transform((v) => v ?? null)
  })
  .strict();

/** Guest: change an application already sent. cv: left out = keep it, null = remove it */
export const applicationEditSchema = applicationCreateSchema
  .omit({ consent: true, cv_text: true, cv_json: true })
  .extend({ cv: z.object({ text: z.string().trim().max(60_000), json: cvJson }).strict().nullable().optional() })
  .strict();

/* ---------- host review ---------- */
export const applicationUpdateSchema = z
  .object({
    status: z.enum(STATUSES).optional(),
    read: z.literal(true).optional(), // mark as opened
    edit_seen_at: z.iso.datetime().optional(), // the guest's change (its edited_at) that was looked at
    recording_at: z.iso.datetime({ offset: true, message: "Not a valid date and time" }).nullable().optional() // null clears it
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, "Nothing to update");

export const notesSchema = z.object({ notes: z.string().max(10_000).nullable() }).strict();

/* ---------- chat ---------- */
export const messageCreateSchema = z
  .object({
    body: z.string().trim().min(1, "Message is empty").max(4000, "Message is too long (max 4000 characters)"),
    reply_to: z.string().min(1).max(64).nullish() // id of the message being answered
  })
  .strict();

export const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const; // same list as the chat menu
const reaction = z.enum(REACTIONS).nullable(); // null takes the reaction away
const hostName = z.string().trim().min(1, "Please write your name").max(60);
export const hostReactionSchema = z.object({ emoji: reaction, author_name: hostName }).strict();

export const hostMessageSchema = messageCreateSchema
  .extend({
    author_name: hostName,
    body: z.string().trim().max(4000, "Message is too long (max 4000 characters)"), // may be empty when forwarding
    forward_of: z.string().min(1).max(64).nullish() // id of a guest-chat message
  })
  .strict()
  .refine((v) => v.body || v.forward_of, { message: "Message is empty", path: ["body"] });

export const proposalCreateSchema = z
  .object({
    proposed_at: z.iso
      .datetime({ offset: true, message: "Not a valid date and time" })
      .refine((v) => new Date(v).getTime() > Date.now() - 60_000, "That time is in the past"),
    note: z.string().trim().max(300).optional().transform((v) => (v ? v : null))
  })
  .strict();

export const messageActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("withdraw") }).strict(), // host
  z.object({ action: z.literal("respond"), accept: z.boolean() }).strict(), // guest
  z.object({ action: z.literal("react"), emoji: reaction }).strict() // either side, on a text message
]);

/* ---------- questions document ---------- */
export const questionsSaveSchema = z
  .object({
    html: z.string().max(200_000, "The document is too long"),
    expected_version: z.number().int().nonnegative().nullable()
  })
  .strict();

export const questionsApproveSchema = z
  .object({ approve: z.boolean(), expected_version: z.number().int().positive() })
  .strict();

/* ---------- call signalling ---------- */
const SIGNAL_TYPES = ["hello", "here", "state", "desc", "ice", "bye", "who", "present", "rec", "q", "knock", "admit", "deny", "view", "remove"] as const;
export const signalSchema = z
  .looseObject({
    type: z.enum(SIGNAL_TYPES),
    from: z.string().min(8).max(64),
    to: z.string().min(8).max(64).optional()
  })
  .refine((v) => JSON.stringify(v).length <= 64_000, "Signal message too large");
export const HOST_ONLY_SIGNALS = new Set(["rec", "q", "admit", "deny", "view", "remove"]);
/** what a guest may send from the waiting room, before a host lets them in */
export const WAITING_ROOM_SIGNALS = new Set(["knock", "who", "bye"]);

/* ---------- recordings ---------- */
export const recordingCreateSchema = z
  .object({
    application_id: z.string().min(1).max(64),
    kind: z.enum(["main", "backup"]),
    mime: z.string().regex(/^video\/(webm|mp4)(;[\w=.,-]+)*$/i, "Unsupported recording format").max(100),
    started_at: z.number().int().positive(),
    by_hand: z.boolean().optional() // "Save to Drive" on a copy kept on this computer
  })
  .strict();

export const recordingCompleteSchema = z
  .object({ duration_ms: z.number().int().nonnegative().max(12 * 3600 * 1000) })
  .strict();

export const PART_SIZE = 5 * 1024 * 1024; // every upload part except the last is exactly this size (R2 requires equal parts)

/** The browser reports a piece it uploaded to storage. Every piece except the last is exactly PART_SIZE. */
export const partReportSchema = z
  .object({ size: z.number().int().min(1).max(PART_SIZE), last: z.boolean().default(false) })
  .strict()
  .refine((p) => p.last || p.size === PART_SIZE, { message: `Pieces must be exactly ${PART_SIZE} bytes except the last`, path: ["size"] });

/* ---------- Insights articles (hosts) ---------- */
/** A YouTube link (or nothing) → the video's id */
const youtubeVideo = z.string().trim().max(300).nullish().transform((v, ctx) => {
  if (!v) return null;
  const id = v.match(/^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|embed\/)|youtu\.be\/)([\w-]{11})(?![\w-])/)?.[1];
  if (!id) ctx.addIssue({ code: "custom", message: "That doesn't look like a YouTube video link" });
  return id ?? null;
});
const articleFields = {
  title: z.string().trim().min(5, "Please give the article a title").max(120, "The title can be at most 120 characters"),
  topic: z.enum(TOPICS),
  summary: z.string().trim().min(20, "Please write a short summary (at least 20 characters)").max(220, "The summary can be at most 220 characters"),
  body: z.string().trim().min(100, "The article is too short").max(30_000, "The article is too long"),
  video: youtubeVideo
};
export const articleCreateSchema = z.object(articleFields).strict();
/** `seen` is the updated_at the host was editing, so two hosts can't silently overwrite each other */
export const articleUpdateSchema = z
  .object({ ...articleFields, status: z.enum(["draft", "published"]), seen: z.string().max(40) })
  .strict();

/* ---------- newsletter ---------- */
export const subscribeSchema = z
  .object({
    email: z.string().trim().toLowerCase().max(254).pipe(z.email("Please enter a valid email address")),
    website: z.string().max(500).optional() // hidden from people; only bots fill it in
  })
  .strict();
export const unsubscribeSchema = z.object({ token: z.uuid() }).strict();
export const removeSubscriberSchema = z.object({ email: z.string().max(254) }).strict();

/* ---------- questions from listeners ---------- */
export const askSchema = z
  .object({
    question: z.string().trim().min(10, "Please write a slightly longer question").max(1000, "Please keep your question under 1,000 characters"),
    name: z.string().trim().max(60).default(""),
    email: z.union([z.literal(""), z.string().trim().toLowerCase().max(254).pipe(z.email("Please enter a valid email address, or leave it empty"))], "Please enter a valid email address, or leave it empty").default(""),
    website: z.string().max(500).optional() // hidden from people; only bots fill it in
  })
  .strict();
export const askStatusSchema = z.object({ status: z.enum(["new", "planned", "answered"]) }).strict();

/* ---------- publishing schedule (hosts) ---------- */
const isoDay = z.iso.date("Please choose a date");
export const scheduleSchema = z.union([
  z.object({ every: z.null() }).strict(), // no public promise
  z.object({ every: z.enum(["week", "two-weeks", "month"]), anchor: isoDay }).strict()
]);
export const episodeUpdateSchema = z
  .object({ releaseDate: z.union([z.literal(""), isoDay]), youtube: youtubeVideo })
  .strict();
