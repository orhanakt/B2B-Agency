import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { loadItemForActor, NotFoundOrForbidden } from "@/lib/content/items";
import { canSeeDraftText } from "@/domain/access";
import { htmlToText } from "@/domain/html";
import { diffStats, diffWords } from "@/domain/diff";
import { RestoreButton } from "./restore-button";
import { PageHeader } from "@/components/admin-header";
import { getT } from "@/i18n/server";
import { formatDateTime, tk } from "@/i18n/translate";

const SOURCE_LABEL = { AI_DRAFT: tk("AI draft"), EDITOR: tk("Edited"), RESTORED: tk("Restored") } as const;

/**
 * FR-22: all versions with author and time, the differences between two selected versions
 * and (for agency staff, while drafting) restoring an earlier version.
 */
export default async function VersionsPage(props: PageProps<"/items/[id]/versions">) {
  const user = await requireUser();
  const { t, locale } = await getT();
  const { id } = await props.params;
  const query = await props.searchParams;

  let item;
  try {
    item = await loadItemForActor(user, id);
  } catch (e) {
    if (e instanceof NotFoundOrForbidden) notFound();
    throw e;
  }
  if (!canSeeDraftText(user, item.status)) notFound();

  const versions = await db.contentVersion.findMany({
    where: { contentItemId: item.id },
    orderBy: { number: "desc" },
    include: { author: { select: { name: true } } },
  });
  if (versions.length === 0) notFound();

  const pick = (v: string | string[] | undefined, fallback: number) => {
    const n = Number(Array.isArray(v) ? v[0] : v);
    return versions.find((x) => x.number === n) ?? versions.find((x) => x.number === fallback) ?? versions.at(-1)!;
  };
  const newest = versions[0];
  const b = pick(query.b, newest.number);
  const a = pick(query.a, Math.max(1, b.number - 1));
  const parts = diffWords(htmlToText(a.body), htmlToText(b.body));
  const stats = diffStats(parts);
  const canRestore = user.role !== "CLIENT" && item.status === "DRAFTING";

  return (
    <>
      <PageHeader title={t("Version history")} back={{ href: `/items/${item.id}`, label: item.topic ?? t("Content item") }} />

      <section className="panel mb-10 overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>{t("Version")}</th>
              <th>{t("Source")}</th>
              <th>{t("Author")}</th>
              <th>{t("Time")}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {versions.map((v) => (
              <tr key={v.id} className={v.id === a.id || v.id === b.id ? "bg-accent-soft/50" : undefined}>
                <td className="font-medium whitespace-nowrap">
                  v{v.number}
                  {v.id === newest.id && <span className="badge ml-2 bg-sunken text-ink-2">{t("current")}</span>}
                  {v.id === item.approvedVersionId && <span className="badge ml-2 bg-success-soft text-success">{t("approved")}</span>}
                </td>
                <td>{t(SOURCE_LABEL[v.source])}</td>
                <td>{v.author?.name ?? t("AI service")}</td>
                <td className="whitespace-nowrap text-ink-2">{formatDateTime(locale, v.createdAt)}</td>
                <td>
                  <div className="flex items-center justify-end gap-2">
                    {v.number !== b.number && (
                      <Link href={`?a=${v.number}&b=${b.number}`} className="btn btn-ghost btn-sm text-accent">
                        {t("Compare with v{number}", { number: b.number })}
                      </Link>
                    )}
                    {canRestore && v.id !== newest.id && <RestoreButton itemId={item.id} versionId={v.id} number={v.number} />}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel">
        <form className="panel-head justify-start text-sm">
          <span className="font-medium">{t("Compare")}</span>
          <select name="a" defaultValue={a.number} aria-label={t("Older version")} className="input w-auto">
            {versions.map((v) => (
              <option key={v.id} value={v.number}>
                v{v.number}
              </option>
            ))}
          </select>
          <span className="text-ink-2">{t("with")}</span>
          <select name="b" defaultValue={b.number} aria-label={t("Newer version")} className="input w-auto">
            {versions.map((v) => (
              <option key={v.id} value={v.number}>
                v{v.number}
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-secondary">
            {t("Show")}
          </button>
          <span className="ml-auto flex gap-3 text-[13px]">
            <span className="text-success">{t("+{count} words", { count: stats.added })}</span>
            <span className="text-danger">{t("−{count} words", { count: stats.removed })}</span>
          </span>
        </form>
        {a.id === b.id ? (
          <p className="px-5 py-10 text-sm text-ink-2">{t("Choose two different versions to see the differences.")}</p>
        ) : (
          <pre className="mx-auto max-w-[72ch] px-6 py-8 font-serif text-[1.0625rem] leading-[1.75] whitespace-pre-wrap sm:px-10">
            {parts.map((p, i) =>
              p.type === "same" ? (
                <span key={i}>{p.text}</span>
              ) : p.type === "added" ? (
                <ins key={i} className="rounded-sm bg-success-soft text-success no-underline">
                  {p.text}
                </ins>
              ) : (
                <del key={i} className="rounded-sm bg-danger-soft text-danger decoration-1">
                  {p.text}
                </del>
              ),
            )}
          </pre>
        )}
      </section>
    </>
  );
}
