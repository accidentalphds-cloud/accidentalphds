import { randomUUID } from "node:crypto";
import { rateLimit, readJson, requireUser, route } from "@/lib/api";
import { col, conversationMeta, ensureProfile, forViewer, nowIso, type ApplicationDoc } from "@/lib/data";
import { publish } from "@/lib/realtime";
import { applicationCreateSchema } from "@/lib/validation";

/**
 * Guests: their own applications (+ unread host messages).
 * Hosts: every application (+ private notes + unread guest messages).
 */
export const GET = route(async (req) => {
  const user = await requireUser(req);
  const isHost = user.role === "host";
  const filter = isHost ? {} : { user_id: user.id };
  const apps = await col.applications().find(filter).sort({ created_at: -1 }).limit(500).toArray();
  const ids = apps.map((a) => a._id);
  const meta = await conversationMeta(ids, isHost ? "guest" : "host", isHost ? "host_last_read_at" : "guest_last_read_at", apps);
  const notes = isHost ? new Map((await col.notes().find({ _id: { $in: ids } }).toArray()).map((n) => [n._id, n.notes])) : null;
  return Response.json({
    applications: apps.map((a) => ({
      ...forViewer(a, user),
      ...meta.get(a._id),
      ...(isHost ? { host_notes: notes!.get(a._id) ?? null } : {})
    }))
  });
});

/** Apply as a guest (logged in). Also keeps the profile up to date. */
export const POST = route(async (req) => {
  const user = await requireUser(req);
  await rateLimit(`apply:${user.id}`, 5, 3600);
  const input = await readJson(req, applicationCreateSchema);
  await ensureProfile(user);

  const now = nowIso();
  const { consent, ...fields } = input;
  void consent;
  const app: ApplicationDoc = {
    _id: randomUUID(),
    user_id: user.id,
    created_at: now,
    ...fields,
    email: user.email.toLowerCase(), // always the account's email
    status: "new",
    recording_at: null,
    read_at: null,
    host_last_read_at: null,
    guest_last_read_at: null
  };
  await col.applications().insertOne(app);

  await col.profiles().updateOne(
    { _id: user.id },
    {
      $set: {
        full_name: fields.name, phone: fields.phone, location: fields.location, role: fields.role,
        institution: fields.institution, field: fields.field, profile_link: fields.profile_link, updated_at: now
      }
    }
  );

  await publish("hosts", { type: "application", id: app._id, name: app.name });
  return Response.json({ application: forViewer(app, user) }, { status: 201 });
});
