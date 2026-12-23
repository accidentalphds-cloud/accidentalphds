import Link from "next/link";
import { HOSTS } from "../data/siteData.js";
import { hostSlug } from "../utils.js";

const HOST_COLORS = [
  "linear-gradient(135deg,#ff5a3c,#ff3d7f)",
  "linear-gradient(135deg,#8b5cf6,#3b82f6)",
  "linear-gradient(135deg,#2dd4bf,#0f766e)"
];

const initials = (name) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

export default function Hosts() {
  return (
    <section id="hosts" className="section section-dark">
      <div className="container">
        <div className="section-head">
          <div>
            <p className="eyebrow">Who's talking</p>
            <h2>Meet the Hosts</h2>
          </div>
        </div>
        <div className="host-grid">
          {HOSTS.map((h, i) => (
            <article key={h.name} className="host-card">
              <div className="avatar" style={{ background: HOST_COLORS[i % HOST_COLORS.length] }}>
                {h.photo ? <img src={h.photo} alt={h.name} loading="lazy" /> : initials(h.name)}
              </div>
              <h3><Link href={`/hosts/${hostSlug(h)}`} className="host-link">{h.name}</Link></h3>
              <div className="host-role">{h.role}</div>
              {h.location && <div className="host-location">📍 {h.location}</div>}
              <p className="bio">{h.bio}</p>
              <span className="host-more" aria-hidden="true">View profile →</span>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
