"use client";
import { useEffect, useState, useSyncExternalStore } from "react";

/* Registers the service worker (offline page), offers new versions to an app left open, and remembers the browser's install offer */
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
  return <UpdateBar />;
}

const CHECK_MS = 10 * 60 * 1000;

/* Shown when a newer version of the site is live. Never reloads by itself, so nothing being typed is lost. */
function UpdateBar() {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [later, setLater] = useState(false); // dismissed until the next open

  useEffect(() => {
    if (ready) return;
    const check = async () => {
      if (document.visibilityState !== "visible" || window.location.pathname.startsWith("/call/")) return; // not during a call
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        const { build } = await res.json();
        if (res.ok && build && build !== process.env.NEXT_PUBLIC_BUILD) setReady(true);
      } catch { /* offline: try again later */ }
    };
    check();
    const t = setInterval(check, CHECK_MS);
    document.addEventListener("visibilitychange", check);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", check); };
  }, [ready]);

  const update = async () => {
    setBusy(true);
    try {
      // forget the saved home page, so the reload brings the new one
      for (const key of await caches.keys()) if (key.startsWith("aphds-pages")) await (await caches.open(key)).delete("/");
    } catch { /* no saved pages */ }
    window.location.reload();
  };

  if (!ready || later) return null;
  return (
    <div className="update-bar" role="status">
      <span>✨ New version ready</span>
      <button type="button" className="btn btn-primary btn-xs" onClick={update} disabled={busy}>{busy ? "Updating…" : "Update"}</button>
      <button type="button" className="update-later" onClick={() => setLater(true)} aria-label="Later">✕</button>
    </div>
  );
}
