import { describe, expect, it } from "vitest";
import {
  exportFileName,
  htmlToBlocks,
  htmlToText,
  isBlankHtml,
  looksLikeHtml,
  sanitizeContentHtml,
  textToHtml,
} from "./html";

describe("FR-21 sanitizeContentHtml", () => {
  it("removes scripts, event handlers and javascript: links", () => {
    const dirty = `<p onclick="x()">Hi<script>alert(1)</script></p><a href="javascript:alert(1)">bad</a><img src=x onerror=alert(1)>`;
    const clean = sanitizeContentHtml(dirty);
    expect(clean).not.toMatch(/script|onclick|onerror|javascript|<img/i);
    expect(clean).toContain("<p>Hi</p>");
  });

  it("keeps the allowed formatting", () => {
    const html = `<h2>T</h2><p><strong>b</strong> <em>i</em></p><ul><li><p>one</p></li></ul><ol><li>two</li></ol>`;
    expect(sanitizeContentHtml(html)).toBe(html);
  });

  it("forces safe link attributes", () => {
    expect(sanitizeContentHtml(`<a href="https://x.test" target="_self" rel="opener">x</a>`)).toBe(
      `<a href="https://x.test" rel="noopener noreferrer nofollow" target="_blank">x</a>`,
    );
  });

  it("maps unsupported headings and tags to allowed ones", () => {
    expect(sanitizeContentHtml("<h1>A</h1><b>B</b><i>C</i>")).toBe("<h2>A</h2><strong>B</strong><em>C</em>");
  });

  it("turns plain AI text into safe paragraphs", () => {
    expect(looksLikeHtml("Hello\n\nWorld")).toBe(false);
    expect(sanitizeContentHtml(textToHtml("Satır 1\nSatır 2\n\n<script>x</script>"))).toBe(
      "<p>Satır 1<br />Satır 2</p><p>&lt;script&gt;x&lt;/script&gt;</p>",
    );
  });

  it("detects an empty editor", () => {
    expect(isBlankHtml("<p></p>")).toBe(true);
    expect(isBlankHtml("<p> </p><p><br></p>")).toBe(true);
    expect(isBlankHtml("<p>x</p>")).toBe(false);
  });
});

describe("FR-29 export", () => {
  const html =
    `<h2>Stok sayımı</h2><p>Giriş <strong>önemli</strong> &amp; <em>kısa</em>.</p>` +
    `<ul><li><p>Bir</p></li><li><p>İki</p><ul><li><p>Alt</p></li></ul></li></ul>` +
    `<ol><li><p>İlk</p></li><li><p>İkinci</p></li></ol>` +
    `<p>Bkz. <a href="https://ornek.test">site</a></p>`;

  it("builds blocks with formatting", () => {
    const blocks = htmlToBlocks(html);
    expect(blocks[0]).toEqual({ kind: "heading", level: 2, runs: [{ text: "Stok sayımı" }] });
    expect(blocks[1].runs).toContainEqual({ text: "önemli", bold: true });
    expect(blocks.filter((b) => b.kind === "listItem")).toHaveLength(5);
    expect(blocks.find((b) => b.kind === "listItem" && b.depth === 1)?.runs[0].text).toBe("Alt");
  });

  it("produces readable plain text", () => {
    expect(htmlToText(html)).toBe(
      [
        "Stok sayımı",
        "",
        "Giriş önemli & kısa.",
        "",
        "- Bir",
        "- İki",
        "  - Alt",
        "1. İlk",
        "2. İkinci",
        "",
        "Bkz. site (https://ornek.test)",
        "",
      ].join("\n"),
    );
  });

  it("makes safe file names and keeps Turkish letters", () => {
    expect(exportFileName("Stok sayımında 5 yaygın hata!", "docx")).toBe("Stok-sayımında-5-yaygın-hata.docx");
    expect(exportFileName("../../etc/passwd", "txt")).toBe("etc-passwd.txt");
    expect(exportFileName(null, "txt")).toBe("content.txt");
  });
});
