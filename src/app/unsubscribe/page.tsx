import type { Metadata } from "next";
import Link from "next/link";
import ClientOnly from "@/client/ClientOnly";
import Unsubscribe from "@/client/newsletter/Unsubscribe";

export const metadata: Metadata = { title: "Unsubscribe | The Accidental PhDs", robots: { index: false } };

export default function UnsubscribePage() {
  return (
    <main className="legal unsubscribe">
      <Link href="/" className="legal-back">← The Accidental PhDs</Link>
      <h1>Unsubscribe</h1>
      <ClientOnly><Unsubscribe /></ClientOnly>
    </main>
  );
}
