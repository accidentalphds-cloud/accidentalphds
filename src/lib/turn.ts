import { env } from "@/lib/env";

type IceServer = { urls: string | string[]; username?: string; credential?: string };

let cache: { servers: IceServer[]; until: number } | null = null;

/**
 * Relay (TURN) servers for the recording room, so a call still connects when a direct link is blocked
 * (mobile data, office or campus networks). Uses Cloudflare Realtime TURN: short-lived credentials
 * (24 h) are generated here and only given to people allowed in a room. Returns [] when not set up.
 */
export async function turnServers(): Promise<IceServer[]> {
  if (!env.CLOUDFLARE_TURN_KEY_ID || !env.CLOUDFLARE_TURN_API_TOKEN) return [];
  if (cache && cache.until > Date.now()) return cache.servers;
  try {
    const res = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(env.CLOUDFLARE_TURN_KEY_ID)}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${env.CLOUDFLARE_TURN_API_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ttl: 86400 }),
        cache: "no-store"
      }
    );
    if (!res.ok) throw new Error(`Cloudflare TURN: HTTP ${res.status}`);
    const data = (await res.json()) as { iceServers?: IceServer | IceServer[] };
    const list = Array.isArray(data.iceServers) ? data.iceServers : data.iceServers ? [data.iceServers] : [];
    // port 53 is blocked by many browsers; drop those urls
    const servers = list.map((s) => ({
      ...s,
      urls: (Array.isArray(s.urls) ? s.urls : [s.urls]).filter((u) => !/:53(\?|$)/.test(u))
    }));
    cache = { servers, until: Date.now() + 12 * 3600 * 1000 }; // reuse for half the credential lifetime
    return servers;
  } catch (e) {
    console.error("TURN credentials", e);
    return [];
  }
}
