import { readJson, requireHost, requireUser, route } from "@/lib/api";
import { col, forViewer, getApplicationFor, nowIso } from "@/lib/data";
import { publish } from "@/lib/realtime";
import { abortUpload, deleteObject } from "@/lib/r2";
import { r2Enabled } from "@/lib/env";
import { applicationUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const app = await getApplicationFor(user, id);
  return Response.json({ application: forViewer(app, user) });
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
    col.messages().deleteMany({ application_id: id }),
    col.hostMessages().updateMany({ "forwarded.application_id": id }, { $set: { "forwarded.body": null } }),
    col.questions().deleteOne({ _id: id }),
    col.notes().deleteOne({ _id: id }),
    col.recordings().deleteMany({ application_id: id })
  ]);
  await publish(`app:${id}`, { type: "deleted" });
  return Response.json({ ok: true });
});
