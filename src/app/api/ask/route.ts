import { randomUUID } from "node:crypto";
import { out, rateLimit, readJson, requireHost, route } from "@/lib/api";
import { listenerQuestions } from "@/lib/ask";
import { nowIso } from "@/lib/data";
import { askSchema } from "@/lib/validation";

/** Send a question to the hosts; no account needed */
export const POST = route(async (req) => {
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  await rateLimit(`ask:${ip}`, 10, 3600);
  const { website, ...fields } = await readJson(req, askSchema);
  if (!website) await listenerQuestions().insertOne({ _id: randomUUID(), ...fields, status: "new", created_at: nowIso() });
  return Response.json({ ok: true });
});

/** All questions, newest first (hosts only) */
export const GET = route(async (req) => {
  await requireHost(req);
  const rows = await listenerQuestions().find().sort({ created_at: -1 }).toArray();
  return Response.json({ questions: rows.map((q) => out(q)) });
});
