import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { SITE_DESCRIPTION, SITE_URL } from "@/content/site";
import { getHosts } from "@/lib/content";
import { ContentProvider } from "@/client/data/siteData";
import AppInstall from "@/client/components/AppInstall";
import "./site.css";

// the fonts are served from our own site: faster, and visitors' browsers don't contact Google for them
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "The Accidental PhDs | Podcast",
  description: SITE_DESCRIPTION,
  applicationName: "The Accidental PhDs",
  icons: { icon: "/favicon.png", apple: "/icons/apple-touch-icon.png" },
  // installed on iPhone / iPad: opens full-screen with the app's own name
  appleWebApp: { capable: true, title: "Accidental PhDs", statusBarStyle: "black-translucent" }
};

export const viewport: Viewport = { themeColor: "#0a0a0f" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const hosts = await getHosts(); // cached; used by chat, dashboard and call room
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${inter.variable} ${grotesk.variable}`}>
      <body>
        <ContentProvider hosts={hosts}>{children}</ContentProvider>
        <AppInstall />
      </body>
    </html>
  );
}
