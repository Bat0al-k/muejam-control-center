import "server-only";

import mammoth from "mammoth";
import JSZip from "jszip";

export interface ParsedManuscriptChapter {
  chapter_num: number;
  title: string;
  paragraphs: string[];
}

export interface ParsedManuscriptResult {
  chapters: ParsedManuscriptChapter[];
  estimatedPages: number;
  wordCount: number;
}

const CHAPTER_HEADING_REGEX =
  /^(?:#{1,3}\s+.+|(?:chapter|part|prologue|epilogue)\b[^\n]{0,80}|(?:الفصل|فصل|الباب|الجزء|مقدمة|تمهيد|خاتمة)\b[^\n]{0,80})$/i;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(parseInt(dec, 10))
    );
}

function htmlToParagraphsAndTitle(html: string): {
  title: string | null;
  paragraphs: string[];
} {
  const withoutHead = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");

  const headingMatch = withoutHead.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i);
  const titleTagMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const rawHeading = headingMatch?.[1] || titleTagMatch?.[1] || "";
  const cleanedTitle =
    decodeHtmlEntities(rawHeading.replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim() || null;

  const bodyMatch = withoutHead.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const bodyHtml = bodyMatch ? bodyMatch[1] : withoutHead;

  const withBreaks = bodyHtml
    .replace(/<\/(p|div|h[1-6]|li|blockquote|section|article|tr)>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  const decoded = decodeHtmlEntities(withBreaks);
  const paragraphs = decoded
    .split(/\n{2,}/)
    .map((p) => p.replace(/[ \t\f\v]+/g, " ").replace(/\n+/g, " ").trim())
    .filter((p) => p.length > 0);

  return { title: cleanedTitle, paragraphs };
}

function splitBlockIntoParagraphs(text: string): string[] {
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!normalized) return [];

  // Prefer double-newline paragraph breaks
  const doubleSplit = normalized
    .split(/\n\s*\n+/)
    .map((p) =>
      p
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .join(" ")
    )
    .filter(Boolean);

  // If the file only used single newlines (very common in PDFs / plain TXT),
  // split by single newline when there's only 1 huge block.
  if (doubleSplit.length === 1 && normalized.includes("\n")) {
    const lines = normalized
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length > 1) {
      return lines;
    }
  }

  return doubleSplit;
}

function splitTextIntoChapters(
  rawText: string,
  fallbackTitle?: string
): ParsedManuscriptChapter[] {
  const normalized = rawText
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();

  if (!normalized) return [];

  const lines = normalized.split("\n");
  const sections: Array<{ title: string; lines: string[] }> = [];
  let current: { title: string; lines: string[] } | null = null;
  const preambleLines: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (
      trimmed.length > 0 &&
      trimmed.length <= 100 &&
      CHAPTER_HEADING_REGEX.test(trimmed)
    ) {
      if (current) {
        sections.push(current);
      }
      current = {
        title: trimmed.replace(/^#{1,3}\s+/, "").trim(),
        lines: [],
      };
    } else if (current) {
      current.lines.push(rawLine);
    } else {
      preambleLines.push(rawLine);
    }
  }

  if (current) {
    sections.push(current);
  }

  const chapters: ParsedManuscriptChapter[] = [];

  if (sections.length > 0) {
    const preambleParagraphs = splitBlockIntoParagraphs(preambleLines.join("\n"));
    if (preambleParagraphs.length > 0) {
      chapters.push({
        chapter_num: chapters.length + 1,
        title: fallbackTitle?.trim() || "مقدمة",
        paragraphs: preambleParagraphs,
      });
    }

    for (const sec of sections) {
      const paragraphs = splitBlockIntoParagraphs(sec.lines.join("\n"));
      if (paragraphs.length > 0) {
        chapters.push({
          chapter_num: chapters.length + 1,
          title: sec.title,
          paragraphs,
        });
      }
    }
  }

  if (chapters.length === 0) {
    const paragraphs = splitBlockIntoParagraphs(normalized);
    if (paragraphs.length > 0) {
      chapters.push({
        chapter_num: 1,
        title: fallbackTitle?.trim() || "الفصل الأول",
        paragraphs,
      });
    }
  }

  return chapters;
}

async function parseEpubBuffer(
  buffer: Buffer,
  fallbackTitle?: string
): Promise<ParsedManuscriptChapter[]> {
  const zip = await JSZip.loadAsync(buffer);
  const orderedPaths: string[] = [];

  try {
    const containerFile = zip.file("META-INF/container.xml");
    if (containerFile) {
      const containerXml = await containerFile.async("string");
      const rootfileMatch = containerXml.match(/full-path=["']([^"']+)["']/i);
      if (rootfileMatch?.[1]) {
        const opfPath = rootfileMatch[1];
        const opfDir = opfPath.includes("/")
          ? opfPath.slice(0, opfPath.lastIndexOf("/") + 1)
          : "";
        const opfFile = zip.file(opfPath);
        if (opfFile) {
          const opfXml = await opfFile.async("string");
          const manifestMap = new Map<string, string>();
          const itemRegex = /<item\b[^>]*>/gi;
          let match: RegExpExecArray | null;
          while ((match = itemRegex.exec(opfXml)) !== null) {
            const tag = match[0];
            const idMatch = tag.match(/\bid=["']([^"']+)["']/i);
            const hrefMatch = tag.match(/\bhref=["']([^"']+)["']/i);
            if (idMatch?.[1] && hrefMatch?.[1]) {
              manifestMap.set(idMatch[1], decodeURIComponent(hrefMatch[1]));
            }
          }

          const spineRegex = /<itemref\b[^>]*idref=["']([^"']+)["'][^>]*>/gi;
          while ((match = spineRegex.exec(opfXml)) !== null) {
            const href = manifestMap.get(match[1]);
            if (href && /\.(xhtml|html|htm)$/i.test(href)) {
              orderedPaths.push(`${opfDir}${href}`.replace(/\/+/g, "/"));
            }
          }
        }
      }
    }
  } catch (err) {
    console.warn("EPUB OPF parse fallback:", err);
  }

  if (orderedPaths.length === 0) {
    Object.keys(zip.files)
      .filter((name) => /\.(xhtml|html|htm)$/i.test(name) && !zip.files[name].dir)
      .sort()
      .forEach((name) => orderedPaths.push(name));
  }

  const chapters: ParsedManuscriptChapter[] = [];
  for (const path of orderedPaths) {
    const entry = zip.file(path);
    if (!entry) continue;
    const html = await entry.async("string");
    const { title, paragraphs } = htmlToParagraphsAndTitle(html);
    if (paragraphs.length === 0) continue;

    chapters.push({
      chapter_num: chapters.length + 1,
      title:
        title ||
        (chapters.length === 0 && fallbackTitle?.trim()) ||
        `الفصل ${chapters.length + 1}`,
      paragraphs,
    });
  }

  return chapters;
}

async function parsePdfBuffer(
  buffer: Buffer
): Promise<{ text: string; numpages: number }> {
  // Import internal implementation directly to avoid pdf-parse's debug self-test
  // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-var-requires
  const pdfParse = require("pdf-parse/lib/pdf-parse.js") as (
    dataBuffer: Buffer
  ) => Promise<{ text: string; numpages?: number }>;
  const parsed = await pdfParse(buffer);
  return {
    text: parsed.text || "",
    numpages: parsed.numpages || 0,
  };
}

export async function parseManuscriptFile(params: {
  buffer: Buffer;
  filename: string;
  mimeType?: string;
  bookTitle?: string;
}): Promise<ParsedManuscriptResult> {
  const ext = params.filename.split(".").pop()?.toLowerCase() || "";
  const mime = (params.mimeType || "").toLowerCase();

  let chapters: ParsedManuscriptChapter[] = [];
  let explicitPages = 0;

  if (ext === "pdf" || mime === "application/pdf") {
    const { text, numpages } = await parsePdfBuffer(params.buffer);
    explicitPages = numpages;
    chapters = splitTextIntoChapters(text, params.bookTitle);
  } else if (
    ext === "docx" ||
    mime ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    const result = await mammoth.extractRawText({ buffer: params.buffer });
    chapters = splitTextIntoChapters(result.value || "", params.bookTitle);
  } else if (ext === "epub" || mime === "application/epub+zip") {
    chapters = await parseEpubBuffer(params.buffer, params.bookTitle);
  } else if (
    ext === "txt" ||
    ext === "md" ||
    mime.startsWith("text/")
  ) {
    const text = params.buffer.toString("utf-8");
    chapters = splitTextIntoChapters(text, params.bookTitle);
  } else {
    throw new Error(
      `Unsupported manuscript format ".${ext || "unknown"}". Please upload PDF, DOCX, EPUB, TXT, or MD.`
    );
  }

  if (chapters.length === 0) {
    throw new Error(
      "Could not extract any readable text from the uploaded manuscript file. If it is a scanned PDF, please upload a text-based PDF, DOCX, EPUB, or TXT file."
    );
  }

  const wordCount = chapters.reduce(
    (sum, ch) =>
      sum +
      ch.paragraphs.reduce(
        (pSum, p) => pSum + p.split(/\s+/).filter(Boolean).length,
        0
      ),
    0
  );

  const estimatedPages =
    explicitPages > 0 ? explicitPages : Math.max(1, Math.ceil(wordCount / 250));

  return {
    chapters,
    estimatedPages,
    wordCount,
  };
}
