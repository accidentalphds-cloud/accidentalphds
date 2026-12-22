import { randomUUID } from "node:crypto";
import { rateLimit, readJson, requireUser, route } from "@/lib/api";
import { col, displayName, getApplicationFor, nowIso, quoteOf, type MessageDoc } from "@/lib/data";
import { publish } from "@/lib/realtime";
import { messageCreateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

const outMsg = ({ _id, author_id, ...m }: MessageDoc) => {
  void author_id;
  return { id: _id, ...m };
};

/** The conversation for an application (hosts, or the guest who owns it) */
export const GET = route<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  await getApplicationFor(user, id);
  const messages = await col.messages().find({ application_id: id }).sort({ created_at: 1 }).limit(2000).toArray();
  return Response.json({ messages: messages.map(outMsg) });
});

/** Send a text message. Who sent it (host/guest, name) is decided here, never by the browser. */
export const POST = route<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  await getApplicationFor(user, id);
  await rateLimit(`msg:${user.id}`, 20, 60);
  const { body, reply_to } = await readJson(req, messageCreateSchema);
  // only a text message from this same conversation can be quoted
  const original = reply_to ? await col.messages().findOne({ _id: reply_to, application_id: id, kind: "text" }) : null;
  const msg: MessageDoc = {
    _id: randomUUID(),
    application_id: id,
    created_at: nowIso(),
    author_id: user.id,
    author_name: await displayName(user),
    sender: user.role,
    kind: "text",
    body,
    proposed_at: null,
    proposal_status: null,
    reply_to: quoteOf(original)
  };
  await col.messages().insertOne(msg);
  await publish(`app:${id}`, { type: "message", message: outMsg(msg) });
  if (user.role === "guest") await publish("hosts", { type: "message", application_id: id });
  return Response.json({ message: outMsg(msg) }, { status: 201 });
});
