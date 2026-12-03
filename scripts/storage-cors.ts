/*
  Allow browsers on the website to upload recording pieces to the storage bucket.

    npm run storage:cors                         uses BETTER_AUTH_URL and http://localhost:3000
    npm run storage:cors -- https://example.com  adds more sites

  On Cloudflare R2 this needs a key that may change bucket settings ("Admin Read & Write");
  or set the same rule in the dashboard: R2 → your bucket → Settings → CORS policy (see README).
*/
import { env, r2Enabled } from "../src/lib/env";
import { setBucketCors } from "../src/lib/r2";

async function main() {
  if (!r2Enabled) throw new Error("R2_* settings are missing in .env.local");
  const origins = [...new Set([env.BETTER_AUTH_URL, "http://localhost:3000", ...process.argv.slice(2)].filter(Boolean))]
    .map((o) => new URL(o as string).origin);
  await setBucketCors(origins);
  console.log(`Uploads allowed from: ${origins.join(", ")}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
