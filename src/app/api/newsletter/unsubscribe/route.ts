import { readJson, route } from "@/lib/api";
import { subscribers } from "@/lib/subscribers";
import { unsubscribeSchema } from "@/lib/validation";

/** The address is deleted, not just switched off. Using the link twice is fine. */
export const POST = route(async (req) => {
  const { token } = await readJson(req, unsubscribeSchema);
  await subscribers().deleteOne({ token });
  return Response.json({ ok: true });
});
