import Link from "next/link";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { getAiSettings } from "@/lib/settings";
import { monthStart } from "@/domain/package-plan";
import { addMonths, formatMonthParam, parseMonthParam, summariseUsage } from "@/domain/ai-usage";
import { PageHeader } from "@/components/admin-header";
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
    <main className="mx-auto w-full max-w-5xl p-6">
      <PageHeader title={t("AI usage")} subtitle={`${monthLabel} · ${t("model {name}", { name: settings.model })}`}>
        <nav className="flex gap-2 text-sm" aria-label={t("Month")}>
          <Link href={`?month=${formatMonthParam(addMonths(month, -1))}`} className="rounded-md border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100">
            ← {t("Previous")}
          </Link>
          {month < thisMonth && (
            <Link href={`?month=${formatMonthParam(next)}`} className="rounded-md border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100">
              {t("Next")} →
            </Link>
          )}
        </nav>
      </PageHeader>

      <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          [t("Requests"), num(total.requests)],
          [t("Succeeded"), num(total.succeeded)],
          [t("Failed / timed out"), num(total.failed)],
          [t("Estimated cost"), usd(total.costUsd)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-zinc-200 bg-white p-4">
            <dt className="text-sm text-zinc-600">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <section className="mb-8 overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        <h2 className="border-b border-zinc-200 px-4 py-3 font-medium">{t("Per client")}</h2>
        {rows.length === 0 ? (
          <p className="px-4 py-6 text-zinc-600">{t("No AI requests in this month.")}</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-zinc-600">
              <tr>
                <th className="px-4 py-2 font-medium">{t("Client")}</th>
                <th className="px-4 py-2 text-right font-medium">{t("Requests")}</th>
                <th className="px-4 py-2 text-right font-medium">{t("Succeeded")}</th>
                <th className="px-4 py-2 text-right font-medium">{t("Failed")}</th>
                <th className="px-4 py-2 text-right font-medium">{t("Tokens")}</th>
                <th className="px-4 py-2 text-right font-medium">{t("Cost")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 tabular-nums">
              {rows.map((r) => (
                <tr key={r.clientId}>
                  <td className="px-4 py-2">{r.clientName}</td>
                  <td className="px-4 py-2 text-right">{num(r.requests)}</td>
                  <td className="px-4 py-2 text-right">{num(r.succeeded)}</td>
                  <td className="px-4 py-2 text-right">{num(r.failed)}</td>
                  <td className="px-4 py-2 text-right">{num(r.tokens)}</td>
                  <td className="px-4 py-2 text-right">{usd(r.costUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        <h2 className="border-b border-zinc-200 px-4 py-3 font-medium">{t("Latest requests")}</h2>
        {recent.length === 0 ? (
          <p className="px-4 py-6 text-zinc-600">{t("Nothing yet.")}</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-zinc-600">
              <tr>
                <th className="px-4 py-2 font-medium">{t("Time")}</th>
                <th className="px-4 py-2 font-medium">{t("Client")}</th>
                <th className="px-4 py-2 font-medium">{t("Content item")}</th>
                <th className="px-4 py-2 font-medium">{t("Editor")}</th>
                <th className="px-4 py-2 font-medium">{t("Result")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {recent.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-2 whitespace-nowrap tabular-nums">{formatDateTime(locale, r.requestedAt)}</td>
                  <td className="px-4 py-2">{r.contentItem.client.companyName}</td>
                  <td className="px-4 py-2">
                    <Link href={`/items/${r.contentItemId}`} className="hover:underline">
                      {r.topic}
                    </Link>
                  </td>
                  <td className="px-4 py-2">{r.editor.name}</td>
                  <td className="px-4 py-2">
                    {r.status === "SUCCEEDED" ? (
                      <span className="text-emerald-700">{t("Success")}</span>
                    ) : r.status === "PENDING" ? (
                      <span className="text-zinc-600">{t("Pending")}</span>
                    ) : (
                      <span className="text-red-700">{t("Failed")}{r.errorCode ? ` (${r.errorCode})` : ""}</span>
                    )}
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
