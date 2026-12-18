import * as pdfjs from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import mammoth from "mammoth";
pdfjs.GlobalWorkerOptions.workerSrc = worker;

export async function extractText(file: File): Promise<string> {
  const ext = file.name.split(".").pop()?.toLowerCase();
  let text = "";
  if (ext === "txt" || ext === "md") text = await file.text();
  else if (ext === "pdf") {
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    for (let i = 1; i <= doc.numPages; i++) {
      const c = await (await doc.getPage(i)).getTextContent();
      text += c.items.map((it: any) => it.str).join(" ") + "\n\n";
    }
  } else if (ext === "docx") text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  else throw new Error("Unsupported file. Use PDF, TXT or DOCX.");
  if (text.trim().length < 20) throw new Error("No readable text found. Scanned PDFs need OCR, which isn't supported yet.");
  return text.trim();
}
export const htmlToText = (html: string) => new DOMParser().parseFromString(html, "text/html").body.innerText;
