"use client";
import { useEffect, useSyncExternalStore } from "react";

/* Registers the service worker (offline page) and remembers the browser's install offer */
let deferred = null;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // show our own "Install app" button instead of the browser's mini bar
    deferred = e;
    notify();
  });
  window.addEventListener("appinstalled", () => { deferred = null; notify(); });
}

export function useInstallPrompt() {
  const canInstall = useSyncExternalStore(subscribe, () => Boolean(deferred), () => false);
  const install = async () => {
    if (!deferred) return;
    const e = deferred;
    deferred = null;
    notify();
    await e.prompt();
  };
  return { canInstall, install };
}

export default function AppInstall() {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}
