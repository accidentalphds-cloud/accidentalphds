/** Which build is live now. The browser compares it with the build it was loaded from (see AppInstall). */
export async function GET() {
  return Response.json({ build: process.env.NEXT_PUBLIC_BUILD }, { headers: { "Cache-Control": "no-store" } });
}
