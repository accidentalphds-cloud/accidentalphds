import { readJson, requireHost, route } from "@/lib/api";
import { col, getApplicationFor, nowIso } from "@/lib/data";
import { notesSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

/** Hosts only: private notes (stored apart from the application, so guests never receive them) */
export const PUT = route<Ctx>(async (req, ctx) => {
  const user = await requireHost(req);
  const { id } = await ctx.params;
  await getApplicationFor(user, id);
  const { notes } = await readJson(req, notesSchema);
  await col.notes().updateOne({ _id: id }, { $set: { notes, updated_at: nowIso() } }, { upsert: true });
  return Response.json({ ok: true });
});
