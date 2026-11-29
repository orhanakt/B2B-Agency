/**
 * Monthly package planning and progress (FR-11, FR-12, FR-31 .. FR-33, UC-2).
 */

import type { ContentStatus } from "./content-status";
import type { ContentType } from "./brief";
import { tk } from "../i18n/translate";

/** First day of the month, in UTC, so it maps cleanly to a Postgres DATE column. */
export function monthStart(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

export function validatePackage(input: { linkedinPosts: number; blogArticles: number }): string | null {
  const { linkedinPosts, blogArticles } = input;
  if (!Number.isInteger(linkedinPosts) || !Number.isInteger(blogArticles) || linkedinPosts < 0 || blogArticles < 0) {
    return tk("Quantities must be whole numbers of zero or more");
  }
  if (linkedinPosts === 0 && blogArticles === 0) {
    return tk("A package needs at least one content item");
  }
  return null;
}

export function isPackageActiveIn(
  pkg: { startMonth: Date; endMonth: Date | null },
  month: Date,
): boolean {
  const m = monthStart(month).getTime();
  return monthStart(pkg.startMonth).getTime() <= m && (pkg.endMonth === null || monthStart(pkg.endMonth).getTime() >= m);
}

/** Items to create with status PLANNED on the first day of the package month (FR-12). */
export function planMonthlyItems(
  pkg: { linkedinPosts: number; blogArticles: number },
  month: Date,
): { type: ContentType; periodMonth: Date }[] {
  const periodMonth = monthStart(month);
  return [
    ...Array.from({ length: pkg.linkedinPosts }, () => ({ type: "LINKEDIN_POST" as const, periodMonth })),
    ...Array.from({ length: pkg.blogArticles }, () => ({ type: "BLOG_ARTICLE" as const, periodMonth })),
  ];
}

export type ProgressItem = {
  status: ContentStatus;
  plannedDate: Date | null;
};

/** Not delivered by its planned date (FR-33). Cancelled items are never overdue. */
export function isOverdue(item: ProgressItem, today: Date = new Date()): boolean {
  if (!item.plannedDate || item.status === "DELIVERED" || item.status === "CANCELLED") return false;
  return item.plannedDate.getTime() < dayStart(today).getTime();
}

function dayStart(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/**
 * Package progress for one client and one month (FR-32). Callers pass the items whose
 * `periodMonth` is that month, so late deliveries still count for the month they were
 * planned for (FR-31).
 */
export function packageProgress(items: ProgressItem[], today: Date = new Date()) {
  const byStatus = {} as Record<ContentStatus, number>;
  let overdue = 0;
  for (const item of items) {
    byStatus[item.status] = (byStatus[item.status] ?? 0) + 1;
    if (isOverdue(item, today)) overdue++;
  }
  const cancelled = byStatus.CANCELLED ?? 0;
  return {
    delivered: byStatus.DELIVERED ?? 0,
    /** Cancelled items no longer count toward what the client is owed. */
    total: items.length - cancelled,
    overdue,
    byStatus,
  };
}
