import type { NextRequest } from "next/server";
import { handle, HttpError, requireApiUser } from "@/lib/http";
import { loadMonthlySummary } from "@/lib/reports/monthly-summary";
import { renderSummaryPdf } from "@/lib/reports/summary-pdf";
import { summaryFileName } from "@/domain/monthly-summary";
import { parseMonthParam } from "@/domain/ai-usage";

/** FR-34: the Administrator downloads a client's monthly summary as a PDF (?month=2026-11). */
export const GET = handle(async (req: NextRequest, ctx: RouteContext<"/api/clients/[id]/summary">) => {
  const user = await requireApiUser();
  if (user.role !== "ADMIN") throw new HttpError(403, "FORBIDDEN_ROLE");

  const { id } = await ctx.params;
  const monthParam = req.nextUrl.searchParams.get("month") ?? undefined;
  const month = parseMonthParam(monthParam, new Date(NaN));
  if (Number.isNaN(month.getTime())) throw new HttpError(400, "INVALID_MONTH");

  const result = await loadMonthlySummary(id, month);
  if (!result) throw new HttpError(404, "NOT_FOUND");
  if (result.summary.totals.total + result.summary.totals.cancelled === 0) throw new HttpError(404, "NO_ITEMS");

  const pdf = await renderSummaryPdf(result.summary, result.client, user.locale);
  const fileName = summaryFileName(result.client.companyName, month);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${fileName.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "cache-control": "no-store",
    },
  });
});
