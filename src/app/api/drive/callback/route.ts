import { requireHost, route } from "@/lib/api";
import { connectDrive } from "@/lib/drive";

/** Google sends the host back here after they allow (or refuse) access */
export const GET = route(async (req) => {
  await requireHost(req);
  const q = new URL(req.url).searchParams;
  const expected = /(?:^|;\s*)aphds_drive=([\w-]+)/.exec(req.headers.get("cookie") || "")?.[1];
  let result: string;
  if (!expected || q.get("state") !== expected) result = "failed";
  else if (q.get("error") || !q.get("code")) result = "cancelled";
  else result = await connectDrive(q.get("code")!);
  return new Response(null, {
    status: 302,
    headers: { Location: `/admin?drive=${result}`, "Set-Cookie": "aphds_drive=; Path=/api/drive; Max-Age=0; HttpOnly; SameSite=Lax" }
  });
});
