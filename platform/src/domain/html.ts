/**
 * Content HTML handling (FR-21, FR-29).
 *
 * Every content version body goes through `sanitizeContentHtml` before it is stored, so the
 * HTML rendered on the item page can only contain the formatting FR-21 allows: headings,
 * bold, italic, lists and links. Scripts, styles, event handlers and javascript: links are removed.
 */

import sanitizeHtml from "sanitize-html";
import { parseDocument } from "htmlparser2";
import type { ChildNode, Element } from "domhandler";

const ALLOWED_TAGS = ["h2", "h3", "p", "br", "strong", "em", "ul", "ol", "li", "a"];

export const MAX_CONTENT_HTML_LENGTH = 200_000;

export function sanitizeContentHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    // `rel` and `target` always come from the `a` transform below, never from the input.
    allowedAttributes: { a: ["href", "rel", "target"] },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    transformTags: {
      h1: "h2",
      h4: "h3",
      h5: "h3",
      h6: "h3",
      b: "strong",
      i: "em",
      div: "p",
      a: (tagName, attribs) => ({
        tagName,
        attribs: { href: attribs.href ?? "", rel: "noopener noreferrer nofollow", target: "_blank" },
      }),
    },
    exclusiveFilter: (frame) => frame.tag === "a" && !frame.attribs.href,
  }).trim();
}

export function looksLikeHtml(text: string): boolean {
  return /<(p|h[1-6]|ul|ol|li|strong|em|b|i|br|a)\b[^>]*>/i.test(text);
}

/** Plain text (e.g. an AI answer) → paragraphs; blank lines separate paragraphs, single newlines become <br>. */
export function textToHtml(text: string): string {
  const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return text
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escape(p).replace(/\n/g, "<br />")}</p>`)
    .join("");
}

/** True when the HTML has no visible text (e.g. an empty editor: "<p></p>"). */
export function isBlankHtml(html: string): boolean {
  return htmlToBlocks(html).every((b) => b.runs.every((r) => r.text.trim() === ""));
}

// ---------------------------------------------------------------------------
// Export model: sanitised HTML → simple blocks → .txt / .docx
// ---------------------------------------------------------------------------

export type Run = { text: string; bold?: boolean; italic?: boolean; href?: string; lineBreak?: boolean };

export type Block =
  | { kind: "heading"; level: 2 | 3; runs: Run[] }
  | { kind: "paragraph"; runs: Run[] }
  | { kind: "listItem"; ordered: boolean; depth: number; index: number; runs: Run[] };

export function htmlToBlocks(html: string): Block[] {
  const doc = parseDocument(sanitizeContentHtml(html));
  const blocks: Block[] = [];

  const walkList = (list: Element, depth: number) => {
    const ordered = list.name === "ol";
    let index = 0;
    for (const li of list.children) {
      if (!isElement(li) || li.name !== "li") continue;
      index++;
      const runs: Run[] = [];
      const nested: Element[] = [];
      for (const child of li.children) {
        if (isElement(child) && (child.name === "ul" || child.name === "ol")) nested.push(child);
        else if (isElement(child) && child.name === "p") {
          if (runs.length) runs.push({ text: "", lineBreak: true });
          runs.push(...inlineRuns(child.children, {}));
        } else runs.push(...inlineRuns([child], {}));
      }
      blocks.push({ kind: "listItem", ordered, depth, index, runs: trimRuns(runs) });
      for (const n of nested) walkList(n, depth + 1);
    }
  };

  for (const node of doc.children) {
    if (!isElement(node)) {
      const runs = trimRuns(inlineRuns([node], {}));
      if (runs.length) blocks.push({ kind: "paragraph", runs });
      continue;
    }
    switch (node.name) {
      case "h2":
      case "h3":
        blocks.push({ kind: "heading", level: node.name === "h2" ? 2 : 3, runs: trimRuns(inlineRuns(node.children, {})) });
        break;
      case "ul":
      case "ol":
        walkList(node, 0);
        break;
      default:
        blocks.push({ kind: "paragraph", runs: trimRuns(inlineRuns(node.name === "p" ? node.children : [node], {})) });
    }
  }
  return blocks;
}

function inlineRuns(nodes: ChildNode[], style: Omit<Run, "text">): Run[] {
  const runs: Run[] = [];
  for (const node of nodes) {
    if (node.type === "text") {
      if (node.data) runs.push({ ...style, text: decodeEntities(node.data) });
    } else if (isElement(node)) {
      if (node.name === "br") runs.push({ text: "", lineBreak: true });
      else if (node.name === "strong") runs.push(...inlineRuns(node.children, { ...style, bold: true }));
      else if (node.name === "em") runs.push(...inlineRuns(node.children, { ...style, italic: true }));
      else if (node.name === "a") runs.push(...inlineRuns(node.children, { ...style, href: node.attribs.href }));
      else runs.push(...inlineRuns(node.children, style));
    }
  }
  return runs;
}

function trimRuns(runs: Run[]): Run[] {
  const out = runs.filter((r) => r.lineBreak || r.text !== "");
  while (out[0]?.lineBreak) out.shift();
  while (out.at(-1)?.lineBreak) out.pop();
  return out;
}

function isElement(node: ChildNode): node is Element {
  return node.type === "tag";
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

/** Plain text for clipboard and .txt download (FR-29). Links keep their URL in brackets. */
export function blocksToText(blocks: Block[]): string {
  const runText = (runs: Run[]) =>
    runs
      .map((r) => (r.lineBreak ? "\n" : r.href && r.href !== r.text ? `${r.text} (${r.href})` : r.text))
      .join("");

  const lines: string[] = [];
  blocks.forEach((b, i) => {
    const prev = blocks[i - 1];
    const text = runText(b.runs);
    if (b.kind === "listItem") {
      if (prev && prev.kind !== "listItem") lines.push("");
      const marker = b.ordered ? `${b.index}.` : "-";
      lines.push(`${"  ".repeat(b.depth)}${marker} ${text.replace(/\n/g, `\n${"  ".repeat(b.depth + 1)}`)}`);
    } else {
      if (prev) lines.push("");
      lines.push(text);
    }
  });
  return lines.join("\n").trim() + "\n";
}

export function htmlToText(html: string): string {
  return blocksToText(htmlToBlocks(html));
}

/** A safe file name for downloads, keeping Turkish letters. */
export function exportFileName(topic: string | null, ext: "docx" | "txt"): string {
  const base = (topic ?? "content")
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return `${base || "content"}.${ext}`;
}
