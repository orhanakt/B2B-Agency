import Link from "next/link";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { itemWhereForActor } from "@/lib/content/queries";
import { getT } from "@/i18n/server";
import { formatMonth } from "@/i18n/translate";
import { isOverdue, monthStart, packageProgress } from "@/domain/package-plan";
import { ROLE_LABEL, STATUS_LABEL } from "@/domain/status-labels";
import { LanguageSwitcher } from "@/components/language-switcher";
import { SignOutButton } from "./sign-out-button";

/**
 * Role-based dashboard (SRS 6.1): this month's items the user may see, with package
 * progress per client (FR-32) and overdue flags (FR-33).
 */
export default async function DashboardPage() {
  const user = await requireUser();
  const { t, locale } = await getT();
  const month = monthStart(new Date());

  const items = await db.contentItem.findMany({
    where: { ...itemWhereForActor(user), periodMonth: month },
    include: { client: { select: { id: true, companyName: true } }, editor: { select: { name: true } } },
    orderBy: [{ client: { companyName: "asc" } }, { plannedDate: "asc" }],
  });

  const byClient = Map.groupBy(items, (i) => i.client.id);
  const navLink = "rounded-md px-3 py-1.5 hover:bg-zinc-100";

  return (
    <main className="mx-auto w-full max-w-5xl p-6">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("Dashboard")}</h1>
          <p className="text-sm text-zinc-600">
            {user.name} · {t(ROLE_LABEL[user.role])} · {formatMonth(locale, month)}
          </p>
        </div>
        <nav className="flex flex-wrap items-center gap-2 text-sm" aria-label={t("Main")}>
          <Link href="/calendar" className={navLink}>
            {t("Calendar")}
          </Link>
          {user.role === "ADMIN" && (
            <>
              <Link href="/admin/clients" className={navLink}>
                {t("Clients")}
              </Link>
              <Link href="/admin/users" className={navLink}>
                {t("Accounts")}
              </Link>
              <Link href="/admin/summaries" className={navLink}>
                {t("Monthly summaries")}
              </Link>
              <Link href="/admin/ai-usage" className={navLink}>
                {t("AI usage")}
              </Link>
              <Link href="/admin/settings" className={navLink}>
                {t("AI settings")}
              </Link>
            </>
          )}
          {user.role === "CLIENT" && user.clientId && (
            <Link href={`/clients/${user.clientId}/brief`} className={navLink}>
              {t("Our brief")}
            </Link>
          )}
          <LanguageSwitcher />
          <SignOutButton />
        </nav>
      </header>

      {items.length === 0 && <p className="text-zinc-600">{t("No content items for this month yet.")}</p>}

      {[...byClient.values()].map((clientItems) => {
        const progress = packageProgress(clientItems);
        return (
          <section key={clientItems[0].client.id} className="mb-8 rounded-xl border border-zinc-200 bg-white">
            <div className="flex items-baseline justify-between border-b border-zinc-200 px-4 py-3">
              <h2 className="font-medium">
                {clientItems[0].client.companyName}
                <Link href={`/clients/${clientItems[0].client.id}/brief`} className="ml-3 text-sm font-normal text-blue-700 hover:underline">
                  {t("Brief")}
                </Link>
              </h2>
              <p className="text-sm text-zinc-700">
                {t("{delivered} of {total} delivered", { delivered: progress.delivered, total: progress.total })}
                {progress.overdue > 0 && <span className="ml-2 text-red-700">· {t("{count} overdue", { count: progress.overdue })}</span>}
              </p>
            </div>
            <ul className="divide-y divide-zinc-100">
              {clientItems.map((item) => (
                <li key={item.id}>
                  <Link href={`/items/${item.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-zinc-50">
                    <span className="w-28 text-xs text-zinc-500">{item.type === "BLOG_ARTICLE" ? t("Blog") : "LinkedIn"}</span>
                    <span className="flex-1">{item.topic ?? <em className="text-zinc-400">{t("No topic yet")}</em>}</span>
                    <span className="w-24 text-sm text-zinc-500">{item.plannedDate?.toISOString().slice(0, 10) ?? "—"}</span>
                    {user.role !== "CLIENT" && !item.editorId && item.status !== "DELIVERED" && item.status !== "CANCELLED" && (
                      // UC-2 3a: items without an editor are flagged for the Administrator.
                      <span className="text-xs font-medium text-amber-700">{t("Unassigned")}</span>
                    )}
                    {isOverdue(item) && <span className="text-xs font-medium text-red-700">{t("Overdue")}</span>}
                    <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_LABEL[item.status].className}`}>
                      {t(STATUS_LABEL[item.status].label)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
