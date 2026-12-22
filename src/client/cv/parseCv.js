/*
  Turn CV text lines into a structured CV:
  {
    name, headline: [..], contact: { emails, phones, location, links: [{label, url}] },
    sections: [{ key, title, kind, ... }]
  }
  kinds:
    "text"     summary paragraphs                  -> { paragraphs: [..] }
    "chips"    skills, interests, languages        -> { groups: [{ label, items: [..] }] }
    "list"     publications, presentations         -> { items: [..], labels: { "0": "Published" } } (label shown above that item)
    "timeline" education, experience, grants, ...  -> { entries: [{ title, date, sub: [..], points: [..] }] } (title "" = a plain sentence, in sub)
  All heuristics; visitors can still edit the form fields that get filled from it.
*/

import { CV_VERSION } from "./version.js";

const SECTION_MAP = [
  ["summary", "text", /^(summary|((research|personal|academic|professional|career|executive) )?(profile|summary)|about( me)?|personal statement|objective|career objective|overview|bio(graphy)?)$/],
  ["interests", "chips", /^(research interests?|areas? of interest|interests|research focus|research areas?)$/],
  ["education", "timeline", /^(education|academic (background|qualifications?|history)|qualifications?|educational background|degrees)$/],
  ["experience", "timeline", /^((research|work|professional|relevant|academic|industry|field ?work|field|laboratory|lab) experience|experience|employment( history)?|positions?( held)?|appointments|career history|research positions|field ?work|(ph\.?d\.?|doctoral|master'?s?|m\.?sc\.?|post-?doctoral|bachelor'?s?|undergraduate|graduate) research)$/],
  ["publications", "list", /^((selected |peer[- ]reviewed |journal )?publications|papers|journal articles|articles|preprints|publications and preprints)$/],
  ["presentations", "list", /^((conference )?(presentations?|talks?|posters?|abstracts|contributions)|conferences?( and workshops)?|invited talks|talks and posters|conference presentations and posters)$/],
  ["grants", "timeline", /^(grants?|funding|research funding|grants and funding)$/],
  ["awards", "timeline", /^(awards?|honou?rs?|honou?rs and awards|awards and honou?rs|fellowships?|scholarships?|achievements|awards,? fellowships( and scholarships)?|scholarships and awards|grants,? awards( and fellowships)?|awards and grants|(academic )?achievements)$/],
  ["projects", "timeline", /^((research |key |selected |academic )?projects|workshops)$/],
  ["teaching", "timeline", /^(teaching( experience)?|teaching and mentoring|mentoring)$/],
  ["training", "timeline", /^(training( and courses)?|courses|workshops|certifications?|certificates|professional development|schools and workshops)$/],
  ["outreach", "timeline", /^(outreach|science communication|public engagement|leadership|volunteering|volunteer experience|volunteering experience|service|activities|extra[- ]?curricular activit(y|ies)|co[- ]?curricular activit(y|ies)|memberships?|professional memberships?|affiliations|positions of responsibility)$/],
  ["skills", "chips", /^((technical |key |research |laboratory |computer |core )?skills|skills and expertise|expertise|tools|software|techniques|competencies|methods)$/],
  ["languages", "chips", /^languages?$/],
  ["references", "skip", /^(references|referees)$/]
];

const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const YEAR = "(?:19|20)\\d{2}(?!\\d)";
const POINT = `(?:\\b${MONTH}\\.?\\s*)?(?:\\b\\d{1,2}[./]\\s*)?${YEAR}`;
const DASH = "\\s*(?:-|–|—|to|until)\\s*";
const END = `(?:${POINT}|present|current|now|ongoing|today|date)`;
const DATE_RE = new RegExp(
  "(" +
    [
      `\\b${MONTH}\\.?\\s*['’]?\\d{2}${DASH}${END}`, // Aug. 19-May 2024
      `\\b${MONTH}\\.?${DASH}${MONTH}\\.?\\s*${YEAR}`, // Aug – Dec 2023
      `${POINT}(?:,\\s*${POINT})+`, // Dec 2019, Dec 2022
      `${POINT}(?:${DASH}${END})?`,
      `(?:since|from)\\s+${POINT}`
    ].join("|") +
    ")",
  "i"
);
const DATE_AT_END = new RegExp(`[\\s,(|–-]*(${DATE_RE.source})\\)?\\s*$`, "i");
const DATE_ONLY = new RegExp(`^\\(?${DATE_RE.source}\\)?$`, "i");

const BULLET_RE = /^\s*(?:[•▪●◦‣∙·■□➢➤►▸\-–—*]|\(?[a-z]\)|\d{1,3}[.)]\s)\s*/i;
const NUMBERED_RE = /^\s*(?:\[\d{1,3}\]|\d{1,3}[.)])\s+/;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_RE = /\(?(?:\+|00)?\d[\d\s().-]{7,}\d/g;
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s|,;<>()]+|\b(?:linkedin\.com|orcid\.org|scholar\.google\.[a-z.]+|github\.com|researchgate\.net)\/[^\s|,;<>()]+/gi;
const ORCID_RE = /\b\d{4}-\d{4}-\d{4}-\d{3}[\dX]\b/;

const norm = (s) => s.toLowerCase().replace(/’/g, "'").replace(/&/g, "and").replace(/[:.]+$/, "").replace(/\s+/g, " ").trim();
const letters = (s) => s.replace(/[^\p{L}]/gu, "");
const isAllCaps = (s) => letters(s).length >= 4 && letters(s) === letters(s).toUpperCase();

function matchSection(line) {
  const n = norm(line.replace(/\t/g, " "));
  if (n.length > 50 || n.split(" ").length > 7 || /\d/.test(n)) return null;
  // "Research Experience/master's thesis" or "Projects | Workshops": try each part too
  const candidates = [n, ...n.split(/\s*[/|]\s*/)];
  for (const c of candidates) for (const [key, kind, re] of SECTION_MAP) if (re.test(c)) return { key, kind };
  // "Outreach & Science Communication", "Teaching and Outreach": both halves are known headings
  const halves = n.split(" and ").map((h) => SECTION_MAP.find(([, , re]) => re.test(h)));
  if (halves.length === 2 && halves[0] && halves[1]) return { key: halves[0][0], kind: halves[0][1] };
  return null;
}

// Short Title Case lines ending in a typical heading word ("Fieldwork Experience", "Other Projects")
const HEADING_NOUN = /\b(experiences?|projects|workshops|activities|achievements|skills|interests|publications|awards|hono(u)?rs|education|languages|certifications|courses|training|presentations|conferences|volunteering|outreach|leadership|teaching|positions|memberships|affiliations|qualifications|grants|fellowships|scholarships)$/i;
function isTitleHeading(line) {
  const t = line.trim();
  if (t.includes("\t") || /\d|@|[.,;!?]$/.test(t) || t.length > 45) return false;
  return t.split(/\s+/).length <= 5 && /^\p{Lu}/u.test(t) && HEADING_NOUN.test(norm(t));
}

function isGenericHeading(line) {
  const t = line.replace(/:$/, "").trim();
  if (t.includes("\t") || /\d|@/.test(t)) return false;
  const words = t.split(/\s+/);
  return isAllCaps(t) && words.length <= 5 && /^[\p{L}\s&/,'’-]+$/u.test(t);
}

const titleCase = (s) =>
  s.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\bAnd\b/g, "and").replace(/\bOf\b/g, "of");

/** split "a, b (x, y); c" on separators that are not inside brackets */
function splitTopLevel(str, seps) {
  const out = [];
  let depth = 0, cur = "";
  for (const ch of str) {
    if ("([{".includes(ch)) depth++;
    if (")]}".includes(ch)) depth = Math.max(0, depth - 1);
    if (depth === 0 && seps.includes(ch)) { out.push(cur); cur = ""; } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim().replace(/^(and|&)\s+/i, "").replace(/[.;,]$/, "").trim()).filter(Boolean);
}

/* ---------- line wrap detection ---------- */
// "Supervisor: …", "Thesis: …": starts something new
const LABEL_RE = /^([^:,;\t]{2,40}):(?:\s+(.*))?$/;
const isLabel = (t) => { const m = t.match(LABEL_RE); return Boolean(m && m[1].split(" ").length <= 5); };
const openBracket = (t) => { const tail = t.slice(-60); return tail.lastIndexOf("(") > tail.lastIndexOf(")"); };
const isBullet = (t) => BULLET_RE.test(t) && !NUMBERED_RE.test(t.replace(/^\s*\d{4}/, ""));

/** What the builders need to know about the whole document */
function makeContext(rows) {
  const lens = rows.map((r) => r.text.length).sort((a, b) => a - b);
  const p85 = lens[Math.floor(lens.length * 0.85)] || 80;
  const fonts = {};
  rows.forEach((r) => { if (r.font) fonts[r.font] = (fonts[r.font] || 0) + r.text.length; });
  const bodyFont = Object.keys(fonts).sort((a, b) => fonts[b] - fonts[a])[0];
  const words = new Set(rows.flatMap((r) => r.text.toLowerCase().match(/[\p{L}-]+/gu) || []));

  // previous line was cut by the page width (long, no closing punctuation) -> next line continues it
  const wraps = (prev, cur) =>
    (prev.length >= p85 * 0.8 && !/[.:;!?]$/.test(prev)) || /^[a-z]/.test(cur) || /[,&-]$/.test(prev) || /\b(of|and|the|in|for|to|with|on|at|by|a|an)$/i.test(prev);

  // Join a wrapped line. "nanomate-" + "rials" is one word cut in two; "multi-" + "contaminant" keeps its hyphen
  const join = (a, b) => {
    const m = a.match(/(\p{L}+)-$/u);
    const next = b.match(/^\p{Ll}+/u);
    if (m && next) {
      const whole = (m[1] + next[0]).toLowerCase();
      const hyphened = `${m[1]}-${next[0]}`.toLowerCase();
      const cut = !words.has(hyphened) && (words.has(whole) || /^(ings?|ed|[ts]ions?|ments?|surements?|ity|ical|ally|ness|ability|ysis|als?|ies|ers?|acterization|gestion)$/.test(next[0]));
      return (cut ? a.slice(0, -1) : a) + b;
    }
    return /[\p{L}][–/]$/u.test(a) || /\/$/.test(a) ? a + b : `${a} ${b}`;
  };
  return { wraps, join, bodyFont };
}

/** Does this row continue the item before it? */
function continues(item, row, { wraps, bodyFont }) {
  const cur = row.text.trim();
  const { last } = item;
  if (openBracket(item.text) || /\|[^|]*:$/.test(last.text)) return true;
  if (endsWithDate(last.text)) return false;
  const placed = row.x !== undefined && item.x !== undefined;
  if (item.bullet && placed) {
    if (row.x > item.x + 3) return true; // lined up with the bullet's text
    if (row.x < item.x - 3) return false; // back at the margin
  }
  if (isLabel(cur) && !/[,&-]$/.test(last.text)) return false;
  if (cur.startsWith("(") && !/[,&-]$/.test(last.text) && !/\d/.test(cur)) return false; // "(Supervisor: …)"
  const lower = /^[a-z]/.test(cur) || /(?:[,&-]|\b(?:of|and|the|in|for|to|with|on))$/.test(last.text);
  if (lower) return true;
  const styled = row.font && row.font !== bodyFont;
  // a bold title that runs onto a second line, or a bold title after normal text
  if (styled && !item.bullet) return row.font === last.font && last.text.length > 45;
  if (endsWithDate(cur)) return false;
  return !styled && !(last.font && last.font !== bodyFont && !item.bullet) && wraps(last.text, cur);
}

/** Put wrapped lines back together: [{ text, bullet, x, date, first, last }] */
function toItems(rows, ctx) {
  const items = [];
  let pendingDate = "";
  for (const row of rows) {
    const raw = row.text.trim();
    const bullet = isBullet(raw);
    const text = raw.replace(BULLET_RE, "").trim();
    const item = items[items.length - 1];
    if (!text) continue;
    if (!bullet && item && openBracket(item.text)) {
      item.text = ctx.join(item.text, text);
      item.last = row;
      continue;
    }
    if (DATE_ONLY.test(text.replace(/\t/g, " "))) {
      const date = text.replace(/\t/g, " ");
      const own = item && !endsWithDate(item.text) && !item.date;
      if (own && item.bullet && row.x > item.x + 3) item.date = date;
      else {
        const title = [...items].reverse().find((it) => !it.bullet);
        if (item && !item.bullet && title && !items.slice(items.indexOf(title)).some((it) => it.date || endsWithDate(it.text))) title.date = date;
        else pendingDate = date;
      }
      continue;
    }
    if (!bullet && item && continues(item, row, ctx)) {
      item.text = ctx.join(item.text, text);
      item.last = row;
      continue;
    }
    items.push({ text, bullet, x: row.x, date: pendingDate, first: row, last: { ...row, text } });
    pendingDate = "";
  }
  return items;
}

/* ---------- dates ---------- */
const fullYear = (yy) => (Number(yy) > 50 ? `19${yy}` : `20${yy}`);
/** "(Aug. 19-May.2024)" -> "Aug 2019 – May 2024" */
function tidyDate(d) {
  return d
    .trim()
    .replace(/^\(|\)$/g, "")
    .replace(new RegExp(`\\b(${MONTH})\\.?\\s*['’]?(\\d{2})(?!\\d)`, "gi"), (m, mon, yy) => `${mon} ${fullYear(yy)}`)
    .replace(new RegExp(`\\b(${MONTH})\\.?\\s*(?=\\d)`, "gi"), "$1 ")
    .replace(/([\p{L}\d])\.?\s*[-–—]\s*(?=[\p{L}\d])/gu, "$1 – ")
    .trim();
}

const balanced = (t) => (t.match(/\(/g) || []).length === (t.match(/\)/g) || []).length;
const DATE_IN_BRACKETS = new RegExp(`\\s*\\((${DATE_RE.source})\\)\\.?$`, "i");

/** strict: only a date set apart from the sentence (in brackets or in its own column) */
function splitDate(line, strict = false) {
  const parts = line.split("\t").map((s) => s.trim()).filter(Boolean);
  if (parts.length > 1 && DATE_ONLY.test(parts[parts.length - 1])) {
    return { text: parts.slice(0, -1).join(" · "), date: tidyDate(parts[parts.length - 1]) };
  }
  if (parts.length > 1 && DATE_ONLY.test(parts[0])) {
    return { text: parts.slice(1).join(" · "), date: tidyDate(parts[0]) };
  }
  const flat = parts.join(" · ");
  const m = flat.match(DATE_IN_BRACKETS) || (!strict && flat.match(DATE_AT_END));
  if (m && m.index > 0) {
    const text = flat.slice(0, m.index).replace(/[\s,|·–(-]+$/, "");
    if (balanced(text)) return { text, date: tidyDate(m[1]) };
  }
  return { text: flat, date: "" };
}
function endsWithDate(line) {
  return Boolean(splitDate(line.replace(BULLET_RE, "")).date);
}

/* ---------- section builders ---------- */
function buildText(rows, { join }) {
  const text = rows.map((r) => r.text.replace(/\t/g, " ").trim()).reduce((a, b) => (a ? join(a, b) : b), "");
  return { paragraphs: [text].filter(Boolean) };
}

function buildChips(rows, ctx) {
  // Skills set out as a table: find where its second column starts
  const column = rows.map((r) => (r.text.split("\t").length === 2 ? r.starts?.find((s) => s.at > r.text.indexOf("\t")) : null)).find(Boolean);
  const left = Math.min(...rows.map((r) => r.x ?? 0));
  const lines = rows.map((r) => {
    const cut = column && !r.text.includes("\t") && r.starts?.find((s) => s.at > 0 && Math.abs(s.x - column.x) < 2);
    return cut ? { ...r, text: `${r.text.slice(0, cut.at).trim()}\t${r.text.slice(cut.at)}` } : r;
  });
  const items = [];
  for (const row of lines) {
    const prev = items[items.length - 1];
    if (column && prev && !row.text.includes("\t") && row.x > left + 20 && Math.abs(row.x - column.x) < 2) prev.text = ctx.join(prev.text, row.text.trim());
    else if (row.text.includes("\t")) items.push({ text: row.text, bullet: false, x: row.x, last: row });
    else {
      const [it] = toItems([row], ctx);
      if (!it) continue;
      if (prev && !it.bullet && continues(prev, row, ctx)) { prev.text = ctx.join(prev.text, it.text); prev.last = row; }
      else items.push(it);
    }
  }
  const groups = [];
  for (const it of items) {
    let text = it.text;
    const cells = text.split("\t");
    const m = cells.length === 2 && cells[0].split(" ").length <= 5 ? [null, cells[0].replace(/:$/, ""), cells[1]] : isLabel(text) ? text.match(LABEL_RE) : null;
    if (m) { groups.push({ label: m[1].trim(), text: m[2] || "", items: [] }); continue; }
    text = text.replace(/\t/g, ", ");
    const prev = groups[groups.length - 1];
    if (it.bullet && text.length > 45) {
      // a sentence in a bulleted list: keep it whole
      if (prev && (prev.whole || (!prev.text && !prev.items.length))) { prev.items.push(text.replace(/[.;,]$/, "")); prev.whole = true; }
      else groups.push({ label: "", text: "", items: [text.replace(/[.;,]$/, "")], whole: true });
    } else if (prev && !prev.whole && (prev.text === "" || it.bullet)) prev.text += (prev.text ? "; " : "") + text;
    else groups.push({ label: "", text, items: [] });
  }
  return {
    groups: groups
      .map((g) => {
        const sep = g.text.includes(";") ? [";"] : [",", ";", "|", "•", "·"];
        return { label: g.label, items: [...new Set([...splitTopLevel(g.text, sep), ...g.items])] };
      })
      .filter((g) => g.items.length)
  };
}

const AUTHOR_START = /^[\p{Lu}][\p{L}'’-]+,\s+(?:[\p{Lu}]\.|[\p{Lu}][\p{L}]+)/u;
const GROUP_LABEL = /^\p{Lu}[\p{L}\s-]{3,30}:?$/u; // "Published", "Under Review"
function buildList(rows, { wraps, join }) {
  const items = [];
  const labels = {};
  let prev = "";
  let fresh = true; // the next line starts a new item
  rows.forEach((row, i) => {
    const line = row.text.replace(/\t/g, " ").trim();
    const next = rows[i + 1]?.text.trim() || "";
    const ended = !items.length || /[.)]$/.test(prev) || /\/\S*\d$/.test(prev);
    if (GROUP_LABEL.test(line) && line.split(" ").length <= 4 && ended && (AUTHOR_START.test(next) || NUMBERED_RE.test(next) || BULLET_RE.test(next))) {
      labels[items.length] = line.replace(/:$/, "");
      fresh = true;
      return;
    }
    const startsNew =
      fresh ||
      NUMBERED_RE.test(line) ||
      BULLET_RE.test(line) ||
      (/[.)]$/.test(prev) && AUTHOR_START.test(line)) ||
      (!wraps(prev, line) && !line.startsWith("(") && /[.)]$/.test(prev) && /^[\p{Lu}"“]/u.test(line) && !/^https?:|^doi/i.test(line));
    const text = line.replace(NUMBERED_RE, "").replace(BULLET_RE, "");
    if (startsNew) items.push(text);
    else items[items.length - 1] = join(items[items.length - 1], text);
    fresh = false;
    prev = line;
  });
  return Object.keys(labels).length ? { items, labels } : { items };
}

function buildTimeline(rows, ctx) {
  const items = toItems(rows, ctx);
  const entries = [];
  const flat = items[0]?.bullet; // no titles, only bullets: each one is an entry of its own
  let cur = null;
  const add = (e) => entries.push((cur = { title: "", date: "", sub: [], points: [], ...e }));

  for (const it of items) {
    const strict = it.bullet && (!flat || it.text.length > 120);
    const split = splitDate(it.text, strict);
    const text = split.text.replace(/\s*[:,|]\s*$/, "");
    const date = split.date || (it.date ? tidyDate(it.date) : "");

    if (it.bullet && flat && !(it.x > items[0].x + 8)) {
      const m = text.match(/^([^:]{2,90}):\s+(.+)$/);
      if (m && m[1].split(" ").length <= 10 && balanced(m[1])) add({ title: m[1], sub: [m[2]], date });
      else if (text.length <= 90) add({ title: text, date });
      else add({ sub: [text], date });
    } else if (it.bullet && cur) cur.points.push(date ? `${text} (${date})` : text);
    else if (date || !cur || cur.points.length || (flat && !cur.title)) {
      if (!date && text.length > 140) add({ sub: [text] });
      else add({ title: text, date });
    } else cur.sub.push(text);
  }
  return { entries };
}

/* ---------- contact ---------- */
function labelForUrl(url) {
  const u = url.toLowerCase();
  if (u.includes("linkedin.")) return "LinkedIn";
  if (u.includes("scholar.google")) return "Google Scholar";
  if (u.includes("orcid.org")) return "ORCID";
  if (u.includes("github.com")) return "GitHub";
  if (u.includes("researchgate.net")) return "ResearchGate";
  if (u.includes("twitter.com") || u.includes("x.com/")) return "X / Twitter";
  return "Website";
}

function normaliseUrl(u) {
  let url = u.trim().replace(/[.,;)]+$/, "");
  if (!/^https?:\/\//i.test(url)) url = "https://" + url;
  try {
    const parsed = new URL(url);
    return /^https?:$/.test(parsed.protocol) ? parsed.href : null;
  } catch {
    return null;
  }
}

/* ---------- main ---------- */
const RULE_LINE = /^[\s_=*~.·•\-–—─━═―‐]{4,}$/; // a divider drawn with characters
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] || 0;

export function parseCv(lines, extraLinks = [], meta = []) {
  const rows = lines
    .map((l, i) => ({ text: l.replace(/\s+$/, ""), ...(meta[i] || {}) }))
    .filter((r) => r.text.trim() && !RULE_LINE.test(r.text));
  const clean = rows.map((r) => r.text);
  const ctx = makeContext(rows);

  // 1. find section headings
  // Headings are usually larger than the text: learn their size from the ones we know
  const bodySize = median(rows.map((r) => r.size || 0));
  const knownSize = median(rows.filter((r, i) => i > 0 && r.size && matchSection(r.text)).map((r) => r.size));
  const headingSize = knownSize ? (knownSize > bodySize * 1.08 ? knownSize * 0.97 : Infinity) : bodySize * 1.2 || Infinity;
  const looksLikeHeading = (r) =>
    r.size >= headingSize && /^\p{Lu}/u.test(r.text) && r.text.length <= 60 && !/[\t@]|[.,;]$/.test(r.text) && !DATE_RE.test(r.text) && !BULLET_RE.test(r.text);

  const marks = [];
  let contactSeen = false;
  rows.forEach((row, i) => {
    const line = row.text;
    if (/@/.test(line)) contactSeen = true;
    if (i === 0) return;
    const endsWithColon = /:\s*$/.test(line) && !isAllCaps(line);
    const prev = marks[marks.length - 1];
    const known = matchSection(line);
    // "Technical skills:" / "Languages:" inside a skills block are sub-labels, not new sections
    if (known && endsWithColon && known.kind === "chips" && prev && prev.kind === "chips") return;
    if (known) marks.push({ i, ...known, title: line.replace(/:\s*$/, "").replace(/\t/g, " ").trim() });
    else if ((i > 2 && !endsWithColon && (isGenericHeading(line) || isTitleHeading(line))) || ((marks.length || contactSeen) && looksLikeHeading(row)))
      marks.push({ i, key: "other", kind: "timeline", title: line.replace(/:\s*$/, "").trim() });
  });

  // 2. header block (before the first section)
  const headerEnd = marks.length ? marks[0].i : Math.min(clean.length, 6);
  const header = clean.slice(0, headerEnd);
  const allText = clean.join("\n");

  const emails = [...new Set((header.join(" ").match(EMAIL_RE) || allText.match(EMAIL_RE) || []).slice(0, 2))];
  const phones = [...new Set((header.join(" ").match(PHONE_RE) || []).map((p) => p.trim()).filter((p) => p.replace(/\D/g, "").length >= 9 && !/^(19|20)\d{2}\s*[-–]/.test(p)))].slice(0, 1);

  const urlCandidates = [...(header.join(" ").match(URL_RE) || []), ...extraLinks.filter((u) => !/^mailto:/i.test(u))];
  const orcid = allText.match(ORCID_RE);
  if (orcid) urlCandidates.push(`https://orcid.org/${orcid[0]}`);
  const seen = new Set();
  const links = [];
  for (const u of urlCandidates) {
    const url = normaliseUrl(u);
    if (!url || /doi\.org|sciencedirect|springer|wiley|elsevier|mdpi|tandfonline|acs\.org|rsc\.org|nature\.com\/articles/i.test(url)) continue;
    const label = labelForUrl(url);
    if (seen.has(label) && label !== "Website") continue;
    if (seen.has(url)) continue;
    seen.add(label); seen.add(url);
    links.push({ label, url });
    if (links.length >= 5) break;
  }

  const isContactLine = (l) => EMAIL_RE.test(l) || /(\+|00)?\d[\d\s().-]{8,}\d/.test(l) || URL_RE.test(l) || /\b(google scholar|linkedin|orcid|researchgate|github)\b/i.test(l);
  // regexes with /g keep state between .test() calls; reset them
  const contactTest = (l) => { EMAIL_RE.lastIndex = 0; URL_RE.lastIndex = 0; const r = isContactLine(l); EMAIL_RE.lastIndex = 0; URL_RE.lastIndex = 0; return r; };

  let name = "";
  const headline = [];
  let location = "";
  for (const line of header) {
    const flat = line.replace(/\t/g, " ").trim();
    if (!name) {
      const candidate = flat.replace(/^(curriculum vitae|cv|resume|résumé)\s*[:\-–]?\s*/i, "");
      if (!candidate || /^(curriculum vitae|cv|resume|résumé)$/i.test(flat)) continue;
      if (!contactTest(candidate) && candidate.split(/\s+/).length <= 6 && !/\d/.test(candidate)) {
        name = isAllCaps(candidate) ? titleCase(candidate) : candidate;
        continue;
      }
    }
    if (contactTest(flat)) continue;
    const city = flat.match(/\bin (\p{Lu}[\p{L} .'-]+, \p{Lu}[\p{L} .'-]+)$/u); // "Comenius University in Bratislava, Slovakia"
    if (!location && city && INSTITUTION_RE.test(flat)) location = city[1];
    if (!location && !INSTITUTION_RE.test(flat) && /^[\p{L} .'-]+,\s*[\p{L} .'-]+$/u.test(flat) && flat.split(/\s+/).length <= 5) {
      location = flat;
      continue;
    }
    if (headline.length < 3 && flat.length <= 140) headline.push(flat);
  }

  // 3. sections
  const sections = [];
  marks.forEach((m, idx) => {
    if (m.kind === "skip") return;
    const body = rows.slice(m.i + 1, idx + 1 < marks.length ? marks[idx + 1].i : clean.length);
    if (!body.length) return;
    const title = isAllCaps(m.title) ? titleCase(m.title) : m.title;
    const base = { key: m.key, kind: m.kind, title };
    if (m.kind === "text") sections.push({ ...base, ...buildText(body, ctx) });
    else if (m.kind === "chips") sections.push({ ...base, ...buildChips(body, ctx) });
    else if (m.kind === "list") sections.push({ ...base, ...buildList(body, ctx) });
    else sections.push({ ...base, ...buildTimeline(body, ctx) });
  });

  return { v: CV_VERSION, name, headline, contact: { emails, phones, location, links }, sections };
}

/* ---------- helpers for the form ---------- */
const INSTITUTION_RE = /(universit|institut|college|school|laborator|centre|center|academy|iiser|iit|iisc|isro|nasa|esa|cnrs|max planck)/i;

export function formFieldsFromCv(cv) {
  const text = [cv.headline.join(" "), ...cv.sections.flatMap((s) => (s.entries || []).flatMap((e) => [e.title, ...e.sub]))].join(" \n ");
  const role =
    /\b(ph\.?\s?d\.?|doctoral)\s+(student|candidate|researcher|fellow|scholar)|\bph\.?d\.?\s*\(in progress\)/i.test(text) ? "PhD student" :
    /\bpost[- ]?doc/i.test(text) ? "Postdoctoral researcher" :
    /\b(professor|lecturer|faculty)\b/i.test(text) ? "Faculty / Professor" : "";

  // Prefer a university name, then any institute/lab, from the headline and latest education/experience entry
  const chunks = [...cv.headline, ...cv.sections.filter((s) => s.key === "experience" || s.key === "education").flatMap((s) => s.entries.slice(0, 1).flatMap((e) => [e.title, ...e.sub]))]
    .flatMap((c) => c.split(/[|·,;]| - /)).map((p) => p.trim());
  const institution = chunks.find((p) => /universit/i.test(p)) || chunks.find((p) => INSTITUTION_RE.test(p)) || "";

  const interests = cv.sections.find((s) => s.key === "interests");
  const field = (interests ? interests.groups.flatMap((g) => g.items) : [])
    .slice(0, 3)
    .reduce((all, it) => (!all ? it : all.length + it.length > 160 ? all : `${all}, ${it}`), "");
  const link = cv.contact.links.find((l) => l.label === "LinkedIn") || cv.contact.links.find((l) => l.label === "Google Scholar") || cv.contact.links[0];

  return {
    name: cv.name,
    email: cv.contact.emails[0] || "",
    phone: cv.contact.phones[0] || "",
    location: cv.contact.location,
    role,
    institution,
    field,
    profile_link: link ? link.url : ""
  };
}

/** Plain-text version of the CV, sent to the hosts with the application */
export function cvToText(cv) {
  const out = [];
  out.push(cv.name, ...cv.headline);
  const c = cv.contact;
  const contact = [...c.emails, ...c.phones, c.location, ...c.links.map((l) => `${l.label}: ${l.url}`)].filter(Boolean);
  if (contact.length) out.push(contact.join(" | "));
  for (const s of cv.sections) {
    out.push("", s.title.toUpperCase());
    if (s.kind === "text") out.push(...s.paragraphs);
    if (s.kind === "chips") s.groups.forEach((g) => out.push(`${g.label ? g.label + ": " : ""}${g.items.join(", ")}`));
    if (s.kind === "list") s.items.forEach((it, i) => {
        if (s.labels?.[i]) out.push(s.labels[i]);
        out.push(`${i + 1}. ${it}`);
      });
    if (s.kind === "timeline")
      s.entries.forEach((e) => {
        const [first, ...rest] = e.title ? [e.title, ...e.sub] : e.sub;
        out.push(`- ${first || ""}${e.date ? ` (${e.date})` : ""}`);
        rest.forEach((x) => out.push(`  ${x}`));
        e.points.forEach((x) => out.push(`  • ${x}`));
      });
  }
  return out.filter((l) => l !== undefined).join("\n").trim();
}
