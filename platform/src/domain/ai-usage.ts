/**
 * Monthly AI usage totals per client (FR-20). Pure, so the report logic is unit tested.
 */

import type { AiRequestStatus } from "./ai-limits";

export type UsageRequest = {
  clientId: string;
  clientName: string;
  status: AiRequestStatus;
  promptTokens: number | null;
  completionTokens: number | null;
  /** Prisma Decimal, number or null; converted with Number(). */
  costUsd: { toString(): string } | number | null;
};

export type UsageRow = {
  clientId: string;
  clientName: string;
  requests: number;
  succeeded: number;
  /** FAILED and TIMED_OUT together: they do not use up the FR-18 limit. */
  failed: number;
  pending: number;
  tokens: number;
  costUsd: number;
};

export function summariseUsage(requests: UsageRequest[]): { rows: UsageRow[]; total: Omit<UsageRow, "clientId" | "clientName"> } {
  const byClient = new Map<string, UsageRow>();
  for (const r of requests) {
    const row =
      byClient.get(r.clientId) ??
      ({ clientId: r.clientId, clientName: r.clientName, requests: 0, succeeded: 0, failed: 0, pending: 0, tokens: 0, costUsd: 0 } satisfies UsageRow);
    row.requests++;
    if (r.status === "SUCCEEDED") row.succeeded++;
    else if (r.status === "PENDING") row.pending++;
    else row.failed++;
    row.tokens += (r.promptTokens ?? 0) + (r.completionTokens ?? 0);
    row.costUsd += r.costUsd === null ? 0 : Number(r.costUsd.toString());
    byClient.set(r.clientId, row);
  }

  const rows = [...byClient.values()].sort((a, b) => b.costUsd - a.costUsd || a.clientName.localeCompare(b.clientName, "tr"));
  const total = rows.reduce(
    (t, r) => ({
      requests: t.requests + r.requests,
      succeeded: t.succeeded + r.succeeded,
      failed: t.failed + r.failed,
      pending: t.pending + r.pending,
      tokens: t.tokens + r.tokens,
      costUsd: t.costUsd + r.costUsd,
    }),
    { requests: 0, succeeded: 0, failed: 0, pending: 0, tokens: 0, costUsd: 0 },
  );
  return { rows, total };
}

/** Parses "2026-11" into the first day of that month (UTC); falls back to `fallback` when invalid. */
export function parseMonthParam(value: string | string[] | undefined, fallback: Date): Date {
  const v = Array.isArray(value) ? value[0] : value;
  const m = v?.match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1)) : fallback;
}

export function formatMonthParam(month: Date): string {
  return `${month.getUTCFullYear()}-${String(month.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function addMonths(month: Date, delta: number): Date {
  return new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + delta, 1));
}
