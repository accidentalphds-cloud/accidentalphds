import { randomUUID } from "node:crypto";
import { SITE_URL } from "@/content/site";
import { notFound, rateLimit, readJson, requireHost, route } from "@/lib/api";
import { nowIso } from "@/lib/data";
import { subscribers } from "@/lib/subscribers";
import { removeSubscriberSchema, subscribeSchema } from "@/lib/validation";

/** Sign up. The answer is always the same, so nobody can find out whether an address is already on the list. */
export const POST = route(async (req) => {
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  await rateLimit(`newsletter:${ip}`, 20, 3600);
  const { email, website } = await readJson(req, subscribeSchema);
  if (!website) {
    await subscribers().updateOne({ _id: email }, { $setOnInsert: { token: randomUUID(), created_at: nowIso() } }, { upsert: true });
  }
  return Response.json({ ok: true });
});

/** The list (hosts only) */
export const GET = route(async (req) => {
  await requireHost(req);
  const rows = await subscribers().find().sort({ created_at: -1 }).toArray();
  return Response.json({
    subscribers: rows.map((s) => ({ email: s._id, created_at: s.created_at, unsubscribe: `${SITE_URL}/unsubscribe#${s.token}` }))
  });
});

/** Take someone off the list when they ask a host (hosts only) */
export const DELETE = route(async (req) => {
  await requireHost(req);
  const { email } = await readJson(req, removeSubscriberSchema);
  const { deletedCount } = await subscribers().deleteOne({ _id: email });
  if (!deletedCount) throw notFound("That address isn't on the list");
  return new Response(null, { status: 204 });
});
