import type { Metadata } from "next";
import ClientOnly from "@/client/ClientOnly";
import AccountApp from "@/client/account/AccountApp";

export const metadata: Metadata = { title: "My profile | The Accidental PhDs" };

/* Guest area: login, profile, applications, chat with the hosts, episode questions */
export default function AccountPage() {
  return (
    <ClientOnly fallback={<p className="page-loading">Loading your profile…</p>}>
      <AccountApp />
    </ClientOnly>
  );
}
