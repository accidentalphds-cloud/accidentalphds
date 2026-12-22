/*
  Shows an article's text. Only these are understood, so nothing typed in the admin can break the page:
  "## " heading · "- " list · "1. " numbered list · "> " tip box · **bold** · [link](https://…)
*/
const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;

function inline(text) {
  const out = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(m[1]
      ? <strong key={m.index}>{m[1]}</strong>
      : <a key={m.index} href={m[3]} target="_blank" rel="noopener noreferrer">{m[2]}</a>);
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}

const KINDS = [["h", /^##\s+/], ["ul", /^[-*]\s+/], ["ol", /^\d+[.)]\s+/], ["tip", /^>\s?/]];

function blocks(text) {
  const list = [];
  let open = null; // the block the next line may continue
  for (const line of text.replace(/\r/g, "").split("\n").map((l) => l.trim())) {
    if (!line) { open = null; continue; }
    const [kind, mark] = KINDS.find(([, re]) => re.test(line)) || ["p"];
    const content = mark ? line.replace(mark, "") : line;
    if (open && open.kind === kind && kind !== "h") open.lines.push(content);
    else list.push((open = { kind, lines: [content] }));
  }
  return list;
}

export default function ArticleBody({ text }) {
  return (
    <div className="article-body">
      {blocks(text).map(({ kind, lines }, i) => {
        if (kind === "h") return <h2 key={i}>{inline(lines[0])}</h2>;
        if (kind === "ul" || kind === "ol") {
          const List = kind;
          return <List key={i}>{lines.map((l, j) => <li key={j}>{inline(l)}</li>)}</List>;
        }
        if (kind === "tip") return <aside key={i} className="article-tip">{inline(lines.join(" "))}</aside>;
        return <p key={i}>{inline(lines.join(" "))}</p>;
      })}
    </div>
  );
}

/** "4 min read" */
export const readingTime = (text) => `${Math.max(1, Math.round(text.split(/\s+/).length / 220))} min read`;
