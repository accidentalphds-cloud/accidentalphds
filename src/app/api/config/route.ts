import { connection } from "next/server";
import { googleEnabled, r2Enabled } from "@/lib/env";

/** Which optional features are switched on (the browser uses this to show/hide buttons) */
export async function GET() {
  await connection(); // read settings at request time, not at build time
  return Response.json({ google: googleEnabled, recordingsCloud: r2Enabled });
}
