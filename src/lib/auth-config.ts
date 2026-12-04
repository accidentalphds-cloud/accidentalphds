import { betterAuth, type BetterAuthOptions } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { db } from "./mongo";
import { redis } from "./redis";
import { env, googleEnabled, isHostEmail } from "./env";

/*
  Login: email + password, and Google (when GOOGLE_CLIENT_ID/SECRET are set).
  - Accounts live in MongoDB (collections: user, account, verification).
  - Sessions and auth rate limits live in Redis.
  - Every user has a role: "host" if their email is in HOST_EMAILS, else "guest".
    Set when the account is created, and raised to "host" at sign-in if the email was added to HOST_EMAILS later.
    (Removing an email from HOST_EMAILS does not demote an existing host.)
  This file has no Next.js-only imports, so the seed script can use it too.
*/
export const authOptions = {
  appName: "The Accidental PhDs",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: mongodbAdapter(db), // no client passed: a single local MongoDB has no transactions
  secondaryStorage: {
    get: (key: string) => redis.get(key),
    set: async (key: string, value: string, ttl?: number) => {
      if (ttl) await redis.set(key, value, "EX", ttl);
      else await redis.set(key, value);
    },
    delete: async (key: string) => {
      await redis.del(key);
    },
    // read-and-remove in one step (one-time tokens)
    getAndDelete: (key: string) => redis.getdel(key),
    // atomic counter for rate limits; the expiry is set only when the counter is first created
    increment: async (key: string, ttl: number) => {
      const [[, count]] = (await redis.multi().incr(key).expire(key, ttl, "NX").exec()) as [[Error | null, number], unknown];
      return count;
    }
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true
  },
  socialProviders: googleEnabled
    ? { google: { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, prompt: "select_account" as const } }
    : {},
  account: {
    // someone who signed up with email/password can later use "Continue with Google" with the same address
    accountLinking: { enabled: true, trustedProviders: ["google"] }
  },
  user: {
    additionalFields: {
      role: { type: "string", defaultValue: "guest", input: false }
    }
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => ({ data: { ...user, role: isHostEmail(user.email) ? "host" : "guest" } })
      }
    },
    session: {
      create: {
        // An email added to HOST_EMAILS after its account already exists becomes a host at its next sign-in.
        // This runs before Better Auth caches the user with the new session, so that session already carries "host".
        before: async (session, ctx) => {
          const adapter = ctx?.context.internalAdapter;
          if (!adapter) return;
          const user = (await adapter.findUserById(session.userId)) as { email: string; role?: string } | null;
          if (user && user.role !== "host" && isHostEmail(user.email)) {
            await adapter.updateUser(session.userId, { role: "host" });
          }
        }
      }
    }
  },
  session: {
    expiresIn: 60 * 60 * 24 * 14, // 14 days
    updateAge: 60 * 60 * 24 // refresh daily
  },
  rateLimit: {
    enabled: true,
    storage: "secondary-storage",
    window: 60,
    max: 120,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 300, max: 5 }
    }
  }
} satisfies BetterAuthOptions;

export const authCore = betterAuth(authOptions);
