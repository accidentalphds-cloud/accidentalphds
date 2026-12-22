import { ApiError, rateLimit, requireUser, route } from "@/lib/api";
import { displayName, getApplicationFor } from "@/lib/data";
import { publish } from "@/lib/realtime";
import { isAdmitted, setAdmitted } from "@/lib/waiting-room";
import { HOST_ONLY_SIGNALS, WAITING_ROOM_SIGNALS, signalSchema } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Relay one signalling message to the others in this recording room (via Redis).
 * The server attaches the sender's real role and name, and only hosts may start/stop recording,
 * tick off questions, arrange the videos for everyone or remove someone.
 */
export const POST = route<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  await getApplicationFor(user, id);
  await rateLimit(`sig:${user.id}`, 600, 60); // connection setup sends bursts of small messages
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, "Request body must be valid JSON");
  }
  const msg = signalSchema.parse(raw);
  if (HOST_ONLY_SIGNALS.has(msg.type) && user.role !== "host") throw new ApiError(403, "Only hosts can do this");
  // waiting room: until a host lets them in, the guest can only knock (no video connection)
  if (user.role === "guest" && !WAITING_ROOM_SIGNALS.has(msg.type) && !(await isAdmitted(id))) {
    throw new ApiError(403, "Waiting for the hosts to let you in");
  }
  if (msg.type === "admit") await setAdmitted(id, true);
  if (msg.type === "deny") await setAdmitted(id, false);
  // a removed guest is back in the waiting room: they can only knock until a host admits them again
  if (msg.type === "remove" && msg.guest === true) await setAdmitted(id, false);
  await publish(`call:${id}`, { ...msg, sender: { role: user.role, name: await displayName(user) } });
  return new Response(null, { status: 204 });
});
