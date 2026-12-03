import Link from "next/link";
import { requireUser } from "@/lib/auth/current-user";
import { listMonthlySummaries } from "@/lib/reports/monthly-summary";
import { monthStart } from "@/domain/package-plan";
import { addMonths, formatMonthParam, parseMonthParam } from "@/domain/ai-usage";
import { lastEndedMonth } from "@/domain/monthly-summary";
import { PageHeader } from "@/components/admin-header";
import { MonthNav } from "@/components/month-nav";
import { DownloadIcon } from "@/components/icons";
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
    <>
      <PageHeader title={t("Monthly summaries")} subtitle={formatMonth(locale, month)}>
        <MonthNav
          prev={`?month=${formatMonthParam(addMonths(month, -1))}`}
          next={month < thisMonth ? `?month=${formatMonthParam(addMonths(month, 1))}` : undefined}
        />
      </PageHeader>

      <p className={`mb-6 rounded-lg border px-4 py-3 text-sm ${ended ? "border-line bg-sunken text-ink-2" : "border-[#f0dcae] bg-warn-soft text-warn"}`}>
        {ended
          ? t("This month has ended. Late deliveries still count toward it, so the PDF always shows the current state.")
          : t("This month is still running. The PDF is an interim summary.")}
      </p>

      <section className="panel overflow-x-auto">
        {rows.length === 0 ? (
          <p className="px-5 py-8 text-ink-2">{t("No content items for this month yet.")}</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("Client")}</th>
                <th className="text-right">{t("Delivered")}</th>
                <th className="text-right">{t("Not delivered")}</th>
                <th className="text-right">{t("Overdue")}</th>
                <th className="text-right">{t("Cancelled")}</th>
                <th>
                  <span className="sr-only">{t("Download")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ client, summary: { totals } }) => (
                <tr key={client.id}>
                  <td>
                    <Link href={`/admin/clients/${client.id}?month=${param}`} className="link font-medium">
                      {client.companyName}
                    </Link>
                  </td>
                  <td className="num">{t("{delivered} of {total}", { delivered: num(totals.delivered), total: num(totals.total) })}</td>
                  <td className="num">{num(totals.undelivered)}</td>
                  <td className={`num ${totals.overdue > 0 ? "font-medium text-danger" : ""}`}>{num(totals.overdue)}</td>
                  <td className="num">{num(totals.cancelled)}</td>
                  <td className="num">
                    <a href={`/api/clients/${client.id}/summary?month=${param}`} className="btn btn-secondary btn-sm">
                      <DownloadIcon size={15} />
                      {t("Download PDF")}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
