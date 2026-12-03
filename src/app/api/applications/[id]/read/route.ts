import { requireUser, route } from "@/lib/api";
import { col, getApplicationFor, nowIso } from "@/lib/data";
import { publish } from "@/lib/realtime";

type Ctx = { params: Promise<{ id: string }> };

/** Mark the conversation as read by me (hosts or the guest) — drives unread counts and ✓✓ seen ticks */
export const POST = route<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  await getApplicationFor(user, id);
  const field = user.role === "host" ? "host_last_read_at" : "guest_last_read_at";
  const at = nowIso();
  await col.applications().updateOne({ _id: id }, { $set: { [field]: at } });
  await publish(`app:${id}`, { type: "read", by: user.role, at });
  return Response.json({ ok: true, at });
});
