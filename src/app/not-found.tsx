import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found | The Accidental PhDs" };

export default function NotFound() {
  return (
    <main className="legal not-found">
      <h1>This page doesn&apos;t exist</h1>
      <p>The link may be old, or there may be a typing mistake in the address.</p>
      <p className="not-found-links">
        <Link href="/" className="btn btn-primary">Go to the home page</Link>
        <Link href="/insights" className="btn btn-ghost">Search insights</Link>
      </p>
    </main>
  );
}
