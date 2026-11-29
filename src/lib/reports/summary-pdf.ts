import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import type { MonthlySummary, SummaryItem } from "@/domain/monthly-summary";
import { CONTENT_TYPE_LABEL, STATUS_LABEL } from "@/domain/status-labels";
import { formatDateTime, formatMonth, intlLocale, makeT, type Locale } from "@/i18n/translate";

/**
 * FR-34: renders a monthly summary as an A4 PDF. DejaVu Sans is embedded so Turkish
 * letters (ğ, ş, ı, İ …) print correctly; the built-in PDF fonts cannot show them.
 */

const FONT_DIR = path.join(process.cwd(), "assets", "fonts");
let fonts: { regular: Buffer; bold: Buffer } | null = null;
function loadFonts() {
  fonts ??= {
    regular: readFileSync(path.join(FONT_DIR, "DejaVuSans.ttf")),
    bold: readFileSync(path.join(FONT_DIR, "DejaVuSans-Bold.ttf")),
  };
  return fonts;
}

const MARGIN = 50;
const GREY = "#52525b";
const LINE = "#e4e4e7";
const RED = "#b91c1c";

type Column = { title: string; width: number; cell: (item: SummaryItem) => string; color?: (item: SummaryItem) => string | undefined };

export async function renderSummaryPdf(
  summary: MonthlySummary,
  client: { companyName: string },
  locale: Locale,
  now: Date = new Date(),
): Promise<Buffer> {
  const t = makeT(locale);
  const { regular, bold } = loadFonts();
  const monthLabel = formatMonth(locale, summary.month);
  const title = t("Monthly summary");

  const doc = new PDFDocument({
    size: "A4",
    margin: MARGIN,
    // A path, so pdfkit never loads its built-in Helvetica (no Turkish letters).
    font: path.join(FONT_DIR, "DejaVuSans.ttf"),
    bufferPages: true,
    info: { Title: `${title}: ${client.companyName} · ${monthLabel}`, Author: "Content Workspace" },
  });
  doc.registerFont("regular", regular);
  doc.registerFont("bold", bold);

  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const width = doc.page.width - 2 * MARGIN;
  const day = (d: Date | null, timeZone = "UTC") =>
    d ? d.toLocaleDateString(intlLocale(locale), { day: "2-digit", month: "2-digit", year: "numeric", timeZone }) : "—";

  // Heading
  doc.font("bold").fontSize(18).fillColor("black").text(title);
  doc.font("regular").fontSize(13).text(`${client.companyName} · ${monthLabel}`);
  doc.moveDown(0.3).fontSize(9).fillColor(GREY);
  doc.text(
    summary.ended
      ? t("Month ended. Generated {date}.", { date: formatDateTime(locale, now) })
      : t("Month in progress: interim summary, generated {date}.", { date: formatDateTime(locale, now) }),
  );
  doc.moveDown(1);

  // Key figures
  const { totals, byType } = summary;
  const figures: [string, string][] = [
    [t("Delivered"), t("{delivered} of {total}", { delivered: totals.delivered, total: totals.total })],
    [t("Not delivered"), String(totals.undelivered)],
    [t("Overdue"), String(totals.overdue)],
    [t("Cancelled"), String(totals.cancelled)],
  ];
  const boxW = width / figures.length;
  const boxY = doc.y;
  figures.forEach(([label, value], i) => {
    const x = MARGIN + i * boxW;
    doc.roundedRect(x + 2, boxY, boxW - 4, 46, 4).strokeColor(LINE).stroke();
    doc.font("regular").fontSize(8).fillColor(GREY).text(label, x + 10, boxY + 8, { width: boxW - 20 });
    doc.font("bold").fontSize(14).fillColor(label === t("Overdue") && totals.overdue > 0 ? RED : "black");
    doc.text(value, x + 10, boxY + 22, { width: boxW - 20 });
  });
  doc.x = MARGIN;
  doc.y = boxY + 56;
  doc.font("regular").fontSize(9).fillColor(GREY);
  doc.text(
    (Object.keys(byType) as (keyof typeof byType)[])
      .filter((type) => byType[type].total > 0)
      .map((type) =>
        `${t(CONTENT_TYPE_LABEL[type])}: ${t("{delivered} of {total} delivered", { delivered: byType[type].delivered, total: byType[type].total })}`,
      )
      .join("   ·   "),
  );
  doc.moveDown(1.2);

  const topic = (i: SummaryItem) => i.topic ?? t("No topic yet");
  const type = (i: SummaryItem) => t(CONTENT_TYPE_LABEL[i.type]);

  table(doc, t("Delivered ({count})", { count: summary.delivered.length }), summary.delivered, t("Nothing delivered in this month."), [
    { title: t("Planned date"), width: 0.13, cell: (i) => day(i.plannedDate) },
    { title: t("Type"), width: 0.15, cell: type },
    { title: t("Topic"), width: 0.34, cell: topic },
    { title: t("Editor"), width: 0.14, cell: (i) => i.editorName ?? "—" },
    {
      title: t("Delivered on"),
      width: 0.24,
      cell: (i) => (i.late ? `${day(i.deliveredAt, "Europe/Istanbul")} (${t("late")})` : day(i.deliveredAt, "Europe/Istanbul")),
      color: (i) => (i.late ? RED : undefined),
    },
  ]);

  table(doc, t("Not delivered ({count})", { count: summary.undelivered.length }), summary.undelivered, t("Every item of this month was delivered."), [
    { title: t("Planned date"), width: 0.13, cell: (i) => day(i.plannedDate) },
    { title: t("Type"), width: 0.15, cell: type },
    { title: t("Topic"), width: 0.34, cell: topic },
    { title: t("Editor"), width: 0.14, cell: (i) => i.editorName ?? "—" },
    {
      title: t("Status"),
      width: 0.24,
      cell: (i) => (i.overdue ? `${t(STATUS_LABEL[i.status].label)} · ${t("Overdue")}` : t(STATUS_LABEL[i.status].label)),
      color: (i) => (i.overdue ? RED : undefined),
    },
  ]);

  if (summary.cancelled.length > 0) {
    table(doc, t("Cancelled ({count})", { count: summary.cancelled.length }), summary.cancelled, "", [
      { title: t("Planned date"), width: 0.13, cell: (i) => day(i.plannedDate) },
      { title: t("Type"), width: 0.15, cell: type },
      { title: t("Topic"), width: 0.72, cell: topic },
    ]);
  }

  doc.moveDown(0.5).font("regular").fontSize(8).fillColor(GREY);
  doc.text(t("Items delivered after the month ends still count toward the month they were planned for (FR-31)."), MARGIN, doc.y, { width });

  // Footer with page numbers on every page.
  const range = doc.bufferedPageRange();
  for (let p = range.start; p < range.start + range.count; p++) {
    doc.switchToPage(p);
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0; // writing below the margin must not open a new page
    doc.font("regular").fontSize(8).fillColor(GREY);
    doc.text(
      `${client.companyName} · ${monthLabel} · ${t("Page {page} of {pages}", { page: p - range.start + 1, pages: range.count })}`,
      MARGIN,
      doc.page.height - 32,
      { width, align: "center", lineBreak: false },
    );
    doc.page.margins.bottom = bottom;
  }

  doc.end();
  return done;
}

function table(doc: PDFKit.PDFDocument, heading: string, items: SummaryItem[], empty: string, columns: Column[]) {
  const width = doc.page.width - 2 * MARGIN;
  const widths = columns.map((c) => c.width * width);
  const pad = 4;
  const limit = () => doc.page.height - doc.page.margins.bottom;

  const row = (cells: string[], opts: { bold?: boolean; colors?: (string | undefined)[]; fill?: string }) => {
    doc.font(opts.bold ? "bold" : "regular").fontSize(9);
    const height = Math.max(...cells.map((c, i) => doc.heightOfString(c, { width: widths[i] - 2 * pad }))) + 2 * pad;
    if (doc.y + height > limit()) {
      doc.addPage();
      if (!opts.bold) row(columns.map((c) => c.title), { bold: true, fill: "#f4f4f5" });
      doc.font(opts.bold ? "bold" : "regular").fontSize(9);
    }
    const y = doc.y;
    if (opts.fill) doc.rect(MARGIN, y, width, height).fill(opts.fill);
    let x = MARGIN;
    cells.forEach((cell, i) => {
      doc.fillColor(opts.colors?.[i] ?? "black").text(cell, x + pad, y + pad, { width: widths[i] - 2 * pad });
      x += widths[i];
    });
    doc.moveTo(MARGIN, y + height).lineTo(MARGIN + width, y + height).lineWidth(0.5).strokeColor(LINE).stroke();
    doc.x = MARGIN;
    doc.y = y + height;
  };

  if (doc.y + 60 > limit()) doc.addPage();
  doc.font("bold").fontSize(12).fillColor("black").text(heading, MARGIN, doc.y);
  doc.moveDown(0.3);
  if (items.length === 0) {
    doc.font("regular").fontSize(9).fillColor(GREY).text(empty, MARGIN, doc.y);
  } else {
    row(columns.map((c) => c.title), { bold: true, fill: "#f4f4f5" });
    for (const item of items) {
      row(columns.map((c) => c.cell(item)), { colors: columns.map((c) => c.color?.(item)) });
    }
  }
  doc.moveDown(1.2);
}
