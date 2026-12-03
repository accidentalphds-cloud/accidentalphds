/* A clean, printable CV layout built from the parsed CV data */

const URL_SPLIT = /(https?:\/\/[^\s]+)/g;

/** Render text, turning https:// addresses (e.g. DOIs) into links */
function Linkified({ text }) {
  return text.split(URL_SPLIT).map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a key={i} href={part.replace(/[.,;)]+$/, "")} target="_blank" rel="noopener noreferrer nofollow">
        {part}
      </a>
    ) : (
      part
    )
  );
}

function Section({ s }) {
  if (s.kind === "text") {
    return s.paragraphs.map((p, i) => <p key={i} className="cv-para">{p}</p>);
  }
  if (s.kind === "chips") {
    return s.groups.map((g, i) => (
      <div key={i} className="cv-chip-group">
        {g.label && <div className="cv-chip-label">{g.label}</div>}
        <ul className="cv-chips">
          {g.items.map((it) => <li key={it}>{it}</li>)}
        </ul>
      </div>
    ));
  }
  if (s.kind === "list") {
    return (
      <ol className="cv-list">
        {s.items.map((it, i) => <li key={i}><Linkified text={it} /></li>)}
      </ol>
    );
  }
  return (
    <div className="cv-timeline">
      {s.entries.map((e, i) => (
        <div key={i} className="cv-entry">
          <div className="cv-entry-head">
            <h5>{e.title}</h5>
            {e.date && <span className="cv-date">{e.date}</span>}
          </div>
          {e.sub.map((x, j) => <p key={j} className="cv-sub"><Linkified text={x} /></p>)}
          {e.points.length > 0 && (
            <ul className="cv-points">
              {e.points.map((x, j) => <li key={j}><Linkified text={x} /></li>)}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

const SIDE_KEYS = ["interests", "skills", "languages"];

export default function CvPreview({ cv }) {
  const side = cv.sections.filter((s) => SIDE_KEYS.includes(s.key));
  const main = cv.sections.filter((s) => !SIDE_KEYS.includes(s.key));
  const { emails, phones, location, links } = cv.contact;

  return (
    <article className="cv-sheet" aria-label="CV preview">
      <header className="cv-head">
        <div className="cv-head-text">
          <h4 className="cv-name">{cv.name || "Your name"}</h4>
          {cv.headline.map((h, i) => <p key={i} className={i === 0 ? "cv-headline" : "cv-headline-sub"}>{h}</p>)}
        </div>
        <ul className="cv-contact">
          {emails.map((e) => <li key={e}><span aria-hidden="true">✉</span> <a href={`mailto:${e}`}>{e}</a></li>)}
          {phones.map((p) => <li key={p}><span aria-hidden="true">☎</span> {p}</li>)}
          {location && <li><span aria-hidden="true">⌖</span> {location}</li>}
          {links.map((l) => (
            <li key={l.url}>
              <span aria-hidden="true">↗</span>{" "}
              <a href={l.url} target="_blank" rel="noopener noreferrer nofollow">{l.label}</a>
            </li>
          ))}
        </ul>
      </header>

      <div className={`cv-body ${side.length ? "" : "cv-body-single"}`}>
        {side.length > 0 && (
          <aside className="cv-side">
            {side.map((s) => (
              <section key={s.title} className="cv-section">
                <h6 className="cv-section-title">{s.title}</h6>
                <Section s={s} />
              </section>
            ))}
          </aside>
        )}
        <div className="cv-main">
          {main.map((s) => (
            <section key={s.title} className="cv-section">
              <h6 className="cv-section-title">{s.title}</h6>
              <Section s={s} />
            </section>
          ))}
          {!main.length && !side.length && (
            <p className="cv-para">We couldn't find clear sections in this CV, but your details above were read.</p>
          )}
        </div>
      </div>
    </article>
  );
}
