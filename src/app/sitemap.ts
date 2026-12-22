import type { MetadataRoute } from "next";
import { SITE_URL } from "@/content/site";
import { getArticles } from "@/lib/content";

/** The public pages, for search engines. New articles are added by themselves. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const articles = await getArticles();
  return [
    { url: SITE_URL, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/insights`, changeFrequency: "weekly", priority: 0.8 },
    ...articles.map((a) => ({ url: `${SITE_URL}/insights/${a.slug}`, lastModified: a.updated_at, priority: 0.7 })),
    { url: `${SITE_URL}/privacy`, changeFrequency: "yearly" as const, priority: 0.1 }
  ];
}
