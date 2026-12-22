import { notFound, requireUser, route } from "@/lib/api";
import { assertHost, col, nowIso } from "@/lib/data";
import { publish } from "@/lib/realtime";

type Ctx = { params: Promise<{ id: string }> };

/** Delete a hosts-chat message for everyone: its text is erased, also where it was quoted */
export const DELETE = route<Ctx>(async (req, ctx) => {
  assertHost(await requireUser(req));
  const { id } = await ctx.params;
  const res = await col.hostMessages().updateOne({ _id: id }, { $set: { body: "", deleted_at: nowIso(), reply_to: null } });
  if (!res.matchedCount) throw notFound("Message not found");
  await col.hostMessages().updateMany({ "reply_to.id": id }, { $set: { "reply_to.body": null } });
  await publish("hosts", { type: "host-chat" });
  return Response.json({ ok: true });
});
