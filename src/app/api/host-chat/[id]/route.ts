import { notFound, rateLimit, readJson, requireUser, route } from "@/lib/api";
import { assertHost, col, nowIso } from "@/lib/data";
import { publish } from "@/lib/realtime";
import { hostReactionSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

/** React to a hosts-chat message: one reaction per typed name, emoji null removes it */
export const PATCH = route<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  assertHost(user);
  const { id } = await ctx.params;
  await rateLimit(`react:${user.id}`, 120, 60);
  const { emoji, author_name } = await readJson(req, hostReactionSchema);
  const by = author_name.toLowerCase();
  const res = await col.hostMessages().updateOne({ _id: id, deleted_at: null }, { $pull: { reactions: { by } } });
  if (!res.matchedCount) throw notFound("Message not found");
  if (emoji) await col.hostMessages().updateOne({ _id: id, deleted_at: null }, { $push: { reactions: { by, emoji } } });
  await publish("hosts", { type: "host-chat" });
  return Response.json({ ok: true });
});

/** Delete a hosts-chat message for everyone: its text is erased, also where it was quoted */
export const DELETE = route<Ctx>(async (req, ctx) => {
  assertHost(await requireUser(req));
  const { id } = await ctx.params;
  const res = await col.hostMessages().updateOne({ _id: id }, { $set: { body: "", deleted_at: nowIso(), reply_to: null, forwarded: null, reactions: [] } });
  if (!res.matchedCount) throw notFound("Message not found");
  await col.hostMessages().updateMany({ "reply_to.id": id }, { $set: { "reply_to.body": null } });
  await publish("hosts", { type: "host-chat" });
  return Response.json({ ok: true });
});
