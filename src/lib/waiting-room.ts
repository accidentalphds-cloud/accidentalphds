import { redis } from "@/lib/redis";

/*
  Recording-room waiting room. A guest can see who is in the room and knock, but can't connect
  until a host admits them. The admission lasts 8 hours, so a refresh or a dropped connection
  during the recording doesn't send the guest back to the waiting room.
*/
const key = (appId: string) => `call:${appId}:admitted`;
const TTL_SECONDS = 8 * 3600;

export async function isAdmitted(appId: string): Promise<boolean> {
  return (await redis.exists(key(appId))) === 1;
}

export async function setAdmitted(appId: string, admitted: boolean): Promise<void> {
  if (admitted) await redis.set(key(appId), "1", "EX", TTL_SECONDS);
  else await redis.del(key(appId));
}
