/*
  Turn a CV file into plain text lines.
  Pure functions (no browser-only APIs except DOMParser for DOCX), so they can be tested in Node too.
  Text on the same row that is far apart (e.g. a title on the left and dates on the right)
  is kept on one line, separated by a tab.
*/
import { unzipSync, strFromU8 } from "fflate";

/* ---------------- PDF ---------------- */
/** Returns { lines, links } where links are the web addresses behind clickable text */
export async function linesFromPdf(pdfjsLib, data) {
  const task = pdfjsLib.getDocument({ data, isEvalSupported: false });
  const lines = [];
  const links = [];
  try {
    const pdf = await task.promise;
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const { items } = await page.getTextContent();
      for (const a of await page.getAnnotations()) if (a.url) links.push(a.url);
      const rows = [];
      for (const it of items) {
        if (!it.str || !it.str.trim()) continue;
        const x = it.transform[4];
        const y = it.transform[5];
        const h = Math.abs(it.transform[3]) || it.height || 10;
        let row = rows.find((r) => Math.abs(r.y - y) <= Math.max(2, h * 0.35));
        if (!row) rows.push((row = { y, h, items: [] }));
        row.items.push({ x, w: it.width || 0, str: it.str, h });
      }
      rows.sort((a, b) => b.y - a.y);
      for (const row of rows) {
        row.items.sort((a, b) => a.x - b.x);
        let text = "";
        let prevEnd = null;
        for (const it of row.items) {
          if (prevEnd !== null) {
            const gap = it.x - prevEnd;
            if (gap > it.h * 2.5) text += "\t";
            else if (gap > it.h * 0.15 && !text.endsWith(" ") && !it.str.startsWith(" ")) text += " ";
          }
          text += it.str;
          prevEnd = it.x + it.w;
        }
        lines.push(text.replace(/[  ]+/g, " ").trim());
      }
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }
  return { lines: lines.filter(Boolean), links };
}

/* ---------------- DOCX ---------------- */
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";

function paragraphText(p) {
  let out = "";
  const walk = (node) => {
    for (const c of node.childNodes) {
      if (c.nodeType !== 1) continue;
      if (c.namespaceURI === W) {
        if (c.localName === "t") out += c.textContent;
        else if (c.localName === "tab") out += "\t";
        else if (c.localName === "br" || c.localName === "cr") out += "\n";
        else if (c.localName === "txbxContent" || c.localName === "p") continue; // nested text boxes
        else walk(c);
      } else walk(c);
    }
  };
  walk(p);
  const isListItem = p.getElementsByTagNameNS(W, "numPr").length > 0;
  return { text: out, isListItem };
}

function blockLines(node, lines) {
  for (const c of node.childNodes) {
    if (c.nodeType !== 1 || c.namespaceURI !== W) continue;
    if (c.localName === "p") {
      const { text, isListItem } = paragraphText(c);
      for (const part of text.split("\n")) {
        const t = part.replace(/[  ]+/g, " ").trim();
        if (t) lines.push(isListItem ? `• ${t}` : t);
      }
    } else if (c.localName === "tbl") {
      for (const tr of c.getElementsByTagNameNS(W, "tr")) {
        const cells = [...tr.childNodes].filter((n) => n.nodeType === 1 && n.localName === "tc");
        const cellLines = cells.map((tc) => {
          const l = [];
          blockLines(tc, l);
          return l;
        });
        // Simple rows (one line per cell) become one tab-separated line: "Title<TAB>2019 – 2023"
        if (cellLines.every((l) => l.length <= 1)) {
          const t = cellLines.map((l) => l[0] || "").filter(Boolean).join("\t");
          if (t) lines.push(t);
        } else cellLines.forEach((l) => lines.push(...l));
      }
    } else if (c.localName === "sdt" || c.localName === "sdtContent" || c.localName === "body") {
      blockLines(c, lines);
    }
  }
}

/** Returns { lines, links } */
export function linesFromDocx(data) {
  const files = unzipSync(new Uint8Array(data), {
    filter: (f) => f.name === "word/document.xml" || f.name === "word/_rels/document.xml.rels"
  });
  const xml = files["word/document.xml"];
  if (!xml) throw new Error("NOT_DOCX");
  const doc = new DOMParser().parseFromString(strFromU8(xml), "application/xml");
  const body = doc.getElementsByTagNameNS(W, "body")[0];
  const lines = [];
  if (body) blockLines(body, lines);
  // Web addresses behind hyperlinks
  const links = [];
  const rels = files["word/_rels/document.xml.rels"];
  if (rels) {
    const relDoc = new DOMParser().parseFromString(strFromU8(rels), "application/xml");
    for (const r of relDoc.getElementsByTagName("Relationship")) {
      if (r.getAttribute("TargetMode") === "External" && /hyperlink$/.test(r.getAttribute("Type") || "")) {
        links.push(r.getAttribute("Target"));
      }
    }
  }
  return { lines, links };
}
