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

/** Labelled groups as "Label   a, b, c"; short items as tags; sentences as a bulleted list */
function Groups({ groups }) {
  return groups.map((g, i) => {
    const long = g.items.some((it) => it.length > 60);
    if (g.label) {
      return (
        <div key={i} className="cv-row">
          <div className="cv-row-label">{g.label}</div>
          <div>{g.items.join(", ")}</div>
        </div>
      );
    }
    return (
      <ul key={i} className={long ? "cv-points" : "cv-tags"}>
        {g.items.map((it) => <li key={it}>{it}</li>)}
      </ul>
    );
  });
}

function Entry({ e }) {
  // an entry without a title is a plain sentence
  const [lead, ...sub] = e.title ? [null, ...e.sub] : e.sub;
  return (
    <div className="cv-entry">
      <div className="cv-entry-head">
        {e.title ? <h5>{e.title}</h5> : <p><Linkified text={lead || ""} /></p>}
        {e.date && <span className="cv-date">{e.date}</span>}
      </div>
      {sub.map((x, j) => <p key={j} className="cv-sub"><Linkified text={x.replace(/^\(([^()]*)\)$/, "$1")} /></p>)}
      {e.points.length > 0 && (
        <ul className="cv-points">
          {e.points.map((x, j) => <li key={j}><Linkified text={x} /></li>)}
        </ul>
      )}
    </div>
  );
}

function Section({ s }) {
  if (s.kind === "text") return s.paragraphs.map((p, i) => <p key={i}>{p}</p>);
  if (s.kind === "chips") return <Groups groups={s.groups} />;
  if (s.kind === "list") {
    return (
      <ol className="cv-list">
        {s.items.map((it, i) => (
          <li key={i}>
            {s.labels?.[i] && <div className="cv-list-label">{s.labels[i]}</div>}
            <Linkified text={it} />
          </li>
        ))}
      </ol>
    );
  }
  return <div className="cv-timeline">{s.entries.map((e, i) => <Entry key={i} e={e} />)}</div>;
}

export default function CvPreview({ cv }) {
  const { emails, phones, location, links } = cv.contact;

  return (
    <article className="cv-sheet" aria-label="CV preview">
      <header className="cv-head">
        <h4 className="cv-name">{cv.name || "Your name"}</h4>
        {cv.headline.map((h, i) => <p key={i} className={i === 0 ? "cv-headline" : "cv-headline-sub"}>{h}</p>)}
        <ul className="cv-contact">
          {emails.map((e) => <li key={e}><a href={`mailto:${e}`}>{e}</a></li>)}
          {phones.map((p) => <li key={p}>{p}</li>)}
          {location && <li>{location}</li>}
          {links.map((l) => (
            <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer nofollow">{l.label}</a></li>
          ))}
        </ul>
      </header>

      <div className="cv-body">
        {cv.sections.map((s, i) => (
          <section key={i} className="cv-section">
            <h6 className="cv-section-title">{s.title}</h6>
            <Section s={s} />
          </section>
        ))}
        {!cv.sections.length && <p>We couldn't find clear sections in this CV, but your details above were read.</p>}
      </div>
    </article>
  );
}
