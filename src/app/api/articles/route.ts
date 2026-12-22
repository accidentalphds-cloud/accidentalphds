import { ApiError, out, readJson, requireHost, route } from "@/lib/api";
import { addFirstDrafts, articles, slugify } from "@/lib/articles";
import { nowIso } from "@/lib/data";
import { articleCreateSchema } from "@/lib/validation";

/** Every article, drafts included (hosts only) */
export const GET = route(async (req) => {
  await requireHost(req);
  await addFirstDrafts();
  const rows = await articles().find().sort({ created_at: -1, _id: 1 }).toArray();
  return Response.json({ articles: rows.map(out) });
});

/** A new article always starts as a draft */
export const POST = route(async (req) => {
  await requireHost(req);
  const { video, ...fields } = await readJson(req, articleCreateSchema);
  const now = nowIso();
  const base = slugify(fields.title);
  for (let n = 1; n <= 20; n++) {
    const doc = {
      _id: n === 1 ? base : `${base}-${n}`, ...fields, video_id: video,
      status: "draft" as const, created_at: now, updated_at: now, published_at: null
    };
    try {
      await articles().insertOne(doc);
      return Response.json({ article: out(doc) }, { status: 201 });
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err; // that address is taken: try the next one
    }
  }
  throw new ApiError(409, "There are already several articles with this title. Please choose another.");
});
