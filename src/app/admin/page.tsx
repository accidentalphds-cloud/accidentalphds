import type { Metadata } from "next";
import ClientOnly from "@/client/ClientOnly";
import AdminApp from "@/client/admin/AdminApp";

export const metadata: Metadata = { title: "Host dashboard | The Accidental PhDs", robots: { index: false } };

/* Host dashboard: every application, chat, questions, notes, recordings */
export default function AdminPage() {
  return (
    <ClientOnly fallback={<p className="page-loading">Loading the dashboard…</p>}>
      <AdminApp />
    </ClientOnly>
  );
}
