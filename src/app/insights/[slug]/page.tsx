import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import InsightsShell from "@/client/insights/InsightsShell";
import ArticleBody, { readingTime } from "@/client/components/ArticleBody";
import ArticleCard from "@/client/components/ArticleCard";
import Newsletter from "@/client/components/Newsletter";
import { SITE_URL } from "@/content/site";
import { getArticles } from "@/lib/content";
import { JsonLd, ORGANIZATION, pageMeta } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };

const find = async (slug: string) => (await getArticles()).find((a) => a.slug === slug);
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** Published articles are ready-made at build time; ones published later are made on their first visit */
export async function generateStaticParams() {
  const slugs = (await getArticles()).map((a) => ({ slug: a.slug }));
  return slugs.length ? slugs : [{ slug: "__none__" }]; // Next.js needs at least one
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await find((await params).slug);
  if (!a) return { title: "Page not found | The Accidental PhDs", robots: { index: false } };
  return pageMeta({
    title: `${a.title} | The Accidental PhDs`, description: a.summary, path: `/insights/${a.slug}`,
    article: { published: a.published_at, modified: a.updated_at }
  });
}

export default function ArticlePage({ params }: Props) {
  return (
    <InsightsShell>
      <Suspense fallback={<p className="page-loading">Loading…</p>}>
        <Article params={params} />
      </Suspense>
    </InsightsShell>
  );
}

async function Article({ params }: Props) {
  const { slug } = await params;
  const all = await getArticles();
  const a = all.find((x) => x.slug === slug);
  if (!a) notFound();
  const others = all.filter((x) => x.slug !== slug);
  const more = [...others.filter((x) => x.topic === a.topic), ...others.filter((x) => x.topic !== a.topic)].slice(0, 3);
  const url = `${SITE_URL}/insights/${a.slug}`;
  return (
    <>
      <JsonLd graph={[
        {
          "@type": "Article", headline: a.title, description: a.summary, datePublished: a.published_at, dateModified: a.updated_at,
          mainEntityOfPage: url, image: a.video_id ? `https://i.ytimg.com/vi/${a.video_id}/hqdefault.jpg` : `${SITE_URL}/og.png`,
          author: { "@id": ORGANIZATION["@id"] }, publisher: { "@id": ORGANIZATION["@id"] }
        },
        ORGANIZATION,
        {
          "@type": "BreadcrumbList",
          itemListElement: [["Home", SITE_URL], ["Insights", `${SITE_URL}/insights`], [a.title, url]].map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item }))
        }
      ]} />
      <article className="article">
        <Link href="/insights" className="legal-back">← All insights</Link>
        <h1>{a.title}</h1>
        <p className="card-meta"><span className="badge topic-tag">{a.topic}</span><span>{fmtDate(a.published_at)} · {readingTime(a.body)}</span></p>
        <p className="article-summary">{a.summary}</p>
        {a.video_id && (
          <a className="article-video" href={`https://www.youtube.com/watch?v=${a.video_id}`} target="_blank" rel="noopener noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`https://i.ytimg.com/vi/${a.video_id}/mqdefault.jpg`} alt="" width="320" height="180" />
            <span><strong>Prefer to watch?</strong> This guide comes from our episode. ▶ Watch on YouTube</span>
          </a>
        )}
        <ArticleBody text={a.body} />
      </article>
      {more.length > 0 && (
        <section aria-labelledby="more">
          <h2 id="more">Keep reading</h2>
          <div className="insight-grid">{more.map((m) => <ArticleCard key={m.slug} article={{ ...m, reading: readingTime(m.body) }} />)}</div>
        </section>
      )}
      <Newsletter />
    </>
  );
}
