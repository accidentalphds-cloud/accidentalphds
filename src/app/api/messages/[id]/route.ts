import { ApiError, notFound, rateLimit, readJson, requireUser, route } from "@/lib/api";
import { col, getApplicationFor, nowIso } from "@/lib/data";
import { publish } from "@/lib/realtime";
import { messageActionSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Reactions: { action: "react", emoji } on a text message (one per side; emoji null removes it)
 * Recording-time proposals:
 *  - host:  { action: "withdraw" }  → the proposal disappears from the chat
 *  - guest: { action: "respond", accept }  → accepting confirms the date and marks the application "scheduled"
 */
export const PATCH = route<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const input = await readJson(req, messageActionSchema);
  const msg = await col.messages().findOne({ _id: id });

  if (input.action === "react") {
    if (!msg || msg.kind !== "text" || msg.deleted_at) throw notFound("Message not found");
    const chat = await getApplicationFor(user, msg.application_id);
    await rateLimit(`react:${user.id}`, 60, 60);
    await col.messages().updateOne({ _id: id }, { $pull: { reactions: { by: user.role } } });
    if (input.emoji) await col.messages().updateOne({ _id: id, deleted_at: null }, { $push: { reactions: { by: user.role, emoji: input.emoji } } });
    await publish(`app:${chat._id}`, { type: "message-updated", id });
    return Response.json({ ok: true });
  }

  if (!msg || msg.kind !== "proposal") throw notFound("Proposal not found");
  const app = await getApplicationFor(user, msg.application_id);

  if (input.action === "withdraw") {
    if (user.role !== "host") throw new ApiError(403, "Only hosts can withdraw a proposal");
  } else if (user.role !== "guest" || app.user_id !== user.id) {
    throw new ApiError(403, "Only the guest can answer a proposal");
  }

  const newStatus = input.action === "withdraw" ? "withdrawn" : input.accept ? "accepted" : "declined";
  // only a still-open proposal can change (two clicks at once can't both win)
  const open = { _id: id, proposal_status: "pending" as const };
  const updated = newStatus === "withdrawn"
    ? await col.messages().findOneAndDelete(open)
    : await col.messages().findOneAndUpdate(open, { $set: { proposal_status: newStatus } }, { returnDocument: "after" });
  if (!updated) throw new ApiError(409, "This proposal is no longer open.");

  if (newStatus === "accepted") {
    // a date is agreed: the other suggestions disappear
    await col.messages().deleteMany({ application_id: app._id, kind: "proposal", proposal_status: "pending" });
    await col.applications().updateOne({ _id: app._id }, { $set: { recording_at: msg.proposed_at, status: "scheduled" } });
    await publish(`app:${app._id}`, { type: "scheduled", recording_at: msg.proposed_at });
    await publish("hosts", { type: "scheduled", application_id: app._id });
  }
  await publish(`app:${app._id}`, { type: "proposal", id, status: newStatus });
  await publish("hosts", { type: "proposal", application_id: app._id }); // the admin list shows open proposals
  return Response.json({ ok: true, status: newStatus });
});

/**
 * Delete a text message for everyone. Guests can delete their own; hosts can delete anything the hosts wrote.
 * The text is erased, also where it was quoted or forwarded; a "deleted" note stays in the chat.
 */
export const DELETE = route<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const msg = await col.messages().findOne({ _id: id });
  if (!msg || msg.kind !== "text") throw notFound("Message not found");
  const app = await getApplicationFor(user, msg.application_id);
  if (msg.sender !== user.role) throw new ApiError(403, "You can only delete your own messages");
  await col.messages().updateOne({ _id: id }, { $set: { body: null, deleted_at: nowIso(), reply_to: null, reactions: [] } });
  await col.messages().updateMany({ application_id: app._id, "reply_to.id": id }, { $set: { "reply_to.body": null } });
  const copies = await col.hostMessages().updateMany({ "forwarded.id": id }, { $set: { "forwarded.body": null } });
  if (copies.modifiedCount) await publish("hosts", { type: "host-chat" });
  await publish(`app:${app._id}`, { type: "message-updated", id });
  await publish("hosts", { type: "message", application_id: app._id });
  return Response.json({ ok: true });
});
