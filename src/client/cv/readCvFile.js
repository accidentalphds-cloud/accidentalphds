/*
  Read a CV file in the visitor's browser, to fill in the form and let hosts search in it.
  People always see the original file, which is sent separately (sendCvFile in admin/backend.js).
  The PDF/Word readers are loaded only when someone actually picks a file.
*/
export const MAX_CV_BYTES = 4 * 1024 * 1024; // 4 MB: the most the website can store

export class CvReadError extends Error {}

export async function readCvFile(file) {
  const name = file.name.toLowerCase();
  if (file.size > MAX_CV_BYTES) throw new CvReadError("That file is larger than 4 MB. Please upload a smaller PDF or Word file.");
  if (name.endsWith(".doc")) throw new CvReadError("Old .doc files can't be read. Please save your CV as PDF or .docx and try again.");

  const isPdf = name.endsWith(".pdf") || file.type === "application/pdf";
  const isDocx = name.endsWith(".docx");
  if (!isPdf && !isDocx) throw new CvReadError("Please upload your CV as a PDF or Word (.docx) file.");

  let data = await file.arrayBuffer();
  try {
    let result;
    if (isPdf) {
      const [pdfjsLib, { linesFromPdf }] = await Promise.all([
        import("pdfjs-dist"),
        import("./extractLines.js")
      ]);
      pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs"; // copied into public/ by scripts/copy-pdf-worker.mjs
      result = await linesFromPdf(pdfjsLib, new Uint8Array(data));
    } else {
      const { linesFromDocx } = await import("./extractLines.js");
      result = linesFromDocx(data);
    }
    if (result.lines.join("").replace(/\s/g, "").length < 40) {
      if (!isPdf) throw new CvReadError("This Word file looks empty.");
      return { lines: [], links: [], meta: [] }; // a scan: nothing to fill in, but the hosts can still read it
    }
    return result; // { lines, links, meta }
  } catch (err) {
    if (err instanceof CvReadError) throw err;
    throw new CvReadError("Sorry, we couldn't read that file. It may be damaged or password-protected.");
  } finally {
    data = null; // drop the file's bytes
  }
}
