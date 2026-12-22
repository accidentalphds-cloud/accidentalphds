import { ApiError, forbidden, notFound, readJson, requireHost, route } from "@/lib/api";
import { col, nowIso, type RecordingDoc } from "@/lib/data";
import { driveUploadState } from "@/lib/drive";
import { partUploadUrl } from "@/lib/r2";
import { partReportSchema } from "@/lib/validation";
import type { SessionUser } from "@/lib/auth";

type Ctx = { params: Promise<{ id: string; n: string }> };

/*
  Recording pieces (1, 2, 3 …) go straight from the recording host's browser to storage:
    POST → a short-lived signed link for piece n; the browser PUTs the bytes to it
    PUT  → the browser reports the piece arrived (its size), which keeps the dashboard's progress current
  Storage itself is checked when the pieces are joined (see ../complete), so a report can't fake a piece.
*/
async function load(req: Request, ctx: Ctx): Promise<{ user: SessionUser; rec: RecordingDoc; partNumber: number }> {
  const user = await requireHost(req);
  const { id, n } = await ctx.params;
  const partNumber = Number(n);
  if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > 10_000) throw new ApiError(400, "Invalid piece number");
  const rec = await col.recordings().findOne({ _id: id });
  if (!rec) throw notFound("Recording not found");
  if (rec.recorded_by.id !== user.id) throw forbidden("Only the host who made this recording can upload it");
  if (rec.status !== "uploading") throw new ApiError(409, "This recording is already finished");
  return { user, rec, partNumber };
}

export const POST = route<Ctx>(async (req, ctx) => {
  const { rec, partNumber } = await load(req, ctx);
  if (rec.storage === "drive") {
    // after a failed try the browser asks how much arrived, to carry on from exactly there
    const state = new URL(req.url).searchParams.has("check") ? await driveUploadState(rec.upload_id) : null;
    return Response.json({ url: rec.upload_id, drive: true, received: state && !state.file ? state.received : null, finished: Boolean(state?.file) });
  }
  return Response.json({ url: await partUploadUrl(rec.key, rec.upload_id, partNumber) });
});

export const PUT = route<Ctx>(async (req, ctx) => {
  const { rec, partNumber } = await load(req, ctx);
  const { size } = await readJson(req, partReportSchema);
  // a retry replaces the earlier report of this piece (and its size)
  const previous = rec.parts.find((p) => p.PartNumber === partNumber);
  if (previous) {
    await col.recordings().updateOne({ _id: rec._id }, { $pull: { parts: { PartNumber: partNumber } }, $inc: { bytes: -previous.size } });
  }
  const updated = await col.recordings().findOneAndUpdate(
    { _id: rec._id },
    { $push: { parts: { PartNumber: partNumber, size } }, $inc: { bytes: size }, $set: { updated_at: nowIso() } },
    { returnDocument: "after" }
  );
  return Response.json({ ok: true, part: partNumber, parts_uploaded: updated?.parts.length ?? 0 });
});
