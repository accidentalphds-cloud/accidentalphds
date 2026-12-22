import { Binary } from "mongodb";
import { ApiError, forbidden, notFound, rateLimit, requireUser, route } from "@/lib/api";
import { col, forViewer, getApplicationFor, nowIso } from "@/lib/data";
import { publish } from "@/lib/realtime";

type Ctx = { params: Promise<{ id: string }> };

const MAX_BYTES = 4 * 1024 * 1024; // the website's host refuses requests over 4.5 MB
const PDF = "application/pdf";
const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** What the file really is, from its first bytes (never trust the name or type the browser sends) */
function typeOf(data: Buffer): string | null {
  if (data.subarray(0, 1024).includes("%PDF-")) return PDF;
  if (data.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 3, 4])) && data.includes("word/")) return DOCX;
  return null;
}

/** The original CV file: only the guest it belongs to and the hosts can open it */
export const GET = route<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  await getApplicationFor(user, id);
  const file = await col.cvFiles().findOne({ _id: id });
  if (!file) throw notFound("The original CV isn't stored");
  const body = new Uint8Array(file.data.buffer);
  const plain = file.name.replace(/[^\w. -]/g, "_");
  return new Response(body, {
    headers: {
      "Content-Type": file.type,
      "Content-Length": String(body.byteLength),
      "Content-Disposition": `${file.type === PDF ? "inline" : "attachment"}; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
});

/** Guest: keep the original of the CV just read. The body is the file; its name is in ?name= */
export const PUT = route<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const app = await getApplicationFor(user, id);
  if (app.user_id !== user.id) throw forbidden("Only the guest can add their CV");
  await rateLimit(`cv-file:${user.id}`, 30, 3600);
  if (!app.cv_json) throw new ApiError(409, "Add the CV to the application first");
  const tooLarge = new ApiError(413, "The original file is larger than 4 MB");
  if (Number(req.headers.get("content-length")) > MAX_BYTES) throw tooLarge;
  const data = Buffer.from(await req.arrayBuffer());
  if (data.length > MAX_BYTES) throw tooLarge;
  const type = typeOf(data);
  if (!type) throw new ApiError(400, "Please upload a PDF or Word (.docx) file");

  const given = (new URL(req.url).searchParams.get("name") || "").replace(/[\p{Cc}/\\]/gu, "").trim().slice(-150);
  const name = given || (type === PDF ? "CV.pdf" : "CV.docx");
  await col.cvFiles().replaceOne({ _id: id }, { name, type, size: data.length, data: new Binary(data), created_at: nowIso() }, { upsert: true });
  const saved = await col.applications().findOneAndUpdate(
    { _id: id, user_id: user.id },
    { $set: { cv_file: { name, type, size: data.length } } },
    { returnDocument: "after" }
  );
  if (!saved) {
    await col.cvFiles().deleteOne({ _id: id }); // deleted meanwhile: keep nothing behind
    throw notFound("Application not found");
  }
  await publish("hosts", { type: "application", id, name: saved.name });
  return Response.json({ application: forViewer(saved, user) });
});
