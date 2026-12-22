import "server-only";
import { revalidateTag } from "next/cache";
import { ARTICLE_DRAFTS } from "@/content/article-drafts";
import { nowIso } from "./data";
import { db } from "./mongo";

export interface ArticleDoc {
  _id: string; // the last part of its web address
  title: string;
  topic: string;
  summary: string;
  body: string;
  video_id: string | null;
  status: "draft" | "published";
  created_at: string;
  updated_at: string;
  published_at: string | null;
}
export const articles = () => db.collection<ArticleDoc>("articles");

/** Show a change on the public pages straight away */
export const refreshContent = () => revalidateTag("content", { expire: 0 });

/** Put the first drafts in once. Deleted ones don't come back, and edited ones are never overwritten. */
export async function addFirstDrafts() {
  const settings = db.collection("settings");
  if (await settings.findOne({ key: "article-drafts" })) return;
  const now = nowIso();
  await articles().bulkWrite(ARTICLE_DRAFTS.map(({ slug, ...a }) => ({
    updateOne: {
      filter: { _id: slug },
      update: { $setOnInsert: { ...a, status: "draft" as const, created_at: now, updated_at: now, published_at: null } },
      upsert: true
    }
  })));
  await settings.updateOne({ key: "article-drafts" }, { $set: { added_at: now } }, { upsert: true });
}

/** "How to find a PhD?" → "how-to-find-a-phd" */
export const slugify = (title: string) =>
  title.normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 80).replace(/^-+|-+$/g, "") || "article";
