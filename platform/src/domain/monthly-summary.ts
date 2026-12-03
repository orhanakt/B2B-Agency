/**
 * Monthly summary per client (FR-34, UC-6 step 3a): delivered and undelivered items of one
 * package month. Built from the items whose `periodMonth` is that month, so an item
 * delivered after the month ends still counts for the month it was planned for (FR-31).
 */

import type { ContentStatus } from "./content-status";
import type { ContentType } from "./brief";
import { isOverdue, monthStart, packageProgress } from "./package-plan";
import { addMonths, formatMonthParam } from "./ai-usage";

export type SummaryInputItem = {
  id: string;
  type: ContentType;
  topic: string | null;
  status: ContentStatus;
  plannedDate: Date | null;
  deliveredAt: Date | null;
  editorName: string | null;
};

export type SummaryItem = SummaryInputItem & {
  overdue: boolean;
  /** Delivered after its planned date. */
  late: boolean;
};

export type MonthlySummary = {
  month: Date;
  /** False while the month is still running: the summary is then an interim one. */
  ended: boolean;
  delivered: SummaryItem[];
  undelivered: SummaryItem[];
  cancelled: SummaryItem[];
  totals: { total: number; delivered: number; undelivered: number; overdue: number; cancelled: number };
  byType: Record<ContentType, { delivered: number; total: number }>;
};

const DAY = 24 * 60 * 60 * 1000;

function utcDay(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** A month has ended once the first day of the next month has started. */
export function isMonthEnded(month: Date, now: Date = new Date()): boolean {
  return now.getTime() >= addMonths(monthStart(month), 1).getTime();
}

/** The latest month that has ended: the month a summary is generated for at month end. */
export function lastEndedMonth(now: Date = new Date()): Date {
  return addMonths(monthStart(now), -1);
}

function byPlannedDate(a: SummaryItem, b: SummaryItem): number {
  const pa = a.plannedDate?.getTime() ?? Number.POSITIVE_INFINITY;
  const pb = b.plannedDate?.getTime() ?? Number.POSITIVE_INFINITY;
  return pa - pb || a.type.localeCompare(b.type) || (a.topic ?? "").localeCompare(b.topic ?? "", "tr");
}

export function buildMonthlySummary(items: SummaryInputItem[], month: Date, now: Date = new Date()): MonthlySummary {
  const enriched: SummaryItem[] = items.map((item) => ({
    ...item,
    overdue: isOverdue(item, now),
    late:
      item.status === "DELIVERED" &&
      item.deliveredAt !== null &&
      item.plannedDate !== null &&
      utcDay(item.deliveredAt) - utcDay(item.plannedDate) >= DAY,
  }));

  const delivered = enriched.filter((i) => i.status === "DELIVERED").sort(byPlannedDate);
  const cancelled = enriched.filter((i) => i.status === "CANCELLED").sort(byPlannedDate);
  const undelivered = enriched.filter((i) => i.status !== "DELIVERED" && i.status !== "CANCELLED").sort(byPlannedDate);

  const progress = packageProgress(items, now);
  const byType: MonthlySummary["byType"] = {
    LINKEDIN_POST: { delivered: 0, total: 0 },
    BLOG_ARTICLE: { delivered: 0, total: 0 },
  };
  for (const item of enriched) {
    if (item.status === "CANCELLED") continue;
    byType[item.type].total++;
    if (item.status === "DELIVERED") byType[item.type].delivered++;
  }

  return {
    month: monthStart(month),
    ended: isMonthEnded(month, now),
    delivered,
    undelivered,
    cancelled,
    totals: {
      total: progress.total,
      delivered: progress.delivered,
      undelivered: undelivered.length,
      overdue: progress.overdue,
      cancelled: cancelled.length,
    },
    byType,
  };
}

/** e.g. "ozet-Ornek-Yazilim-A-S-2026-11.pdf" style, kept readable with Unicode letters. */
export function summaryFileName(clientName: string, month: Date): string {
  const base = clientName
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `summary-${base || "client"}-${formatMonthParam(month)}.pdf`;
}
