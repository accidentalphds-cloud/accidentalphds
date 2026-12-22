import { DEFAULT_SCHEDULE } from "@/content/site";
import { readJson, requireHost, route } from "@/lib/api";
import { refreshContent } from "@/lib/articles";
import { db } from "@/lib/mongo";
import { scheduleSchema } from "@/lib/validation";

/** The publishing rhythm and the planned episodes, straight from the database (hosts only) */
export const GET = route(async (req) => {
  await requireHost(req);
  const [schedule, episodes] = await Promise.all([
    db.collection("settings").findOne({ key: "schedule" }, { projection: { _id: 0, every: 1, anchor: 1 } }),
    db.collection("episodes").find({}, { projection: { _id: 0, number: 1, label: 1, title: 1, releaseDate: 1, youtubeUrl: 1 } }).sort({ number: 1 }).toArray()
  ]);
  return Response.json({ schedule: schedule ?? DEFAULT_SCHEDULE, episodes });
});

/** { every, anchor } shows the rhythm on the home page; { every: null } takes it off */
export const PUT = route(async (req) => {
  await requireHost(req);
  const input = await readJson(req, scheduleSchema);
  // "none" is saved too, so the default doesn't come back
  await db.collection("settings").updateOne({ key: "schedule" }, { $set: input }, { upsert: true });
  refreshContent();
  return Response.json({ ok: true });
});
