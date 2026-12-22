import { useEffect, useRef, useState } from "react";

const MAX_PAGES = 20;
const PAGE_WIDTH = 1500; // drawn large, shown at the page's width: stays sharp when zoomed in on a phone

/*
  The original CV, page by page. PDFs are drawn here (phones can't show a PDF inside a page);
  Word files can't be shown in a browser, so they get a download card.
  Give it either `file` (just chosen, not sent yet) or `url` + `info` ({ name, type, size }) of a saved one.
*/
export default function CvFile({ file = null, url = "", info = null, stamp = "" }) {
  const pagesRef = useRef(null);
  const [state, setState] = useState("loading"); // loading | ready | failed
  const [more, setMore] = useState(0);
  const name = file?.name || info?.name || "CV";
  const isPdf = file ? /\.pdf$/i.test(file.name) || file.type === "application/pdf" : info?.type === "application/pdf";

  useEffect(() => {
    if (!isPdf) return;
    let stopped = false;
    let task = null;
    const box = pagesRef.current;
    (async () => {
      try {
        const [pdfjs, data] = await Promise.all([
          import("pdfjs-dist"),
          file ? file.arrayBuffer() : fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`))))
        ]);
        if (stopped) return;
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        task = pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false });
        const pdf = await task.promise;
        const count = Math.min(pdf.numPages, MAX_PAGES);
        const drawn = [];
        for (let n = 1; n <= count && !stopped; n++) {
          const page = await pdf.getPage(n);
          const viewport = page.getViewport({ scale: PAGE_WIDTH / page.getViewport({ scale: 1 }).width });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.setAttribute("role", "img");
          canvas.setAttribute("aria-label", `${name}, page ${n} of ${pdf.numPages}`);
          await page.render({ canvas, viewport }).promise;
          page.cleanup();
          if (stopped) return;
          drawn.push(canvas);
          if (n === 1) box.replaceChildren(canvas);
          else box.append(canvas);
          setState("ready");
        }
        if (!stopped) setMore(pdf.numPages - drawn.length);
      } catch {
        if (!stopped) setState("failed");
      }
    })();
    return () => {
      stopped = true;
      task?.destroy();
    };
  }, [file, url, stamp, isPdf, name]);

  if (!isPdf) {
    return (
      <div className="cv-file-card">
        <span>📄 <strong>{name}</strong><br />Word files can&apos;t be shown here{file ? ". The hosts will get this exact file." : ", so download it to read it."}</span>
        {url && <a className="btn btn-primary btn-xs" href={url}>Download CV</a>}
      </div>
    );
  }
  return (
    <div className="cv-file">
      {state === "loading" && <p className="cv-file-note">Opening the CV…</p>}
      {state === "failed" && <p className="cv-file-note">The CV couldn&apos;t be shown here.{url && " Use the button above to open it."}</p>}
      <div ref={pagesRef} className="cv-file-pages" />
      {more > 0 && <p className="cv-file-note">{more} more page{more > 1 ? "s" : ""}: open the original to read everything.</p>}
    </div>
  );
}
