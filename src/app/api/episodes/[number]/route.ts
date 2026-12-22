import { notFound, readJson, requireHost, route } from "@/lib/api";
import { refreshContent } from "@/lib/articles";
import { db } from "@/lib/mongo";
import { episodeUpdateSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ number: string }> };

/** Set an episode's release date and, once it is out, its YouTube link (hosts only) */
export const PATCH = route<Ctx>(async (req, ctx) => {
  await requireHost(req);
  const number = Number((await ctx.params).number);
  const { releaseDate, youtube } = await readJson(req, episodeUpdateSchema);
  const { matchedCount } = await db.collection("episodes").updateOne(
    { number },
    { $set: { releaseDate, youtubeUrl: youtube ? `https://www.youtube.com/watch?v=${youtube}` : "" } }
  );
  if (!matchedCount) throw notFound("Episode not found");
  refreshContent();
  return Response.json({ ok: true });
});
