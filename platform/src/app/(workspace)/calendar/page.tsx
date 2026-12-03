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
import { formatMonth, intlLocale, tk } from "@/i18n/translate";
import { MonthNav } from "@/components/month-nav";
import { StatusBadge } from "@/components/ui";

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

  const fmtDay = new Intl.DateTimeFormat(intlLocale(locale), { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  const daysWithItems = calendarWeeks(month)
    .flat()
    .filter((d) => d.inMonth && (byDay.get(d.key)?.length ?? 0) > 0);
  const itemLabel = (item: (typeof scheduled)[number]) =>
    `${item.client.companyName} · ${t(STATUS_LABEL[item.status].label)}${item.editor ? ` · ${item.editor.name}` : ""}`;

  return (
    <>
      <PageHeader title={t("Content calendar")} subtitle={[monthLabel, t("{count} scheduled items", { count: scheduled.length })]}>
        <MonthNav prev={keep(addMonths(month, -1))} today={keep(monthStart(new Date()))} next={keep(next)} />
      </PageHeader>

      {user.role !== "CLIENT" && (
        <form className="mb-5 flex flex-wrap items-end gap-3 text-sm">
          <input type="hidden" name="month" value={formatMonthParam(month)} />
          <label className="flex w-full flex-col gap-1.5 sm:w-56">
            <span className="font-medium">{t("Client")}</span>
            <select name="client" defaultValue={clientFilter ?? ""} className="input">
              <option value="">{t("All clients")}</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </label>
          <label className="flex w-full flex-col gap-1.5 sm:w-56">
            <span className="font-medium">{t("Editor")}</span>
            <select name="editor" defaultValue={editorFilter ?? ""} className="input">
              <option value="">{t("All editors")}</option>
              <option value="none">{t("Unassigned")}</option>
              {editors.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn-secondary">
            {t("Filter")}
          </button>
          {(clientFilter || editorFilter) && (
            <Link href={`?month=${formatMonthParam(month)}`} className="btn btn-ghost">
              {t("Clear")}
            </Link>
          )}
        </form>
      )}

      {/* Wide screens: month grid */}
      <div className="panel hidden overflow-hidden md:block">
        <table className="w-full table-fixed border-collapse text-sm">
          <thead>
            <tr>
              {WEEKDAYS.map((d) => (
                <th key={d} scope="col" className="border-b border-line bg-[#fafbfa] px-2.5 py-2 text-left text-[13px] font-medium text-ink-2">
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
                  const isToday = day.key === today;
                  return (
                    <td
                      key={day.key}
                      className={`h-32 border-r border-b border-line p-1.5 align-top last:border-r-0 ${day.inMonth ? "" : "bg-paper/70 text-ink-3"}`}
                    >
                      <div
                        className={`mb-1 grid size-6 place-items-center rounded-full text-xs ${
                          isToday ? "bg-accent font-semibold text-white" : ""
                        }`}
                      >
                        {day.date.getUTCDate()}
                      </div>
                      <ul className="flex flex-col gap-1">
                        {items.map((item) => (
                          <li key={item.id}>
                            <Link
                              href={`/items/${item.id}`}
                              title={itemLabel(item)}
                              className={`block truncate rounded-md px-1.5 py-1 text-xs leading-tight font-medium transition-opacity hover:opacity-80 ${STATUS_LABEL[item.status].className} ${
                                isOverdue(item) ? "overdue-ring" : ""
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

      {/* Small screens: the same items as a day list */}
      <div className="md:hidden">
        {daysWithItems.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong px-5 py-8 text-center text-sm text-ink-2">
            {t("{count} scheduled items", { count: 0 })}
          </p>
        ) : (
          <ol className="flex flex-col gap-5">
            {daysWithItems.map((day) => (
              <li key={day.key}>
                <h2 className={`mb-2 text-sm font-medium ${day.key === today ? "text-accent" : "text-ink-2"}`}>
                  {fmtDay.format(day.date)}
                </h2>
                <ul className="panel divide-y divide-line">
                  {(byDay.get(day.key) ?? []).map((item) => (
                    <li key={item.id}>
                      <Link href={`/items/${item.id}`} className="flex items-center justify-between gap-3 px-4 py-3">
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">{item.topic ?? item.client.companyName}</span>
                          <span className="block truncate text-xs text-ink-3">
                            {item.client.companyName} · {item.type === "BLOG_ARTICLE" ? t("Blog") : "LinkedIn"}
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
              </li>
            ))}
          </ol>
        )}
      </div>

      <ul className="mt-4 flex flex-wrap gap-1.5" aria-label={t("Status colours")}>
        {Object.values(STATUS_LABEL).map((s) => (
          <li key={s.label}>
            <StatusBadge label={t(s.label)} className={s.className} />
          </li>
        ))}
        <li>
          <span className="badge overdue-ring text-danger">{t("Overdue")}</span>
        </li>
      </ul>

      {unscheduled.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 font-serif text-xl font-medium">{t("Not scheduled yet ({count})", { count: unscheduled.length })}</h2>
          <ul className="flex flex-wrap gap-2">
            {unscheduled.map((item) => (
              <li key={item.id}>
                <Link
                  href={`/items/${item.id}`}
                  className={`badge py-1 transition-opacity hover:opacity-80 ${STATUS_LABEL[item.status].className}`}
                >
                  {item.client.companyName} · {item.type === "BLOG_ARTICLE" ? t("Blog") : "LinkedIn"}
                  {item.topic ? ` · ${item.topic}` : ""}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
