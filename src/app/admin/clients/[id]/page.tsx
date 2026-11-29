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
import { generateMonthAction, savePackageAction, updateClientAction, updatePlanItemAction } from "../actions";
import { PackageForm } from "./package-form";
import { PlanRow } from "./plan-row";
import { GenerateButton } from "./generate-button";
import { getT } from "@/i18n/server";
import { formatMonth } from "@/i18n/translate";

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
    <main className="mx-auto w-full max-w-5xl p-6">
      <PageHeader title={client.companyName} subtitle={`${client.sector} · ${t("{count} client user(s)", { count: client.users.length })}`}>
        <div className="flex gap-2 text-sm">
          <Link href={`/clients/${client.id}/brief`} className="rounded-md border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100">
            {t("Brief")}
          </Link>
          <Link href="/admin/clients" className="rounded-md border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100">
            {t("All clients")}
          </Link>
        </div>
      </PageHeader>

      <div className="flex flex-col gap-6">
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

        <section className="rounded-xl border border-zinc-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-4 py-3">
            <div>
              <h2 className="font-medium">{t("Monthly plan")} · {monthLabel}</h2>
              {items.length > 0 && (
                <p className="text-sm text-zinc-600">
                  {t("{delivered} of {total} delivered", { delivered: progress.delivered, total: progress.total })}
                  {unassigned > 0 && <span className="ml-2 text-amber-700">· {t("{count} unassigned", { count: unassigned })}</span>}
                </p>
              )}
            </div>
            <nav className="flex gap-2 text-sm" aria-label={t("Month")}>
              {items.length > 0 && (
                <a
                  href={`/api/clients/${client.id}/summary?month=${formatMonthParam(month)}`}
                  className="rounded-md border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100"
                >
                  {t("Summary PDF")}
                </a>
              )}
              <Link href={`?month=${formatMonthParam(addMonths(month, -1))}`} className="rounded-md border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100">
                ← {t("Previous")}
              </Link>
              <Link href={`?month=${formatMonthParam(addMonths(month, 1))}`} className="rounded-md border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100">
                {t("Next")} →
              </Link>
            </nav>
          </div>

          {items.length === 0 ? (
            <div className="flex flex-col gap-3 px-4 py-6 text-sm text-zinc-600">
              {!pkg ? (
                <p>{t("Define a package first.")}</p>
              ) : !isPackageActiveIn(pkg, month) ? (
                <p>{t("The package is not active in this month.")}</p>
              ) : (
                <>
                  <p>{t("No items yet. They are created automatically on the first day of the month, or you can create them now.")}</p>
                  <GenerateButton run={generateMonthAction.bind(null, client.id, formatMonthParam(month))} />
                </>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-zinc-100">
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
      </div>
    </main>
  );
}
