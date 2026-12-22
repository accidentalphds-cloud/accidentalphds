import { ApiError, notFound, readJson, requireHost, route } from "@/lib/api";
import { col, nowIso } from "@/lib/data";
import { finishDriveUpload } from "@/lib/drive";
import { abortUpload, completeUpload, listUploadedParts } from "@/lib/r2";
import { recordingCompleteSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Join the uploaded pieces into one video file (or close the file in Google Drive).
 * Also used to rescue an interrupted upload: whatever pieces arrived become a playable file
 * (any host may rescue, not only the one who recorded).
 */
export const POST = route<Ctx>(async (req, ctx) => {
  await requireHost(req);
  const { id } = await ctx.params;
  const { duration_ms } = await readJson(req, recordingCompleteSchema);
  const rec = await col.recordings().findOne({ _id: id });
  if (!rec) throw notFound("Recording not found");
  if (rec.status === "complete") return Response.json({ ok: true, status: "complete" });
  if (rec.status !== "uploading") throw new ApiError(409, "This recording can't be finished");

  if (rec.storage === "drive") {
    const file = await finishDriveUpload(rec.upload_id);
    if (!file) {
      await col.recordings().deleteOne({ _id: id });
      return Response.json({ ok: true, status: "empty" });
    }
    await col.recordings().updateOne(
      { _id: id },
      { $set: { status: "complete", completed_at: nowIso(), duration_ms: duration_ms || null, key: file.id, link: file.webViewLink || null, upload_id: "", bytes: Number(file.size) || rec.bytes } }
    );
    return Response.json({ ok: true, status: "complete", link: file.webViewLink || null });
  }

  // what storage really has; keep only an unbroken run 1..k (a gap would make the file unplayable after that point)
  const sorted = await listUploadedParts(rec.key, rec.upload_id);
  const usable: typeof sorted = [];
  for (const p of sorted) {
    if (p.PartNumber !== usable.length + 1) break;
    usable.push(p);
  }
  if (!usable.length) {
    await abortUpload(rec.key, rec.upload_id);
    await col.recordings().deleteOne({ _id: id });
    return Response.json({ ok: true, status: "empty" });
  }
  await completeUpload(rec.key, rec.upload_id, usable);
  await col.recordings().updateOne(
    { _id: id },
    {
      $set: {
        status: "complete",
        completed_at: nowIso(),
        duration_ms: duration_ms || null,
        parts: usable.map(({ PartNumber, size }) => ({ PartNumber, size })),
        bytes: usable.reduce((s, p) => s + p.size, 0)
      }
    }
  );
  return Response.json({ ok: true, status: "complete", parts: usable.length });
});
