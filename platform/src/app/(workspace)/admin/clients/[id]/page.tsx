import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/admin-header";
import { isPlanEditable } from "@/domain/clients";
import { isPackageActiveIn, monthStart, packageProgress } from "@/domain/package-plan";
import { addMonths, formatMonthParam, parseMonthParam } from "@/domain/ai-usage";
import { STATUS_LABEL } from "@/domain/status-labels";
import { ClientForm } from "../client-form";
import { erasePersonalDataAction, generateMonthAction, savePackageAction, updateClientAction, updatePlanItemAction } from "../actions";
import { EraseForm } from "./erase-form";
import { PackageForm } from "./package-form";
import { PlanRow } from "./plan-row";
import { GenerateButton } from "./generate-button";
import { getT } from "@/i18n/server";
import { formatMonth } from "@/i18n/translate";
import { MonthNav } from "@/components/month-nav";
import { EmptyState } from "@/components/ui";
import { BriefIcon, DownloadIcon } from "@/components/icons";

/** Client administration: profile (FR-7), package (FR-11) and monthly plan (FR-12, FR-14). */
export default async function ClientAdminPage(props: PageProps<"/admin/clients/[id]">) {
  const { t, locale } = await getT();
  await requireUser(["ADMIN"]);
  const { id } = await props.params;
  const { month: monthParam } = await props.searchParams;

  const client = await db.client.findUnique({
    where: { id },
    include: { packages: { orderBy: { createdAt: "desc" }, take: 1 }, users: { select: { name: true, email: true } } },
  });
  if (!client) notFound();

  const month = parseMonthParam(monthParam, monthStart(new Date()));
  const pkg = client.packages[0] ?? null;

  const [editors, items, pkgItemCount] = await Promise.all([
    db.user.findMany({ where: { role: "EDITOR", isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.contentItem.findMany({
      where: { clientId: id, periodMonth: month },
      orderBy: [{ type: "desc" }, { plannedDate: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
    }),
    pkg ? db.contentItem.count({ where: { packageId: pkg.id } }) : 0,
  ]);

  const progress = packageProgress(items);
  const monthLabel = formatMonth(locale, month);
  const unassigned = items.filter((i) => !i.editorId && isPlanEditable(i.status)).length;

  return (
    <>
      <PageHeader
        title={client.companyName}
        subtitle={[client.sector, t("{count} client user(s)", { count: client.users.length })]}
        back={{ href: "/admin/clients", label: t("All clients") }}
      >
        <Link href={`/clients/${client.id}/brief`} className="btn btn-secondary btn-sm">
          <BriefIcon size={15} />
          {t("Brief")}
        </Link>
      </PageHeader>

      <div className="flex flex-col gap-8">
        <section className="panel" aria-labelledby="plan-heading">
          <div className="panel-head">
            <div>
              <h2 id="plan-heading" className="panel-title">
                {t("Monthly plan")} · {monthLabel}
              </h2>
              {items.length > 0 && (
                <p className="mt-0.5 flex flex-wrap gap-x-3 text-[13px] text-ink-2">
                  <span>{t("{delivered} of {total} delivered", { delivered: progress.delivered, total: progress.total })}</span>
                  {unassigned > 0 && <span className="font-medium text-warn">{t("{count} unassigned", { count: unassigned })}</span>}
                </p>
              )}
              {items.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={t("Items per status")}>
                  {(Object.keys(STATUS_LABEL) as (keyof typeof STATUS_LABEL)[])
                    .filter((status) => (progress.byStatus[status] ?? 0) > 0)
                    .map((status) => (
                      <li key={status} className={`badge ${STATUS_LABEL[status].className}`}>
                        {t(STATUS_LABEL[status].label)}
                        <span className="font-semibold">{progress.byStatus[status]}</span>
                      </li>
                    ))}
                </ul>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {items.length > 0 && (
                <a href={`/api/clients/${client.id}/summary?month=${formatMonthParam(month)}`} className="btn btn-ghost btn-sm">
                  <DownloadIcon size={15} />
                  {t("Summary PDF")}
                </a>
              )}
              <MonthNav
                prev={`?month=${formatMonthParam(addMonths(month, -1))}`}
                next={`?month=${formatMonthParam(addMonths(month, 1))}`}
              />
            </div>
          </div>

          {items.length === 0 ? (
            !pkg ? (
              <EmptyState>{t("Define a package first.")}</EmptyState>
            ) : !isPackageActiveIn(pkg, month) ? (
              <EmptyState>{t("The package is not active in this month.")}</EmptyState>
            ) : (
              <EmptyState action={<GenerateButton run={generateMonthAction.bind(null, client.id, formatMonthParam(month))} />}>
                {t("No items yet. They are created automatically on the first day of the month, or you can create them now.")}
              </EmptyState>
            )
          ) : (
            <ul className="divide-y divide-line">
              {items.map((item) => (
                <PlanRow
                  key={item.id}
                  action={updatePlanItemAction.bind(null, item.id)}
                  editors={editors}
                  item={{
                    id: item.id,
                    type: item.type,
                    topic: item.topic,
                    plannedDate: item.plannedDate?.toISOString().slice(0, 10) ?? null,
                    editorId: item.editorId,
                    statusLabel: t(STATUS_LABEL[item.status].label),
                    statusClass: STATUS_LABEL[item.status].className,
                    editable: isPlanEditable(item.status),
                  }}
                />
              ))}
            </ul>
          )}
        </section>

        <div className="grid gap-8 2xl:grid-cols-2">
          <ClientForm
            action={updateClientAction.bind(null, client.id)}
            editors={editors}
            initial={client}
            title={t("Profile")}
            submitLabel={t("Save profile")}
          />

          <PackageForm
            action={savePackageAction.bind(null, client.id)}
            initial={pkg ? { linkedinPosts: pkg.linkedinPosts, blogArticles: pkg.blogArticles, startMonth: formatMonthParam(pkg.startMonth) } : null}
            startLocked={pkgItemCount > 0}
          />
        </div>

        <EraseForm action={erasePersonalDataAction.bind(null, client.id)} companyName={client.companyName} />
      </div>
    </>
  );
}
