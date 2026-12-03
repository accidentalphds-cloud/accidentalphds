"use client";
import { useSyncExternalStore, type ReactNode } from "react";

const subscribe = () => () => {};

/** Render children only in the browser (pages that need the camera, storage, the logged-in user …) */
export default function ClientOnly({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  return mounted ? children : fallback;
}
