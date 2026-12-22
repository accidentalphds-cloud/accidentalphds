/** One article in a list: title, summary and how long it takes to read */
export default function ArticleCard({ article }) {
  return (
    <a className="insight-card article-card" href={`/insights/${article.slug}`}>
      <span className="card-meta">
        <span className="badge topic-tag">{article.topic}</span>
        <span>{article.reading}</span>
      </span>
      <h3>{article.title}</h3>
      <p>{article.summary}</p>
      <span className="insight-source">Read the guide →</span>
    </a>
  );
}
