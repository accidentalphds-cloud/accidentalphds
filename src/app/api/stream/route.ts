import { ApiError, requireUser, route } from "@/lib/api";
import { getApplicationFor } from "@/lib/data";
import { eventStream } from "@/lib/realtime";

// Serverless hosts stop a request after this many seconds; the stream closes itself just before (see eventStream)
export const maxDuration = 300;

/**
 * Live updates (Server-Sent Events).
 *   /api/stream?app=<id>    chat, questions, read receipts for one application
 *   /api/stream?call=<id>   recording-room signalling for one application
 *   /api/stream?hosts=1     hosts only: new applications and messages
 */
export const GET = route(async (req) => {
  const user = await requireUser(req);
  const url = new URL(req.url);
  const channels: string[] = [];
  for (const key of ["app", "call"] as const) {
    const id = url.searchParams.get(key);
    if (id) {
      await getApplicationFor(user, id); // must be a host or the guest who owns it
      channels.push(`${key}:${id}`);
    }
  }
  if (url.searchParams.get("hosts")) {
    if (user.role !== "host") throw new ApiError(403, "Only hosts can listen to this");
    channels.push("hosts");
  }
  if (!channels.length) throw new ApiError(400, "Choose what to listen to (app, call or hosts)");
  return eventStream(req, channels);
});
