import { PATHS } from "@/content/site";

/** Right after the top of the page: visitors find what fits where they are now */
export default function StartHere() {
  return (
    <section id="start" className="section section-start">
      <div className="container">
        <div className="section-head">
          <div>
            <p className="eyebrow">Start here</p>
            <h2>Where are you on the road?</h2>
            <p className="section-sub">Pick your stage and start with the episodes that help most.</p>
          </div>
        </div>
        <div className="path-grid">
          {PATHS.map((p, i) => (
            <article key={p.title} className="path-card">
              <span className="path-num" aria-hidden="true">{i + 1}</span>
              <h3>{p.title}</h3>
              <p>{p.text}</p>
              <ul>
                {p.videos.map(([id, label]) => (
                  <li key={id}>
                    <a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener noreferrer"><span aria-hidden="true">▶</span> {label}</a>
                  </li>
                ))}
              </ul>
              <a className="path-more" href={`/insights?topic=${encodeURIComponent(p.topic)}`}>Read the insights →</a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
