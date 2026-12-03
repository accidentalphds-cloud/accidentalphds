import { ApiError, readJson, requireUser, route } from "@/lib/api";
import { col, displayName, getApplicationFor, nowIso, type QuestionDoc } from "@/lib/data";
import { publish } from "@/lib/realtime";
import { questionsApproveSchema, questionsSaveSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

const outDoc = (d: QuestionDoc | null) => (d ? { application_id: d._id, ...d, _id: undefined } : null);
const finalised = (d: QuestionDoc | null) => Boolean(d?.host_approved_at && d?.guest_approved_at);

/* Light clean-up of the editor's HTML: the editor only produces simple tags, so drop anything active. */
function cleanHtml(html: string) {
  return html
    .replace(/<\s*(script|style|iframe|object|embed|link|meta)[\s\S]*?(<\/\s*\1\s*>|\/?>)/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1="#"');
}

export const GET = route<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  await getApplicationFor(user, id);
  return Response.json({ doc: outDoc(await col.questions().findOne({ _id: id })) });
});

/**
 * Save the text. expected_version = the version the editor started from (null for a new document).
 * If someone else saved in between → 409 with their version, so nobody overwrites anyone silently.
 * Any change to the text clears both approvals.
 */
export const PUT = route<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  await getApplicationFor(user, id);
  const { html, expected_version } = await readJson(req, questionsSaveSchema);
  const who = await displayName(user);
  const now = nowIso();
  const content_html = cleanHtml(html);

  const current = await col.questions().findOne({ _id: id });
  if (finalised(current)) throw new ApiError(423, "The questions are finalised. Reopen them before editing.");

  let saved: QuestionDoc | null = null;
  if (expected_version == null) {
    if (current) return Response.json({ conflict: true, doc: outDoc(current) }, { status: 409 });
    const doc: QuestionDoc = {
      _id: id, content_html, version: 1, updated_at: now, updated_by_name: who, updated_by_role: user.role,
      host_approved_at: null, host_approved_by: null, guest_approved_at: null
    };
    try {
      await col.questions().insertOne(doc);
      saved = doc;
    } catch {
      return Response.json({ conflict: true, doc: outDoc(await col.questions().findOne({ _id: id })) }, { status: 409 });
    }
  } else {
    saved = await col.questions().findOneAndUpdate(
      { _id: id, version: expected_version },
      {
        $set: { content_html, updated_at: now, updated_by_name: who, updated_by_role: user.role, host_approved_at: null, host_approved_by: null, guest_approved_at: null },
        $inc: { version: 1 }
      },
      { returnDocument: "after" }
    );
    if (!saved) return Response.json({ conflict: true, doc: outDoc(await col.questions().findOne({ _id: id })) }, { status: 409 });
  }
  await publish(`app:${id}`, { type: "questions", version: saved.version, by: who });
  return Response.json({ doc: outDoc(saved) });
});

/** Approve (or withdraw approval of) the current version — each side only for itself */
export const POST = route<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  await getApplicationFor(user, id);
  const { approve, expected_version } = await readJson(req, questionsApproveSchema);
  const set =
    user.role === "host"
      ? { host_approved_at: approve ? nowIso() : null, host_approved_by: approve ? await displayName(user) : null }
      : { guest_approved_at: approve ? nowIso() : null };
  const saved = await col.questions().findOneAndUpdate(
    { _id: id, version: expected_version },
    { $set: set },
    { returnDocument: "after" }
  );
  if (!saved) return Response.json({ conflict: true, doc: outDoc(await col.questions().findOne({ _id: id })) }, { status: 409 });
  await publish(`app:${id}`, { type: "questions", version: saved.version, approval: true });
  return Response.json({ doc: outDoc(saved) });
});
