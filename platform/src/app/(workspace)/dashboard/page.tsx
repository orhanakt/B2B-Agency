import Link from "next/link";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { itemWhereForActor } from "@/lib/content/queries";
import { getT } from "@/i18n/server";
import { formatMonth, intlLocale } from "@/i18n/translate";
import { isOverdue, monthStart, packageProgress } from "@/domain/package-plan";
import { ROLE_LABEL, STATUS_LABEL } from "@/domain/status-labels";
import { PageHeader } from "@/components/admin-header";
import { StatusBadge } from "@/components/ui";
import { BriefIcon } from "@/components/icons";

type Attention = { title: string; items: AttentionItem[] };
type AttentionItem = {
  id: string;
  topic: string | null;
  type: "LINKEDIN_POST" | "BLOG_ARTICLE";
  status: keyof typeof STATUS_LABEL;
  plannedDate: Date | null;
  client: { companyName: string };
};

const attentionSelect = {
  id: true,
  topic: true,
  type: true,
  status: true,
  plannedDate: true,
  client: { select: { companyName: true } },
} as const;

/**
 * Role-based dashboard (SRS 6.1): what needs the user's attention across months (pending
 * reviews for clients, which is also where a review request appears if its email could not be
 * sent, UC-4 4a; extra revision requests and older overdue items for the Administrator;
 * requested revisions for editors), then this month's items per client with package progress
 * and the number of items in each status (FR-32) and overdue flags (FR-33).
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

  const access = itemWhereForActor(user);
  const now = new Date();
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const attention: Attention[] = [];
  if (user.role === "CLIENT") {
    attention.push({
      title: t("Waiting for your review"),
      items: await db.contentItem.findMany({
        where: { AND: [access, { status: "CLIENT_REVIEW" }] },
        select: attentionSelect,
        orderBy: { plannedDate: "asc" },
      }),
    });
  } else if (user.role === "EDITOR") {
    attention.push({
      title: t("Revisions requested"),
      items: await db.contentItem.findMany({
        where: { AND: [access, { status: "REVISION_REQUESTED" }] },
        select: attentionSelect,
        orderBy: { plannedDate: "asc" },
      }),
    });
  } else {
    const [decisions, olderOverdue] = await Promise.all([
      db.contentItem.findMany({
        where: { status: "AWAITING_AGENCY_DECISION" },
        select: attentionSelect,
        orderBy: { plannedDate: "asc" },
      }),
      db.contentItem.findMany({
        where: { periodMonth: { lt: month }, status: { notIn: ["DELIVERED", "CANCELLED"] }, plannedDate: { lt: todayStart } },
        select: attentionSelect,
        orderBy: { plannedDate: "asc" },
      }),
    ]);
    attention.push({ title: t("Extra revision requests"), items: decisions });
    attention.push({ title: t("Overdue from earlier months"), items: olderOverdue });
  }

  const byClient = Map.groupBy(items, (i) => i.client.id);
  const day = new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <>
      <PageHeader title={t("Dashboard")} subtitle={[user.name, t(ROLE_LABEL[user.role]), formatMonth(locale, month)]} />

      {attention.some((a) => a.items.length > 0) && (
        <div className="mb-8 grid grid-cols-1 gap-6 xl:grid-cols-2">
          {attention
            .filter((a) => a.items.length > 0)
            .map((a) => (
              <section key={a.title} className="panel min-w-0 border-[#d7defa]" aria-label={a.title}>
                <h2 className="panel-head panel-title">
                  {a.title}
                  <span className="badge bg-accent-soft text-accent">{a.items.length}</span>
                </h2>
                <ul className="divide-y divide-line">
                  {a.items.map((item) => (
                    <li key={item.id}>
                      <Link
                        href={`/items/${item.id}`}
                        className="flex items-center justify-between gap-4 px-5 py-3 transition-colors last:rounded-b-xl hover:bg-paper"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium">
                            {item.topic ?? <em className="font-normal text-ink-3">{t("No topic yet")}</em>}
                          </span>
                          <span className="block truncate text-xs text-ink-3">
                            {item.client.companyName} · {item.type === "BLOG_ARTICLE" ? t("Blog") : "LinkedIn"} ·{" "}
                            {item.plannedDate ? day.format(item.plannedDate) : "—"}
                          </span>
                        </span>
                        <StatusBadge
                          label={t(STATUS_LABEL[item.status].label)}
                          className={STATUS_LABEL[item.status].className}
                          ring={isOverdue(item)}
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
        </div>
      )}

      {items.length === 0 && (
        <p className="rounded-xl border border-dashed border-line-strong px-5 py-10 text-center text-ink-2">
          {t("No content items for this month yet.")}
        </p>
      )}

      <div className="flex flex-col gap-8">
        {[...byClient.values()].map((clientItems) => {
          const client = clientItems[0].client;
          const progress = packageProgress(clientItems);
          const share = progress.total > 0 ? (progress.delivered / progress.total) * 100 : 0;
          return (
            <section key={client.id} aria-labelledby={`client-${client.id}`} className="panel">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 pt-5 pb-4">
                <div className="flex items-center gap-3">
                  <h2 id={`client-${client.id}`} className="font-serif text-xl font-medium">
                    {client.companyName}
                  </h2>
                  <Link href={`/clients/${client.id}/brief`} className="btn btn-ghost btn-sm gap-1.5 px-2">
                    <BriefIcon size={15} />
                    {t("Brief")}
                  </Link>
                </div>
                <div className="flex w-full flex-col gap-1.5 sm:w-80">
                  <p className="flex flex-wrap justify-between gap-x-3 text-[13px] text-ink-2">
                    <span>{t("{delivered} of {total} delivered", { delivered: progress.delivered, total: progress.total })}</span>
                    {progress.overdue > 0 && (
                      <span className="font-medium text-danger">{t("{count} overdue", { count: progress.overdue })}</span>
                    )}
                  </p>
                  <div className="h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden="true">
                    <div className="h-full rounded-full bg-success" style={{ width: `${share}%` }} />
                  </div>
                </div>
              </div>
              <ul className="flex flex-wrap gap-1.5 px-5 pb-4" aria-label={t("Items per status")}>
                {(Object.keys(STATUS_LABEL) as (keyof typeof STATUS_LABEL)[])
                  .filter((status) => (progress.byStatus[status] ?? 0) > 0)
                  .map((status) => (
                    <li key={status} className={`badge ${STATUS_LABEL[status].className}`}>
                      {t(STATUS_LABEL[status].label)}
                      <span className="font-semibold">{progress.byStatus[status]}</span>
                    </li>
                  ))}
              </ul>

              <ul className="border-t border-line">
                {clientItems.map((item) => (
                  <li key={item.id} className="border-b border-line last:border-b-0">
                    <Link
                      href={`/items/${item.id}`}
                      className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-5 py-3.5 transition-colors last:rounded-b-xl hover:bg-paper sm:grid-cols-[5.5rem_1fr_auto_auto]"
                    >
                      <span className="col-start-1 row-start-2 text-xs text-ink-3 sm:col-start-auto sm:row-start-auto sm:text-[13px]">
                        {item.type === "BLOG_ARTICLE" ? t("Blog") : "LinkedIn"}
                        <span className="sm:hidden">
                          {" "}
                          · {item.plannedDate ? day.format(item.plannedDate) : "—"}
                        </span>
                      </span>
                      <span className="col-span-2 row-start-1 min-w-0 truncate font-medium sm:col-span-1 sm:row-start-auto">
                        {item.topic ?? <em className="font-normal text-ink-3">{t("No topic yet")}</em>}
                      </span>
                      <time
                        dateTime={item.plannedDate?.toISOString().slice(0, 10)}
                        className="hidden w-16 text-right text-[13px] text-ink-2 sm:block"
                      >
                        {item.plannedDate ? day.format(item.plannedDate) : "—"}
                      </time>
                      <span className="col-start-2 row-start-2 flex items-center justify-end gap-1.5 sm:col-start-auto sm:row-start-auto sm:gap-2">
                        {user.role !== "CLIENT" && !item.editorId && item.status !== "DELIVERED" && item.status !== "CANCELLED" && (
                          // UC-2 3a: items without an editor are flagged for the Administrator.
                          <span className="badge bg-warn-soft text-warn">{t("Unassigned")}</span>
                        )}
                        {isOverdue(item) && <span className="badge bg-danger-soft text-danger">{t("Overdue")}</span>}
                        <StatusBadge label={t(STATUS_LABEL[item.status].label)} className={STATUS_LABEL[item.status].className} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
