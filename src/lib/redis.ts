import { Redis } from "ioredis";
import { env } from "./env";

/*
  Redis is used for:
  - login sessions + auth rate limits (Better Auth "secondary storage")
  - rate limiting our own API
  - live updates: publish/subscribe for chat, questions and call signalling
*/
const g = globalThis as unknown as { __aphdsRedis?: Redis };

export const redis: Redis = (g.__aphdsRedis ??= new Redis(env.REDIS_URL, {
  maxRetriesPerRequest: 3,
  enableAutoPipelining: true
}));

/** A separate connection for subscribing (a subscribed connection can't run other commands). */
export function createSubscriber(): Redis {
  return redis.duplicate();
}
