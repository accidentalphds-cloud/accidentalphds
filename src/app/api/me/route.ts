import { getUser, readJson, requireUser, route } from "@/lib/api";
import { col, ensureProfile, nowIso } from "@/lib/data";
import { profileUpdateSchema } from "@/lib/validation";

/** The logged-in account + profile, or { user: null } */
export const GET = route(async (req) => {
  const user = await getUser(req);
  if (!user) return Response.json({ user: null });
  const { _id, ...profile } = await ensureProfile(user);
  return Response.json({ user, profile: { id: _id, ...profile } });
});

/** Update my profile */
export const PATCH = route(async (req) => {
  const user = await requireUser(req);
  const patch = await readJson(req, profileUpdateSchema);
  await ensureProfile(user);
  const res = await col.profiles().findOneAndUpdate(
    { _id: user.id },
    { $set: { ...patch, updated_at: nowIso() } },
    { returnDocument: "after" }
  );
  const { _id, ...profile } = res!;
  return Response.json({ profile: { id: _id, ...profile } });
});
