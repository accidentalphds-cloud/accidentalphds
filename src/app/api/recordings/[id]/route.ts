import { ApiError, notFound, requireHost, route } from "@/lib/api";
import { col } from "@/lib/data";
import { binDriveFile, cancelDriveUpload } from "@/lib/drive";
import { abortUpload, deleteObject, downloadUrl } from "@/lib/r2";

type Ctx = { params: Promise<{ id: string }> };

/** Hosts: download a finished recording (redirects to a 1-hour link straight to storage) */
export const GET = route<Ctx>(async (req, ctx) => {
  await requireHost(req);
  const { id } = await ctx.params;
  const rec = await col.recordings().findOne({ _id: id });
  if (!rec) throw notFound("Recording not found");
  if (rec.status !== "complete") throw new ApiError(409, "This recording is still uploading. Finish or rescue it first.");
  if (rec.storage === "drive") return Response.redirect(rec.link || `https://drive.google.com/file/d/${encodeURIComponent(rec.key)}/view`, 302);
  const app = await col.applications().findOne({ _id: rec.application_id }, { projection: { name: 1 } });
  const ext = rec.key.split(".").pop();
  const name = `The Accidental PhDs - ${app?.name || "guest"} - ${rec.started_at.slice(0, 10)}${rec.kind === "backup" ? ` (backup, ${rec.recorded_by.name})` : ""}.${ext}`;
  return Response.redirect(await downloadUrl(rec.key, name), 302);
});

/** Hosts: delete a recording from cloud storage */
export const DELETE = route<Ctx>(async (req, ctx) => {
  await requireHost(req);
  const { id } = await ctx.params;
  const rec = await col.recordings().findOne({ _id: id });
  if (!rec) throw notFound("Recording not found");
  if (rec.storage === "drive") {
    if (rec.status === "complete") await binDriveFile(rec.key);
    else await cancelDriveUpload(rec.upload_id);
  } else if (rec.status === "complete") await deleteObject(rec.key);
  else await abortUpload(rec.key, rec.upload_id);
  await col.recordings().deleteOne({ _id: id });
  return Response.json({ ok: true });
});
