import { Suspense } from "react";
import type { Metadata } from "next";
import ClientOnly from "@/client/ClientOnly";
import CallApp from "@/client/call/CallApp";

export const metadata: Metadata = { title: "Recording room | The Accidental PhDs", robots: { index: false } };

const Loading = () => <p className="page-loading">Opening the recording room…</p>;

/* Recording room for one episode: /call/<application id> */
export default function CallPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <Room params={params} />
    </Suspense>
  );
}

async function Room({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <ClientOnly fallback={<Loading />}>
      <CallApp key={id} appId={id} />
    </ClientOnly>
  );
}
