import Link from "next/link";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { getAiSettings } from "@/lib/settings";
import { monthStart } from "@/domain/package-plan";
import { addMonths, formatMonthParam, parseMonthParam, summariseUsage } from "@/domain/ai-usage";
import { PageHeader } from "@/components/admin-header";
import { MonthNav } from "@/components/month-nav";
import { getT } from "@/i18n/server";
import { formatDateTime, formatMonth, formatNumber } from "@/i18n/translate";

const usd = (n: number) => `$${n.toFixed(2)}`;

/** FR-20: monthly AI request totals per client, for the Administrator. */
export default async function AiUsagePage(props: PageProps<"/admin/ai-usage">) {
  const { t, locale } = await getT();
  const num = (n: number) => formatNumber(locale, n);
  await requireUser(["ADMIN"]);
  const { month: monthParam } = await props.searchParams;
  const thisMonth = monthStart(new Date());
  const month = parseMonthParam(monthParam, thisMonth);
  const next = addMonths(month, 1);

  const [requests, recent, settings] = await Promise.all([
    db.aiRequest.findMany({
      where: { requestedAt: { gte: month, lt: next } },
      select: {
        status: true,
        promptTokens: true,
        completionTokens: true,
        costUsd: true,
        contentItem: { select: { client: { select: { id: true, companyName: true } } } },
      },
    }),
    db.aiRequest.findMany({
      where: { requestedAt: { gte: month, lt: next } },
      orderBy: { requestedAt: "desc" },
      take: 20,
      select: {
        id: true,
        requestedAt: true,
        status: true,
        errorCode: true,
        topic: true,
        contentItemId: true,
        editor: { select: { name: true } },
        contentItem: { select: { client: { select: { companyName: true } } } },
      },
    }),
    getAiSettings(),
  ]);

  const { rows, total } = summariseUsage(
    requests.map((r) => ({
      clientId: r.contentItem.client.id,
      clientName: r.contentItem.client.companyName,
      status: r.status,
      promptTokens: r.promptTokens,
      completionTokens: r.completionTokens,
      costUsd: r.costUsd,
    })),
  );

  const monthLabel = formatMonth(locale, month);

  return (
    <>
      <PageHeader title={t("AI usage")} subtitle={[monthLabel, t("model {name}", { name: settings.model })]}>
        <MonthNav
          prev={`?month=${formatMonthParam(addMonths(month, -1))}`}
          next={month < thisMonth ? `?month=${formatMonthParam(next)}` : undefined}
        />
      </PageHeader>

      <dl className="panel mb-8 grid grid-cols-2 divide-line sm:grid-cols-4 sm:divide-x">
        {[
          [t("Requests"), num(total.requests)],
          [t("Succeeded"), num(total.succeeded)],
          [t("Failed / timed out"), num(total.failed)],
          [t("Estimated cost"), usd(total.costUsd)],
        ].map(([label, value]) => (
          <div key={label} className="border-line px-5 py-4 [&:nth-child(-n+2)]:border-b sm:[&:nth-child(-n+2)]:border-b-0">
            <dt className="text-[13px] text-ink-2">{label}</dt>
            <dd className="mt-1 font-serif text-[1.75rem] leading-tight font-medium tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <section className="panel mb-8 overflow-x-auto">
        <h2 className="panel-head panel-title">{t("Per client")}</h2>
        {rows.length === 0 ? (
          <p className="px-5 py-8 text-ink-2">{t("No AI requests in this month.")}</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("Client")}</th>
                <th className="text-right">{t("Requests")}</th>
                <th className="text-right">{t("Succeeded")}</th>
                <th className="text-right">{t("Failed")}</th>
                <th className="text-right">{t("Tokens")}</th>
                <th className="text-right">{t("Cost")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.clientId}>
                  <td>{r.clientName}</td>
                  <td className="num">{num(r.requests)}</td>
                  <td className="num">{num(r.succeeded)}</td>
                  <td className="num">{num(r.failed)}</td>
                  <td className="num">{num(r.tokens)}</td>
                  <td className="num">{usd(r.costUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel overflow-x-auto">
        <h2 className="panel-head panel-title">{t("Latest requests")}</h2>
        {recent.length === 0 ? (
          <p className="px-5 py-8 text-ink-2">{t("Nothing yet.")}</p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("Time")}</th>
                <th>{t("Client")}</th>
                <th>{t("Content item")}</th>
                <th>{t("Editor")}</th>
                <th>{t("Result")}</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap text-ink-2">{formatDateTime(locale, r.requestedAt)}</td>
                  <td>{r.contentItem.client.companyName}</td>
                  <td>
                    <Link href={`/items/${r.contentItemId}`} className="link">
                      {r.topic}
                    </Link>
                  </td>
                  <td>{r.editor.name}</td>
                  <td>
                    {r.status === "SUCCEEDED" ? (
                      <span className="badge bg-success-soft text-success">{t("Success")}</span>
                    ) : r.status === "PENDING" ? (
                      <span className="badge bg-sunken text-ink-2">{t("Pending")}</span>
                    ) : (
                      <span className="badge bg-danger-soft text-danger">{t("Failed")}{r.errorCode ? ` (${r.errorCode})` : ""}</span>
                    )}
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
