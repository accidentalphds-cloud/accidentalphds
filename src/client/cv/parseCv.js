/*
  Turn CV text lines into a structured CV:
  {
    name, headline: [..], contact: { emails, phones, location, links: [{label, url}] },
    sections: [{ key, title, kind, ... }]
  }
  kinds:
    "text"     summary paragraphs                  -> { paragraphs: [..] }
    "chips"    skills, interests, languages        -> { groups: [{ label, items: [..] }] }
    "list"     publications, presentations         -> { items: [..] }
    "timeline" education, experience, grants, ...  -> { entries: [{ title, date, sub: [..], points: [..] }] }
  All heuristics; visitors can still edit the form fields that get filled from it.
*/

const SECTION_MAP = [
  ["summary", "text", /^(summary|profile|professional summary|about( me)?|personal statement|objective|career objective|overview|bio(graphy)?)$/],
  ["interests", "chips", /^(research interests?|areas? of interest|interests|research focus|research areas?)$/],
  ["education", "timeline", /^(education|academic (background|qualifications?|history)|qualifications?|educational background|degrees)$/],
  ["experience", "timeline", /^((research|work|professional|relevant|academic|industry|field ?work|field|laboratory|lab) experience|experience|employment( history)?|positions?( held)?|appointments|career history|research positions|field ?work)$/],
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
const POINT = `(?:${MONTH}\\.?\\s+)?(?:\\d{1,2}[./]\\s*)?(?:19|20)\\d{2}`;
const END = `(?:${POINT}|present|current|now|ongoing|today|date)`;
const DATE_RE = new RegExp(`(${POINT}(?:\\s*(?:-|–|—|to|until)\\s*${END})?|(?:since|from)\\s+${POINT})`, "i");
const DATE_AT_END = new RegExp(`[\\s,(|–-]*(${DATE_RE.source})\\)?\\s*$`, "i");
const DATE_ONLY = new RegExp(`^\\(?${DATE_RE.source}\\)?$`, "i");

const BULLET_RE = /^\s*(?:[•▪●◦‣∙·■□➢➤►▸\-–—*]|\(?[a-z]\)|\d{1,3}[.)]\s)\s*/i;
const NUMBERED_RE = /^\s*(?:\[\d{1,3}\]|\d{1,3}[.)])\s+/;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_RE = /\(?(?:\+|00)?\d[\d\s().-]{7,}\d/g;
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s|,;<>()]+|\b(?:linkedin\.com|orcid\.org|scholar\.google\.[a-z.]+|github\.com|researchgate\.net)\/[^\s|,;<>()]+/gi;
const ORCID_RE = /\b\d{4}-\d{4}-\d{4}-\d{3}[\dX]\b/;

const norm = (s) => s.toLowerCase().replace(/&/g, "and").replace(/[:.]+$/, "").replace(/\s+/g, " ").trim();
const letters = (s) => s.replace(/[^\p{L}]/gu, "");
const isAllCaps = (s) => letters(s).length >= 4 && letters(s) === letters(s).toUpperCase();

function matchSection(line) {
  const n = norm(line.replace(/\t/g, " "));
  if (n.length > 50 || n.split(" ").length > 7 || /\d/.test(n)) return null;
  // "Research Experience/master's thesis" or "Projects | Workshops": try each part too
  const candidates = [n, ...n.split(/\s*[/|]\s*/)];
  for (const c of candidates) for (const [key, kind, re] of SECTION_MAP) if (re.test(c)) return { key, kind };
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
function makeWrapTest(allLines) {
  const lens = allLines.map((l) => l.length).sort((a, b) => a - b);
  const p85 = lens[Math.floor(lens.length * 0.85)] || 80;
  // previous line was cut by the page width (long, no closing punctuation) -> next line continues it
  return (prev, cur) =>
    (prev.length >= p85 * 0.8 && !/[.:;!?]$/.test(prev)) || /^[a-z(]/.test(cur) || /[,&-]$/.test(prev) || /\b(of|and|the|in|for|to|with|on|at|by|a|an)$/i.test(prev);
}

function splitDate(line) {
  const parts = line.split("\t").map((s) => s.trim()).filter(Boolean);
  if (parts.length > 1 && DATE_ONLY.test(parts[parts.length - 1])) {
    return { text: parts.slice(0, -1).join(" · "), date: parts[parts.length - 1] };
  }
  if (parts.length > 1 && DATE_ONLY.test(parts[0])) {
    return { text: parts.slice(1).join(" · "), date: parts[0] };
  }
  const flat = parts.join(" · ");
  const m = flat.match(DATE_AT_END);
  if (m && m.index > 0 && flat.length - m[1].length > 3) {
    return { text: flat.slice(0, m.index).replace(/[\s,|·–-]+$/, ""), date: m[1] };
  }
  return { text: flat, date: "" };
}

/* ---------- section builders ---------- */
function buildText(lines) {
  return { paragraphs: [lines.map((l) => l.replace(/\t/g, " ")).join(" ")].filter(Boolean) };
}

function buildChips(lines, wraps) {
  const groups = [];
  let cur = null;
  for (const raw of lines) {
    const line = raw.replace(BULLET_RE, "").replace(/\t/g, ", ");
    const m = line.match(/^([^:,;]{2,40}):\s*(.*)$/);
    if (m && m[1].split(" ").length <= 5) {
      cur = { label: m[1].trim(), text: m[2] };
      groups.push(cur);
    } else if (cur && (cur.text === "" || wraps(cur.lastLine || cur.text, line))) {
      cur.text += (cur.text ? " " : "") + line;
    } else {
      cur = { label: "", text: line };
      groups.push(cur);
    }
    cur.lastLine = line;
  }
  return {
    groups: groups
      .map((g) => {
        const sep = g.text.includes(";") ? [";"] : [",", ";", "|", "•", "·"];
        return { label: g.label, items: [...new Set(splitTopLevel(g.text, sep))] };
      })
      .filter((g) => g.items.length)
  };
}

const AUTHOR_START = /^[\p{Lu}][\p{L}'’-]+,\s+(?:[\p{Lu}]\.|[\p{Lu}][\p{L}]+)/u;
function buildList(lines, wraps) {
  const items = [];
  let prev = "";
  for (const raw of lines) {
    const line = raw.replace(/\t/g, " ").trim();
    const startsNew =
      !items.length ||
      NUMBERED_RE.test(line) ||
      BULLET_RE.test(line) ||
      (/[.)]$/.test(prev) && AUTHOR_START.test(line)) ||
      (!wraps(prev, line) && /[.)]$/.test(prev) && /^[\p{Lu}"“]/u.test(line) && !/^https?:|^doi/i.test(line));
    const text = line.replace(NUMBERED_RE, "").replace(BULLET_RE, "");
    if (startsNew) items.push(text);
    else items[items.length - 1] += (items[items.length - 1].endsWith("/") ? "" : " ") + text;
    prev = line;
  }
  return { items };
}

function buildTimeline(lines, wraps) {
  const entries = [];
  let cur = null;
  let last = null; // { arr, i } last written line, for wrapped continuations
  let pendingDate = "";
  let prevRaw = "";

  for (const raw of lines) {
    const bullet = BULLET_RE.test(raw) && !NUMBERED_RE.test(raw.replace(/^\s*\d{4}/, ""));
    const clean = raw.replace(BULLET_RE, "").trim();

    if (DATE_ONLY.test(clean.replace(/\t/g, " "))) {
      const d = clean.replace(/\t/g, " ").replace(/^\(|\)$/g, "").trim();
      if (cur && !cur.date) cur.date = d;
      else pendingDate = d;
      prevRaw = raw;
      continue;
    }

    const split = splitDate(clean);
    const text = split.text.replace(/:\s*$/, "");
    const date = split.date.replace(/^\(|\)$/g, "").trim();

    if (bullet) {
      if (!cur) entries.push((cur = { title: text, date: date || pendingDate, sub: [], points: [] }));
      else cur.points.push(text);
      pendingDate = "";
      last = { arr: cur.points.length ? cur.points : null, entry: cur };
    } else if (date || !cur) {
      entries.push((cur = { title: text, date: date || pendingDate, sub: [], points: [] }));
      pendingDate = "";
      last = { title: true, entry: cur };
    } else if (last && wraps(prevRaw.replace(BULLET_RE, ""), clean)) {
      // continuation of the previous line
      if (last.arr && last.arr.length) last.arr[last.arr.length - 1] += " " + text;
      else if (last.title) cur.title += " " + text;
    } else {
      cur.sub.push(text);
      last = { arr: cur.sub, entry: cur };
    }
    prevRaw = raw;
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
export function parseCv(lines, extraLinks = []) {
  const clean = lines.map((l) => l.replace(/\s+$/, "")).filter((l) => l.trim());
  const wraps = makeWrapTest(clean);

  // 1. find section headings
  const marks = [];
  clean.forEach((line, i) => {
    if (i === 0) return;
    const endsWithColon = /:\s*$/.test(line) && !isAllCaps(line);
    const prev = marks[marks.length - 1];
    const known = matchSection(line);
    // "Technical skills:" / "Languages:" inside a skills block are sub-labels, not new sections
    if (known && endsWithColon && known.kind === "chips" && prev && prev.kind === "chips") return;
    if (known) marks.push({ i, ...known, title: line.replace(/:\s*$/, "").replace(/\t/g, " ").trim() });
    else if (i > 2 && !endsWithColon && (isGenericHeading(line) || isTitleHeading(line)))
      marks.push({ i, key: "other", kind: "timeline", title: line.trim() });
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
    if (!location && /^[\p{L} .'-]+,\s*[\p{L} .'-]+$/u.test(flat) && flat.split(/\s+/).length <= 5) {
      location = flat;
      continue;
    }
    if (headline.length < 3 && flat.length <= 140) headline.push(flat);
  }

  // 3. sections
  const sections = [];
  marks.forEach((m, idx) => {
    if (m.kind === "skip") return;
    const body = clean.slice(m.i + 1, idx + 1 < marks.length ? marks[idx + 1].i : clean.length);
    if (!body.length) return;
    const title = isAllCaps(m.title) ? titleCase(m.title) : m.title;
    const base = { key: m.key, kind: m.kind, title };
    if (m.kind === "text") sections.push({ ...base, ...buildText(body) });
    else if (m.kind === "chips") sections.push({ ...base, ...buildChips(body, wraps) });
    else if (m.kind === "list") sections.push({ ...base, ...buildList(body, wraps) });
    else sections.push({ ...base, ...buildTimeline(body, wraps) });
  });

  return { name, headline, contact: { emails, phones, location, links }, sections };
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
  const field = interests ? interests.groups.flatMap((g) => g.items).slice(0, 3).join(", ") : "";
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
    if (s.kind === "list") s.items.forEach((it, i) => out.push(`${i + 1}. ${it}`));
    if (s.kind === "timeline")
      s.entries.forEach((e) => {
        out.push(`- ${e.title}${e.date ? ` (${e.date})` : ""}`);
        e.sub.forEach((x) => out.push(`  ${x}`));
        e.points.forEach((x) => out.push(`  • ${x}`));
      });
  }
  return out.filter((l) => l !== undefined).join("\n").trim();
}
