import Link from "next/link";
import { requireUser } from "@/lib/auth/current-user";
import { listMonthlySummaries } from "@/lib/reports/monthly-summary";
import { monthStart } from "@/domain/package-plan";
import { addMonths, formatMonthParam, parseMonthParam } from "@/domain/ai-usage";
import { lastEndedMonth } from "@/domain/monthly-summary";
import { PageHeader } from "@/components/admin-header";
import { getT } from "@/i18n/server";
import { formatMonth, formatNumber } from "@/i18n/translate";

/** FR-34: per-client monthly summaries of delivered and undelivered items, downloadable as PDF. */
export default async function SummariesPage(props: PageProps<"/admin/summaries">) {
  const { t, locale } = await getT();
  const num = (n: number) => formatNumber(locale, n);
  await requireUser(["ADMIN"]);
  const { month: monthParam } = await props.searchParams;
  const thisMonth = monthStart(new Date());
  // At the end of a month the summary of that month is what matters, so it is the default.
  const month = parseMonthParam(monthParam, lastEndedMonth());
  const rows = await listMonthlySummaries(month);
  const ended = month < thisMonth;
  const param = formatMonthParam(month);

  return (
    <main className="mx-auto w-full max-w-5xl p-6">
      <PageHeader title={t("Monthly summaries")} subtitle={formatMonth(locale, month)}>
        <nav className="flex gap-2 text-sm" aria-label={t("Month")}>
          <Link href={`?month=${formatMonthParam(addMonths(month, -1))}`} className="rounded-md border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100">
            ← {t("Previous")}
          </Link>
          {month < thisMonth && (
            <Link href={`?month=${formatMonthParam(addMonths(month, 1))}`} className="rounded-md border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100">
              {t("Next")} →
            </Link>
          )}
        </nav>
      </PageHeader>

      <p className={`mb-4 rounded-lg px-4 py-3 text-sm ${ended ? "bg-zinc-100 text-zinc-700" : "bg-amber-50 text-amber-900"}`}>
        {ended
          ? t("This month has ended. Late deliveries still count toward it, so the PDF always shows the current state.")
          : t("This month is still running. The PDF is an interim summary.")}
      </p>

      <section className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        {rows.length === 0 ? (
          <p className="px-4 py-6 text-zinc-600">{t("No content items for this month yet.")}</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-zinc-600">
              <tr>
                <th className="px-4 py-2 font-medium">{t("Client")}</th>
                <th className="px-4 py-2 text-right font-medium">{t("Delivered")}</th>
                <th className="px-4 py-2 text-right font-medium">{t("Not delivered")}</th>
                <th className="px-4 py-2 text-right font-medium">{t("Overdue")}</th>
                <th className="px-4 py-2 text-right font-medium">{t("Cancelled")}</th>
                <th className="px-4 py-2 font-medium">
                  <span className="sr-only">{t("Download")}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 tabular-nums">
              {rows.map(({ client, summary: { totals } }) => (
                <tr key={client.id}>
                  <td className="px-4 py-2">
                    <Link href={`/admin/clients/${client.id}?month=${param}`} className="hover:underline">
                      {client.companyName}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-right">{t("{delivered} of {total}", { delivered: num(totals.delivered), total: num(totals.total) })}</td>
                  <td className="px-4 py-2 text-right">{num(totals.undelivered)}</td>
                  <td className={`px-4 py-2 text-right ${totals.overdue > 0 ? "font-medium text-red-700" : ""}`}>{num(totals.overdue)}</td>
                  <td className="px-4 py-2 text-right">{num(totals.cancelled)}</td>
                  <td className="px-4 py-2 text-right">
                    <a
                      href={`/api/clients/${client.id}/summary?month=${param}`}
                      className="rounded-md border border-zinc-300 px-3 py-1 whitespace-nowrap hover:bg-zinc-100"
                    >
                      {t("Download PDF")}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
