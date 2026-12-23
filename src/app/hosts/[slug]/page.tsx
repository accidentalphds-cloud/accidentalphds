import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import InsightsShell from "@/client/insights/InsightsShell";
import { cleanTitle, hostSlug } from "@/client/utils";
import { SITE_URL } from "@/content/site";
import { getHosts } from "@/lib/content";
import { JsonLd, ORGANIZATION, pageMeta } from "@/lib/seo";
import { getChannelVideos } from "@/lib/youtube";

type Props = { params: Promise<{ slug: string }> };
const find = async (slug: string) => (await getHosts()).find((h) => hostSlug(h) === slug);

export async function generateStaticParams() {
  return (await getHosts()).map((h) => ({ slug: hostSlug(h) }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const h = await find((await params).slug);
  if (!h) return { title: "Page not found | The Accidental PhDs", robots: { index: false } };
  return pageMeta({ title: `${h.name} | The Accidental PhDs`, description: `${h.role}. ${h.bio}`.slice(0, 157).replace(/\s+\S*$/, "…"), path: `/hosts/${hostSlug(h)}` });
}

export default function HostPage({ params }: Props) {
  return (
    <InsightsShell>
      <Suspense fallback={<p className="page-loading">Loading…</p>}>
        <Profile params={params} />
      </Suspense>
    </InsightsShell>
  );
}

/* Sections without text in src/content/seed-data.ts are left out */
async function Profile({ params }: Props) {
  const { slug } = await params;
  const [hosts, videos] = await Promise.all([getHosts(), getChannelVideos()]);
  const h = hosts.find((x) => hostSlug(x) === slug);
  if (!h) notFound();
  const url = `${SITE_URL}/hosts/${slug}`;
  const [position, university] = h.role.split(/,\s*(.+)/);
  return (
    <>
      <JsonLd graph={[
        {
          "@type": "ProfilePage", url,
          mainEntity: {
            "@type": "Person", name: h.name, jobTitle: position, description: h.bio, url, image: `${SITE_URL}${h.photo}`,
            ...(university && { affiliation: { "@type": "CollegeOrUniversity", name: university } }),
            ...(h.interests && { knowsAbout: h.interests }),
            ...(h.links && { sameAs: h.links.map(([, to]) => to) })
          }
        },
        ORGANIZATION
      ]} />
      <Link href="/#hosts" className="legal-back">← All hosts</Link>
      <header className="profile-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {h.photo && <img src={h.photo} alt={h.name} width="180" height="180" />}
        <div>
          <h1>{h.name}</h1>
          <p className="host-role">{h.role}</p>
          {h.location && <p className="host-location">📍 {h.location}</p>}
          {h.links && <p className="profile-links">{h.links.map(([label, to]) => <a key={to} href={to} target="_blank" rel="noopener noreferrer">{label} ↗</a>)}</p>}
        </div>
      </header>
      <div className="profile-body">
        <section>
          <h2>Research</h2>
          <p>{h.bio}</p>
          {h.interests && <ul className="profile-tags" aria-label="Research interests">{h.interests.map((i) => <li key={i}>{i}</li>)}</ul>}
        </section>
        {h.background && <section><h2>Academic background</h2><ul>{h.background.map((b) => <li key={b}>{b}</li>)}</ul></section>}
        {h.journey && <section><h2>The road to a PhD</h2>{h.journey.split(/\n\s*\n/).map((p) => <p key={p}>{p}</p>)}</section>}
      </div>
      {videos.length > 0 && (
        <section aria-labelledby="listen">
          <h2 id="listen">Latest from the podcast</h2>
          <div className="profile-videos">
            {videos.slice(0, 3).map((v) => (
              <a key={v.id} href={v.url} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" width="320" height="180" loading="lazy" />
                <strong>{cleanTitle(v.title)}</strong>
              </a>
            ))}
          </div>
        </section>
      )}
      <p className="profile-ask">
        <Link href="/#ask" className="btn btn-primary">Ask the hosts a question</Link>
        {hosts.filter((x) => x !== h).map((x) => <Link key={x.name} href={`/hosts/${hostSlug(x)}`} className="btn btn-ghost">Meet {x.display_name}</Link>)}
      </p>
    </>
  );
}
