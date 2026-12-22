import { rateLimit, readJson, requireHost, requireUser, route, forbidden, notFound } from "@/lib/api";
import { col, forViewer, getApplicationFor, nowIso, type ApplicationDoc } from "@/lib/data";
import { publish } from "@/lib/realtime";
import { abortUpload, deleteObject } from "@/lib/r2";
import { r2Enabled } from "@/lib/env";
import { applicationEditSchema, applicationUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const app = await getApplicationFor(user, id);
  return Response.json({ application: forViewer(app, user) });
});

/** The same facts are kept in the guest's profile */
const IN_PROFILE: Record<string, string> = {
  name: "full_name", phone: "phone", location: "location", role: "role", institution: "institution", field: "field", profile_link: "profile_link"
};

/** Guests: change their own application, or add a CV later. Hosts see which parts changed. */
export const PUT = route<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const app = await getApplicationFor(user, id);
  if (app.user_id !== user.id) throw forbidden("Only the guest can change their application");
  await rateLimit(`edit-app:${user.id}`, 30, 3600);
  const { cv, ...fields } = await readJson(req, applicationEditSchema);

  const set: Partial<ApplicationDoc> & Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (JSON.stringify(v ?? null) !== JSON.stringify(app[k as keyof ApplicationDoc] ?? null)) set[k] = v;
  }
  const changed = Object.keys(set);
  if (cv !== undefined && (cv || app.cv_text || app.cv_json)) {
    set.cv_text = cv?.text || null;
    set.cv_json = cv?.json ?? null;
    set.cv_file = null; // the old original no longer matches; the new one is sent right after this
    changed.push("cv");
  }
  if (!changed.length) return Response.json({ application: forViewer(app, user) });

  const unseen = app.edited_at && app.edit_seen_at !== app.edited_at ? app.edited_fields || [] : [];
  set.edited_at = nowIso();
  set.edited_fields = [...new Set([...unseen, ...changed])];
  const saved = await col.applications().findOneAndUpdate({ _id: id, user_id: user.id }, { $set: set }, { returnDocument: "after" });
  if (!saved) throw notFound("Application not found");
  if (changed.includes("cv")) await col.cvFiles().deleteOne({ _id: id });

  const profile = Object.fromEntries(changed.filter((k) => IN_PROFILE[k]).map((k) => [IN_PROFILE[k], set[k]]));
  if (Object.keys(profile).length) await col.profiles().updateOne({ _id: user.id }, { $set: { ...profile, updated_at: nowIso() } });

  await publish("hosts", { type: "application", id, name: saved.name });
  return Response.json({ application: forViewer(saved, user) });
});

/** Hosts: change status / set the recording date / mark as opened */
export const PATCH = route<Ctx>(async (req, ctx) => {
  const user = await requireHost(req);
  const { id } = await ctx.params;
  await getApplicationFor(user, id);
  const patch = await readJson(req, applicationUpdateSchema);
  const set: Record<string, unknown> = {};
  if (patch.status) set.status = patch.status;
  if (patch.recording_at !== undefined) set.recording_at = patch.recording_at && new Date(patch.recording_at).toISOString();
  if (patch.read) set.read_at = nowIso();
  if (patch.edit_seen_at) set.edit_seen_at = patch.edit_seen_at;
  const app = await col.applications().findOneAndUpdate(
    { _id: id, ...(patch.read ? { read_at: null } : {}) },
    { $set: set },
    { returnDocument: "after" }
  );
  if (patch.status) await publish(`app:${id}`, { type: "status", status: patch.status });
  if (patch.recording_at !== undefined) {
    // the hosts' date replaces any proposal still waiting for an answer
    const { modifiedCount } = await col.messages().updateMany(
      { application_id: id, kind: "proposal", proposal_status: "pending" },
      { $set: { proposal_status: "withdrawn" } }
    );
    if (modifiedCount) await publish(`app:${id}`, { type: "proposal", status: "withdrawn" });
    await publish(`app:${id}`, { type: "scheduled", recording_at: set.recording_at });
    await publish("hosts", { type: "scheduled", application_id: id });
  }
  return Response.json({ application: app ? forViewer(app, user) : null });
});

/** Hosts: delete an application with its messages, questions, notes and recordings */
export const DELETE = route<Ctx>(async (req, ctx) => {
  const user = await requireHost(req);
  const { id } = await ctx.params;
  await getApplicationFor(user, id);
  const recordings = await col.recordings().find({ application_id: id }).toArray();
  if (r2Enabled) {
    for (const r of recordings) {
      if (r.status === "complete") await deleteObject(r.key).catch(() => {});
      else await abortUpload(r.key, r.upload_id);
    }
  }
  await Promise.all([
    col.applications().deleteOne({ _id: id }),
    col.cvFiles().deleteOne({ _id: id }),
    col.messages().deleteMany({ application_id: id }),
    col.hostMessages().updateMany({ "forwarded.application_id": id }, { $set: { "forwarded.body": null } }),
    col.questions().deleteOne({ _id: id }),
    col.notes().deleteOne({ _id: id }),
    col.recordings().deleteMany({ application_id: id })
  ]);
  await publish(`app:${id}`, { type: "deleted" });
  return Response.json({ ok: true });
});
