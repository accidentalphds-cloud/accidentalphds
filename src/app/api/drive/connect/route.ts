import { randomBytes } from "node:crypto";
import { ApiError, requireHost, route } from "@/lib/api";
import { consentUrl, driveCallbackUrl } from "@/lib/drive";
import { googleEnabled } from "@/lib/env";

/** Hosts: go to Google and allow the site to save recordings in the show's Drive */
export const GET = route(async (req) => {
  await requireHost(req);
  if (!googleEnabled) throw new ApiError(503, "Google isn't set up on this site");
  const state = randomBytes(24).toString("base64url"); // proves the answer belongs to this request
  const secure = driveCallbackUrl().startsWith("https:") ? "; Secure" : "";
  return new Response(null, {
    status: 302,
    headers: { Location: consentUrl(state), "Set-Cookie": `aphds_drive=${state}; Path=/api/drive; Max-Age=900; HttpOnly; SameSite=Lax${secure}` }
  });
});
