import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { authOptions } from "./auth-config";

/** The app's auth instance (adds Next.js cookie handling for server actions). */
export const auth = betterAuth({ ...authOptions, plugins: [nextCookies()] });

export type Role = "host" | "guest";
export interface SessionUser {
  id: string;
  email: string;
  name: string;
  image: string | null;
  role: Role;
}
