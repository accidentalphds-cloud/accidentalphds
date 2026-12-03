import "server-only";
import { connection } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { ZodError, type ZodType } from "zod";
import { auth, type Role, type SessionUser } from "./auth";
import { redis } from "./redis";
import { ensureIndexes } from "./mongo";

/* ---------- errors → JSON responses ---------- */
export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}
export const notFound = (what = "Not found") => new ApiError(404, what);
export const forbidden = (why = "You don't have access to this") => new ApiError(403, why);

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/**
 * Wraps a route handler: always runs per request (never prerendered at build time),
 * consistent JSON errors, validation messages, no stack traces leaked.
 */
export function route<C>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    await connection(); // API answers depend on the caller and live data
    try {
      await ensureIndexes();
      return await handler(req, ctx);
    } catch (err) {
      unstable_rethrow(err); // let Next.js's own control-flow signals through
      if (err instanceof ApiError) {
        return Response.json({ error: err.message, details: err.details }, { status: err.status });
      }
      if (err instanceof ZodError) {
        const issues = err.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
        return Response.json({ error: issues[0]?.message || "Invalid input", issues }, { status: 400 });
      }
      console.error("[api]", req.method, new URL(req.url).pathname, err);
      return Response.json({ error: "Something went wrong on the server." }, { status: 500 });
    }
  };
}

/** Parse and validate a JSON body */
export async function readJson<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, "Request body must be valid JSON");
  }
  return schema.parse(raw);
}

/* ---------- who is calling ---------- */
export async function getUser(req: Request): Promise<SessionUser | null> {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session?.user) return null;
  const u = session.user as typeof session.user & { role?: string };
  return { id: u.id, email: u.email, name: u.name, image: u.image ?? null, role: (u.role === "host" ? "host" : "guest") as Role };
}

export async function requireUser(req: Request): Promise<SessionUser> {
  const user = await getUser(req);
  if (!user) throw new ApiError(401, "Please log in");
  return user;
}

export async function requireHost(req: Request): Promise<SessionUser> {
  const user = await requireUser(req);
  if (user.role !== "host") throw forbidden("Only hosts can do this");
  return user;
}

/* ---------- rate limiting (fixed window in Redis) ---------- */
export async function rateLimit(key: string, max: number, windowSec: number) {
  const k = `aphds:rl:${key}:${Math.floor(Date.now() / 1000 / windowSec)}`;
  const n = await redis.incr(k);
  if (n === 1) await redis.expire(k, windowSec + 1);
  if (n > max) throw new ApiError(429, "You're doing that too often. Please wait a moment and try again.");
}

/** Map a MongoDB document's _id to id for the browser */
export function out<T extends { _id: unknown }>(doc: T): Omit<T, "_id"> & { id: string } {
  const { _id, ...rest } = doc;
  return { id: String(_id), ...rest };
}
