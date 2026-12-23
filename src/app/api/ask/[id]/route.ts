import { notFound, readJson, requireHost, route } from "@/lib/api";
import { listenerQuestions } from "@/lib/ask";
import { askStatusSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

/** Mark as new, planned for an episode, or answered (hosts only) */
export const PATCH = route<Ctx>(async (req, ctx) => {
  await requireHost(req);
  const { id } = await ctx.params;
  const { status } = await readJson(req, askStatusSchema);
  const { matchedCount } = await listenerQuestions().updateOne({ _id: id }, { $set: { status } });
  if (!matchedCount) throw notFound("Question not found");
  return Response.json({ ok: true });
});

export const DELETE = route<Ctx>(async (req, ctx) => {
  await requireHost(req);
  const { id } = await ctx.params;
  const { deletedCount } = await listenerQuestions().deleteOne({ _id: id });
  if (!deletedCount) throw notFound("Question not found");
  return new Response(null, { status: 204 });
});
