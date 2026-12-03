import type { Metadata, Viewport } from "next";
import { getHosts } from "@/lib/content";
import { ContentProvider } from "@/client/data/siteData";
import "./site.css";

export const metadata: Metadata = {
  title: "The Accidental PhDs | Podcast",
  description:
    "The Accidental PhDs: a podcast by three researchers talking honestly about research, academia, careers and life.",
  icons: { icon: "/favicon.png" }
};

export const viewport: Viewport = { themeColor: "#0a0a0f" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const hosts = await getHosts(); // cached; used by chat, dashboard and call room
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <ContentProvider hosts={hosts}>{children}</ContentProvider>
      </body>
    </html>
  );
}
