import type { Metadata } from "next";
import { SITE_CONFIG, SITE_DESCRIPTION, SITE_URL } from "@/content/site";

const IMAGE = { url: "/og.png", width: 1200, height: 630, alt: `${SITE_CONFIG.title}: ${SITE_CONFIG.motto}` };

/** Title, description, address and sharing preview for one public page */
export function pageMeta({ title, description = SITE_DESCRIPTION, path, article }: {
  title: string; description?: string; path: string; article?: { published: string; modified: string };
}): Metadata {
  const shared = { title, description, url: path, siteName: SITE_CONFIG.title, images: [IMAGE], locale: "en_GB" };
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: article
      ? { ...shared, type: "article", publishedTime: article.published, modifiedTime: article.modified }
      : { ...shared, type: "website" },
    twitter: { card: "summary_large_image", title, description, images: [IMAGE.url] }
  };
}

export const ORGANIZATION = {
  "@type": "Organization",
  "@id": `${SITE_URL}/#organization`,
  name: SITE_CONFIG.title,
  url: SITE_URL,
  logo: `${SITE_URL}/icons/icon-512.png`,
  sameAs: [SITE_CONFIG.youtubeChannel, SITE_CONFIG.instagram, SITE_CONFIG.linkedin, SITE_CONFIG.facebook]
};

/** Facts about the page for search engines (schema.org) */
export function JsonLd({ graph }: { graph: object[] }) {
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
