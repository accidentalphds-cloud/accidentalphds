/*
  Seed the database for development.
    npm run seed          add/refresh content and demo accounts (safe to run again)
    npm run seed:reset    wipe app data first, then seed
  Needs the Docker services running (npm run services:up) and .env.local.
*/
import { randomUUID } from "node:crypto";
import { authCore } from "../src/lib/auth-config";
import { db, ensureIndexes, mongoClient } from "../src/lib/mongo";
import { redis } from "../src/lib/redis";
import { env, r2Enabled } from "../src/lib/env";
import { abortUpload, deleteObject, ensureBucket, setBucketCors } from "../src/lib/r2";
import { EPISODES, HOSTS, INSIGHTS } from "../src/content/seed-data";

const reset = process.argv.includes("--reset");
const HOST_PASSWORD = process.env.SEED_HOST_PASSWORD || "change-me-host-2026";
const GUEST = { email: "maya.chen@example.com", password: process.env.SEED_GUEST_PASSWORD || "demo-guest-2026", name: "Maya Chen" };

const now = () => new Date().toISOString();
const daysFromNow = (d: number, h = 15, m = 30) => {
  const t = new Date();
  t.setUTCDate(t.getUTCDate() + d);
  t.setUTCHours(h, m, 0, 0);
  return t.toISOString();
};

async function ensureUser(email: string, password: string, name: string) {
  const existing = await db.collection("user").findOne({ email });
  if (existing) return { id: String(existing._id), created: false };
  const res = await authCore.api.signUpEmail({ body: { email, password, name } });
  return { id: res.user.id, created: true };
}

async function main() {
  console.log(`Seeding ${env.MONGODB_DB} …`);
  if (reset) {
    // recording files in storage go too, so nothing is left orphaned
    if (r2Enabled) {
      for (const r of await db.collection("recordings").find({}, { projection: { key: 1, upload_id: 1, status: 1 } }).toArray()) {
        await (r.status === "complete" ? deleteObject(r.key) : abortUpload(r.key, r.upload_id)).catch(() => {});
      }
    }
    for (const c of ["profiles", "applications", "notes", "messages", "question_docs", "recordings", "episodes", "insights", "hosts", "user", "account", "session", "verification"]) {
      await db.collection(c).deleteMany({});
    }
    // sessions, rate limits and live-update state (a local dev database used only by this app)
    await redis.flushdb();
    console.log("  wiped existing data");
  }
  await ensureIndexes();

  /* ---- content ---- */
  for (const e of EPISODES) await db.collection("episodes").updateOne({ number: e.number }, { $set: e }, { upsert: true });
  await db.collection("insights").deleteMany({});
  await db.collection("insights").insertMany(INSIGHTS.map((i, order) => ({ ...i, order })));
  console.log(`  content: ${EPISODES.length} episodes, ${INSIGHTS.length} insights`);

  /* ---- hosts: first three HOST_EMAILS map to Basil, Alok, Kartik ---- */
  if (env.HOST_EMAILS.length < HOSTS.length) {
    throw new Error(`HOST_EMAILS needs ${HOSTS.length} emails (one per host) in .env.local`);
  }
  for (const [i, h] of HOSTS.entries()) {
    const email = env.HOST_EMAILS[i];
    await db.collection("hosts").updateOne({ email }, { $set: { ...h, email } }, { upsert: true });
    const u = await ensureUser(email, HOST_PASSWORD, h.name);
    await db.collection("user").updateOne({ email }, { $set: { role: "host" } });
    await db.collection("profiles").updateOne(
      { _id: u.id as never },
      { $setOnInsert: { email, full_name: h.name, phone: null, location: h.location, role: null, institution: null, field: null, profile_link: null, created_at: now(), updated_at: now() } },
      { upsert: true }
    );
    console.log(`  host ${h.display_name.padEnd(7)} ${email}${u.created ? "  (account created)" : ""}`);
  }

  /* ---- demo guest with an application, chat and draft questions ---- */
  const g = await ensureUser(GUEST.email, GUEST.password, GUEST.name);
  await db.collection("profiles").updateOne(
    { _id: g.id as never },
    { $set: { email: GUEST.email, full_name: GUEST.name, phone: null, location: "Townsville, Australia", role: "PhD student", institution: "James Cook University", field: "Marine ecology", profile_link: null, updated_at: now() }, $setOnInsert: { created_at: now() } },
    { upsert: true }
  );
  const existingApp = await db.collection("applications").findOne({ user_id: g.id });
  if (!existingApp) {
    const appId = randomUUID();
    const applied = daysFromNow(-6, 9, 12);
    await db.collection("applications").insertOne({
      _id: appId as never, user_id: g.id, created_at: applied,
      name: GUEST.name, email: GUEST.email, phone: null, location: "Townsville, Australia", role: "PhD student",
      institution: "James Cook University", field: "Marine ecology",
      topic: "What doing fieldwork on coral reefs taught me about patience, failure and planning a PhD.",
      story: "I wanted to be a vet. A summer volunteering on a reef survey boat changed everything.",
      themes: ["Research life", "Science communication"], format: "Remote", available_from: null,
      preferred_time: "Weekday mornings", profile_link: null, referral: "Instagram", experience: "No",
      cv_text: null, cv_json: null, status: "invited", recording_at: null,
      read_at: daysFromNow(-5), host_last_read_at: daysFromNow(-1), guest_last_read_at: daysFromNow(-1)
    });
    const hostNames = HOSTS.map((h) => h.display_name);
    const hostUser = await db.collection("user").findOne({ email: env.HOST_EMAILS[1] });
    const msgs = [
      { sender: "guest", author: GUEST.name, author_id: g.id, at: daysFromNow(-5, 10, 2), body: "Hi! Thanks for having a look at my application 🐠 I'm usually free on weekday mornings (Australian time)." },
      { sender: "host", author: hostNames[1], author_id: String(hostUser?._id), at: daysFromNow(-4, 8, 40), body: "Hi Maya, welcome! We loved your reef story. We'll share draft questions here this week." },
      { sender: "guest", author: GUEST.name, author_id: g.id, at: daysFromNow(-4, 9, 5), body: "Sounds great, looking forward to it!" }
    ];
    await db.collection("messages").insertMany(msgs.map((m) => ({
      _id: randomUUID() as never, application_id: appId, created_at: m.at, author_id: m.author_id, author_name: m.author,
      sender: m.sender, kind: "text", body: m.body, proposed_at: null, proposal_status: null
    })));
    await db.collection("messages").insertOne({
      _id: randomUUID() as never, application_id: appId, created_at: daysFromNow(-1, 11, 0), author_id: String(hostUser?._id),
      author_name: hostNames[1], sender: "host", kind: "proposal", body: "45 minutes on Zoom", proposed_at: daysFromNow(7, 22, 0), proposal_status: "pending"
    });
    await db.collection("question_docs").insertOne({
      _id: appId as never,
      content_html: "<h1>Episode questions: Maya</h1><h2>1. Introduction</h2><ol><li><p>Could you introduce yourself and your research in a few sentences?</p></li><li><p>Our trademark question: are you an accidental PhD?</p></li></ol><h2>2. The research</h2><ol><li><p>What does a day of reef fieldwork actually look like?</p></li></ol>",
      version: 1, updated_at: daysFromNow(-2), updated_by_name: hostNames[1], updated_by_role: "host",
      host_approved_at: null, host_approved_by: null, guest_approved_at: null
    });
    console.log(`  demo guest ${GUEST.email} with an application, chat and draft questions`);
  } else {
    console.log(`  demo guest ${GUEST.email} already has an application`);
  }

  if (r2Enabled) {
    await ensureBucket();
    // browsers upload recording pieces straight to storage, so the bucket must allow this site
    await setBucketCors([new URL(env.BETTER_AUTH_URL).origin]).catch((err) =>
      console.warn(`  couldn't set the bucket's CORS rule (${err.message}); run npm run storage:cors`)
    );
    console.log(`  recording storage bucket "${env.R2_BUCKET}" ready`);
  }

  console.log("\nDone. Development logins:");
  console.log(`  hosts: ${env.HOST_EMAILS.slice(0, 3).join(", ")}  password: ${HOST_PASSWORD}`);
  console.log(`  guest: ${GUEST.email}  password: ${GUEST.password}`);
}

main()
  .catch((err) => {
    console.error("\nSeed failed:", err?.message || err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await redis.quit().catch(() => {});
    await mongoClient.close().catch(() => {});
  });
