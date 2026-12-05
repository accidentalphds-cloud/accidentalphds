import { z } from "zod";

/*
  All server settings, checked once at startup.
  A missing or malformed value fails fast with a clear message instead of a confusing error later.
  (No "server-only" import here: the seed script uses this file outside Next.js.)
*/
const emailList = z
  .string()
  .default("")
  .transform((s) => s.split(",").map((e) => e.trim().toLowerCase()).filter(Boolean));

const schema = z.object({
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
  BETTER_AUTH_URL: z.url(),
  MONGODB_URI: z.string().min(1),
  MONGODB_DB: z.string().min(1).default("accidental_phds"),
  REDIS_URL: z.string().min(1),
  HOST_EMAILS: emailList,
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
  R2_ENDPOINT: z.string().default(""),
  R2_ACCESS_KEY_ID: z.string().default(""),
  R2_SECRET_ACCESS_KEY: z.string().default(""),
  R2_BUCKET: z.string().default("accidental-phds-recordings"),
  R2_REGION: z.string().default("auto"), // Cloudflare R2: "auto"; local RustFS: "us-east-1"
  // recording room relay (TURN) for guests on mobile data / strict networks: Cloudflare Realtime TURN key
  CLOUDFLARE_TURN_KEY_ID: z.string().default(""),
  CLOUDFLARE_TURN_API_TOKEN: z.string().default("")
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const problems = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
  throw new Error(`Invalid server settings (see .env.example):\n${problems}`);
}

export const env = parsed.data;
export const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
export const r2Enabled = Boolean(env.R2_ENDPOINT && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY && env.R2_BUCKET);
export const isHostEmail = (email: string) => env.HOST_EMAILS.includes(email.trim().toLowerCase());
