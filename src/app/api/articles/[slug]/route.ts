import { ApiError, notFound, out, readJson, requireHost, route } from "@/lib/api";
import { articles, refreshContent } from "@/lib/articles";
import { nowIso } from "@/lib/data";
import { articleUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ slug: string }> };

/** Save, publish or unpublish (hosts only). The web address stays the same, so shared links keep working. */
export const PATCH = route<Ctx>(async (req, ctx) => {
  await requireHost(req);
  const { slug } = await ctx.params;
  const { video, seen, ...fields } = await readJson(req, articleUpdateSchema);
  const now = nowIso();
  const before = await articles().findOne({ _id: slug });
  if (!before) throw notFound("Article not found");
  const published_at = fields.status === "published" ? before.published_at ?? now : before.published_at;
  const saved = await articles().findOneAndUpdate(
    { _id: slug, updated_at: seen },
    { $set: { ...fields, video_id: video, updated_at: now, published_at } },
    { returnDocument: "after" }
  );
  if (!saved) throw new ApiError(409, "Another host changed this article while you were editing. Copy your text, then open it again.");
  if (before.status === "published" || saved.status === "published") refreshContent();
  return Response.json({ article: out(saved) });
});

export const DELETE = route<Ctx>(async (req, ctx) => {
  await requireHost(req);
  const { slug } = await ctx.params;
  const gone = await articles().findOneAndDelete({ _id: slug });
  if (!gone) throw notFound("Article not found");
  if (gone.status === "published") refreshContent();
  return new Response(null, { status: 204 });
});
