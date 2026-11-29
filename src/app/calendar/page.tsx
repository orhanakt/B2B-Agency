import Link from "next/link";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { itemWhereForActor } from "@/lib/content/queries";
import { PageHeader } from "@/components/admin-header";
import { calendarWeeks, dayKey, groupByDay } from "@/domain/calendar";
import { addMonths, formatMonthParam, parseMonthParam } from "@/domain/ai-usage";
import { isOverdue, monthStart } from "@/domain/package-plan";
import { STATUS_LABEL } from "@/domain/status-labels";
import { getT } from "@/i18n/server";
import { formatMonth, tk } from "@/i18n/translate";

const WEEKDAYS = [tk("Mon"), tk("Tue"), tk("Wed"), tk("Thu"), tk("Fri"), tk("Sat"), tk("Sun")];
const param = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/** FR-13: monthly calendar of content items by planned date, filterable by client and editor. */
export default async function CalendarPage(props: PageProps<"/calendar">) {
  const { t, locale } = await getT();
  const user = await requireUser();
  const query = await props.searchParams;
  const month = parseMonthParam(query.month, monthStart(new Date()));
  const next = addMonths(month, 1);
  const clientFilter = param(query.client);
  const editorFilter = param(query.editor);

  const access = itemWhereForActor(user);
  const filters = {
    ...(clientFilter ? { clientId: clientFilter } : {}),
    ...(editorFilter ? { editorId: editorFilter === "none" ? null : editorFilter } : {}),
  };

  const [scheduled, unscheduled, clients, editors] = await Promise.all([
    db.contentItem.findMany({
      where: { AND: [access, filters, { plannedDate: { gte: month, lt: next } }] },
      include: { client: { select: { companyName: true } }, editor: { select: { name: true } } },
      orderBy: [{ plannedDate: "asc" }, { createdAt: "asc" }],
    }),
    db.contentItem.findMany({
      where: { AND: [access, filters, { plannedDate: null, periodMonth: month }] },
      include: { client: { select: { companyName: true } } },
      orderBy: { createdAt: "asc" },
    }),
    // Filter options never include records outside the user's access.
    user.role === "CLIENT"
      ? []
      : db.client.findMany({
          where: user.role === "ADMIN" ? {} : { OR: [{ assignedEditorId: user.id }, { contentItems: { some: { editorId: user.id } } }] },
          orderBy: { companyName: "asc" },
          select: { id: true, companyName: true },
        }),
    user.role === "CLIENT"
      ? []
      : db.user.findMany({ where: { role: "EDITOR" }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  const byDay = groupByDay(scheduled);
  const today = dayKey(new Date());
  const monthLabel = formatMonth(locale, month);
  const keep = (m: Date) => {
    const p = new URLSearchParams({ month: formatMonthParam(m) });
    if (clientFilter) p.set("client", clientFilter);
    if (editorFilter) p.set("editor", editorFilter);
    return `?${p}`;
  };

  return (
    <main className="mx-auto w-full max-w-6xl p-6">
      <PageHeader title={t("Content calendar")} subtitle={`${monthLabel} · ${t("{count} scheduled items", { count: scheduled.length })}`}>
        <nav className="flex gap-2 text-sm" aria-label={t("Month")}>
          <Link href={keep(addMonths(month, -1))} className="rounded-md border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100">
            ← {t("Previous")}
          </Link>
          <Link href={keep(monthStart(new Date()))} className="rounded-md border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100">
            {t("Today")}
          </Link>
          <Link href={keep(next)} className="rounded-md border border-zinc-300 px-3 py-1.5 hover:bg-zinc-100">
            {t("Next")} →
          </Link>
        </nav>
      </PageHeader>

      {user.role !== "CLIENT" && (
        <form className="mb-4 flex flex-wrap items-end gap-3 text-sm">
          <input type="hidden" name="month" value={formatMonthParam(month)} />
          <label className="flex flex-col gap-1">
            {t("Client")}
            <select name="client" defaultValue={clientFilter ?? ""} className="rounded-md border border-zinc-300 bg-white px-2 py-1.5">
              <option value="">{t("All clients")}</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            {t("Editor")}
            <select name="editor" defaultValue={editorFilter ?? ""} className="rounded-md border border-zinc-300 bg-white px-2 py-1.5">
              <option value="">{t("All editors")}</option>
              <option value="none">{t("Unassigned")}</option>
              {editors.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 hover:bg-zinc-100">
            {t("Filter")}
          </button>
          {(clientFilter || editorFilter) && (
            <Link href={`?month=${formatMonthParam(month)}`} className="py-1.5 text-blue-700 hover:underline">
              {t("Clear")}
            </Link>
          )}
        </form>
      )}

      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        <table className="w-full min-w-[56rem] table-fixed border-collapse text-sm">
          <thead>
            <tr>
              {WEEKDAYS.map((d) => (
                <th key={d} scope="col" className="border-b border-zinc-200 px-2 py-2 text-left font-medium text-zinc-600">
                  {t(d)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {calendarWeeks(month).map((week) => (
              <tr key={week[0].key}>
                {week.map((day) => {
                  const items = byDay.get(day.key) ?? [];
                  return (
                    <td
                      key={day.key}
                      className={`h-28 border border-zinc-100 p-1 align-top ${day.inMonth ? "" : "bg-zinc-50 text-zinc-400"}`}
                    >
                      <div className={`mb-1 text-xs ${day.key === today ? "font-semibold text-blue-700" : ""}`}>
                        {day.date.getUTCDate()}
                      </div>
                      <ul className="flex flex-col gap-1">
                        {items.map((item) => (
                          <li key={item.id}>
                            <Link
                              href={`/items/${item.id}`}
                              title={`${item.client.companyName} · ${t(STATUS_LABEL[item.status].label)}${item.editor ? ` · ${item.editor.name}` : ""}`}
                              className={`block truncate rounded px-1.5 py-0.5 text-xs ${STATUS_LABEL[item.status].className} ${
                                isOverdue(item) ? "ring-1 ring-red-500" : ""
                              }`}
                            >
                              {isOverdue(item) && <span className="sr-only">{t("Overdue:")} </span>}
                              {item.type === "BLOG_ARTICLE" ? t("Blog") : "LI"} · {item.topic ?? item.client.companyName}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap gap-2 text-xs" aria-label={t("Status colours")}>
        {Object.values(STATUS_LABEL).map((s) => (
          <span key={s.label} className={`rounded px-1.5 py-0.5 ${s.className}`}>
            {t(s.label)}
          </span>
        ))}
        <span className="rounded px-1.5 py-0.5 ring-1 ring-red-500">{t("Overdue")}</span>
      </div>

      {unscheduled.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 font-medium">{t("Not scheduled yet ({count})", { count: unscheduled.length })}</h2>
          <ul className="flex flex-wrap gap-2 text-xs">
            {unscheduled.map((item) => (
              <li key={item.id}>
                <Link href={`/items/${item.id}`} className={`rounded px-1.5 py-0.5 ${STATUS_LABEL[item.status].className}`}>
                  {item.client.companyName} · {item.type === "BLOG_ARTICLE" ? t("Blog") : "LinkedIn"}
                  {item.topic ? ` · ${item.topic}` : ""}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
