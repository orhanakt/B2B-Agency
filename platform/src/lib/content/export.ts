import "server-only";
import {
  AlignmentType,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  LevelFormat,
  Packer,
  Paragraph,
  TextRun,
  type ParagraphChild,
} from "docx";
import type { Block, Run } from "@/domain/html";

/**
 * FR-29 / NFR-21: build a .docx from the sanitised content blocks. Only standard Word
 * styles and numbering are used, so the file opens cleanly in Word 2019+ and Google Docs.
 */
export async function blocksToDocx(blocks: Block[], meta: { title: string; client: string }): Promise<Buffer> {
  const doc = new Document({
    creator: meta.client,
    title: meta.title,
    numbering: {
      config: [
        {
          reference: "ordered",
          levels: [0, 1, 2].map((level) => ({
            level,
            format: LevelFormat.DECIMAL,
            text: `%${level + 1}.`,
            alignment: AlignmentType.START,
            style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
          })),
        },
      ],
    },
    sections: [{ children: blocks.map(toParagraph) }],
  });
  return Packer.toBuffer(doc);
}

function toParagraph(block: Block): Paragraph {
  const children = block.runs.map(toChild);
  switch (block.kind) {
    case "heading":
      return new Paragraph({ heading: block.level === 2 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2, children });
    case "listItem":
      return block.ordered
        ? new Paragraph({ numbering: { reference: "ordered", level: Math.min(block.depth, 2) }, children })
        : new Paragraph({ bullet: { level: Math.min(block.depth, 2) }, children });
    default:
      return new Paragraph({ children });
  }
}

function toChild(run: Run): ParagraphChild {
  if (run.lineBreak) return new TextRun({ text: "", break: 1 });
  const text = new TextRun({ text: run.text, bold: run.bold, italics: run.italic, style: run.href ? "Hyperlink" : undefined });
  return run.href ? new ExternalHyperlink({ link: run.href, children: [text] }) : text;
}
