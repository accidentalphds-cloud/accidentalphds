import { randomUUID } from "node:crypto";
import { notFound, rateLimit, readJson, requireUser, route } from "@/lib/api";
import { assertHost, col, nowIso, quoteOf, type ForwardedRef, type HostMessageDoc } from "@/lib/data";
import { publish } from "@/lib/realtime";
import { hostMessageSchema } from "@/lib/validation";

/*
  The hosts' own chat. Kept in its own collection, never mixed with guest conversations.
  Hosts may share one login, so each message carries the name its writer typed.
*/
const outMsg = ({ _id, author_name, body, created_at, reply_to, forwarded, reactions, deleted_at }: HostMessageDoc) => ({
  id: _id, author_name, body, created_at, reply_to: reply_to ?? null, forwarded: forwarded ?? null, reactions: reactions ?? [], deleted_at: deleted_at ?? null, sender: "host" as const, kind: "text" as const
});

export const GET = route(async (req) => {
  assertHost(await requireUser(req));
  const newest = await col.hostMessages().find().sort({ created_at: -1 }).limit(1000).toArray();
  return Response.json({ messages: newest.reverse().map(outMsg) });
});

export const POST = route(async (req) => {
  const user = await requireUser(req);
  assertHost(user);
  await rateLimit(`hostmsg:${user.id}`, 60, 60); // per login, which the hosts may share
  const { body, author_name, reply_to, forward_of } = await readJson(req, hostMessageSchema);
  const original = reply_to ? await col.hostMessages().findOne({ _id: reply_to }) : null;
  let forwarded: ForwardedRef | null = null;
  if (forward_of) {
    const m = await col.messages().findOne({ _id: forward_of, kind: "text" });
    const app = m && !m.deleted_at ? await col.applications().findOne({ _id: m.application_id }, { projection: { name: 1 } }) : null;
    if (!m || !app) throw notFound("That message is no longer there");
    forwarded = { id: m._id, application_id: m.application_id, guest_name: app.name, author_name: m.author_name, body: m.body };
  }
  const msg: HostMessageDoc = { _id: randomUUID(), created_at: nowIso(), author_id: user.id, author_name, body, reply_to: quoteOf(original && { ...original, body: original.body || (original.forwarded ? "↪ Forwarded message" : "") }), forwarded };
  await col.hostMessages().insertOne(msg);
  await publish("hosts", { type: "host-chat" }); // only hosts can listen to this channel
  return Response.json({ message: outMsg(msg) }, { status: 201 });
});
