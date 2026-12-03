import "server-only";
import type { Redis } from "ioredis";
import { createSubscriber, redis } from "./redis";

/*
  Live updates over Redis publish/subscribe, delivered to browsers as Server-Sent Events.
  Channels:
    app:<applicationId>   chat messages, proposals, questions edits, read receipts, status
    call:<applicationId>  recording-room signalling (WebRTC offers/answers, recording on/off …)
    hosts                 new applications (host dashboard)
  One shared Redis subscriber per server process fans messages out to all open streams.
*/
const PREFIX = "aphds:live:";

export async function publish(channel: string, event: Record<string, unknown>) {
  await redis.publish(PREFIX + channel, JSON.stringify(event));
}

type Listener = (channel: string, data: string) => void;
const g = globalThis as unknown as { __aphdsHub?: { sub: Redis; listeners: Map<string, Set<Listener>> } };

function hub() {
  if (!g.__aphdsHub) {
    const sub = createSubscriber();
    const listeners = new Map<string, Set<Listener>>();
    sub.on("message", (fullChannel: string, data: string) => {
      const channel = fullChannel.slice(PREFIX.length);
      listeners.get(channel)?.forEach((fn) => fn(channel, data));
    });
    g.__aphdsHub = { sub, listeners };
  }
  return g.__aphdsHub;
}

async function listen(channel: string, fn: Listener) {
  const h = hub();
  let set = h.listeners.get(channel);
  if (!set) {
    set = new Set();
    h.listeners.set(channel, set);
    await h.sub.subscribe(PREFIX + channel);
  }
  set.add(fn);
  return async () => {
    set!.delete(fn);
    if (set!.size === 0) {
      h.listeners.delete(channel);
      await h.sub.unsubscribe(PREFIX + channel).catch(() => {});
    }
  };
}

/** How long one live-updates connection stays open (must be under the stream route's maxDuration) */
const STREAM_LIFETIME_MS = 270_000;

/** An SSE response that streams every event published to the given channels until the browser disconnects */
export async function eventStream(req: Request, channels: string[]): Promise<Response> {
  const encoder = new TextEncoder();
  const stops: (() => Promise<void>)[] = [];
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let lifetime: ReturnType<typeof setTimeout> | undefined;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (chunk: string) => {
        try { controller.enqueue(encoder.encode(chunk)); } catch { /* closed */ }
      };
      send("retry: 1000\n\n"); // reconnect after 1 s if the connection drops
      for (const channel of channels) {
        stops.push(await listen(channel, (ch, data) => send(`event: ${ch.split(":")[0]}\ndata: ${data}\n\n`)));
      }
      send(`event: ready\ndata: ${JSON.stringify({ channels })}\n\n`);
      heartbeat = setInterval(() => send(": ping\n\n"), 25_000); // keeps proxies from closing the connection

      const close = async () => {
        clearInterval(heartbeat);
        clearTimeout(lifetime);
        await Promise.all(stops.map((s) => s()));
        try { controller.close(); } catch { /* already closed */ }
      };
      req.signal.addEventListener("abort", () => { void close(); });
      // End the stream ourselves before the hosting platform's time limit (Vercel: 300 s), so the
      // browser reconnects cleanly. On reconnect the screens re-check for anything sent in between.
      lifetime = setTimeout(() => { void close(); }, STREAM_LIFETIME_MS);
    },
    async cancel() {
      clearInterval(heartbeat);
      clearTimeout(lifetime);
      await Promise.all(stops.map((s) => s()));
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    }
  });
}
