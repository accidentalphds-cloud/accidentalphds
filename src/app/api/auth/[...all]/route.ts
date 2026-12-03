import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

// Sign up, sign in (email + Google), sign out, session: all under /api/auth/*
export const { GET, POST } = toNextJsHandler(auth);
