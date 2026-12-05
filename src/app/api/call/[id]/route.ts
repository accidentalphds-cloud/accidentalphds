import { requireUser, route } from "@/lib/api";
import { displayName, getApplicationFor } from "@/lib/data";
import { turnServers } from "@/lib/turn";

type Ctx = { params: Promise<{ id: string }> };

/** Who may join this recording room, and as whom (hosts, or the guest who owns the application) */
export const GET = route<Ctx>(async (req, ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const app = await getApplicationFor(user, id);
  return Response.json({
    app: { id: app._id, name: app.name, topic: app.topic, recording_at: app.recording_at, user_id: app.user_id },
    me: { name: await displayName(user), role: user.role },
    ice_servers: await turnServers()
  });
});
