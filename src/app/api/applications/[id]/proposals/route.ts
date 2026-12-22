import { randomUUID } from "node:crypto";
import { readJson, requireHost, route } from "@/lib/api";
import { col, displayName, getApplicationFor, nowIso, type MessageDoc } from "@/lib/data";
import { publish } from "@/lib/realtime";
import { proposalCreateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

/** Hosts: propose a recording date/time (shown to the guest in their own time zone) */
export const POST = route<Ctx>(async (req, ctx) => {
  const user = await requireHost(req);
  const { id } = await ctx.params;
  const app = await getApplicationFor(user, id);
  const { proposed_at, note } = await readJson(req, proposalCreateSchema);
  const msg: MessageDoc = {
    _id: randomUUID(),
    application_id: id,
    created_at: nowIso(),
    author_id: user.id,
    author_name: await displayName(user),
    sender: "host",
    kind: "proposal",
    body: note,
    proposed_at: new Date(proposed_at).toISOString(),
    proposal_status: "pending"
  };
  await col.messages().insertOne(msg);
  // offering a recording date is an invitation
  if (app.status !== "invited" && app.status !== "scheduled") {
    await col.applications().updateOne({ _id: id }, { $set: { status: "invited" } });
    await publish(`app:${id}`, { type: "status", status: "invited" });
  }
  await publish("hosts", { type: "proposal", application_id: id });
  const { _id, author_id, ...rest } = msg;
  void author_id;
  await publish(`app:${id}`, { type: "message", message: { id: _id, ...rest } });
  return Response.json({ message: { id: _id, ...rest } }, { status: 201 });
});
