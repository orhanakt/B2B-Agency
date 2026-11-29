import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { loadItemForActor, NotFoundOrForbidden } from "@/lib/content/items";
import { canSeeDraftText } from "@/domain/access";
import { htmlToText } from "@/domain/html";
import { diffStats, diffWords } from "@/domain/diff";
import { RestoreButton } from "./restore-button";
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
    <main className="mx-auto w-full max-w-4xl p-6">
      <Link href={`/items/${item.id}`} className="text-sm text-zinc-600 hover:underline">
        ← {item.topic ?? t("Content item")}
      </Link>
      <h1 className="mt-3 mb-6 text-2xl font-semibold">{t("Version history")}</h1>

      <section className="mb-8 overflow-x-auto rounded-xl border border-zinc-200 bg-white">
        <table className="w-full text-sm">
          <thead className="text-left text-zinc-600">
            <tr>
              <th className="px-4 py-2 font-medium">{t("Version")}</th>
              <th className="px-4 py-2 font-medium">{t("Source")}</th>
              <th className="px-4 py-2 font-medium">{t("Author")}</th>
              <th className="px-4 py-2 font-medium">{t("Time")}</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {versions.map((v) => (
              <tr key={v.id} className={v.id === a.id || v.id === b.id ? "bg-zinc-50" : undefined}>
                <td className="px-4 py-2 font-medium">
                  v{v.number}
                  {v.id === newest.id && <span className="ml-2 text-xs text-zinc-500">{t("current")}</span>}
                  {v.id === item.approvedVersionId && <span className="ml-2 text-xs text-emerald-700">{t("approved")}</span>}
                </td>
                <td className="px-4 py-2">{t(SOURCE_LABEL[v.source])}</td>
                <td className="px-4 py-2">{v.author?.name ?? t("AI service")}</td>
                <td className="px-4 py-2 tabular-nums">{formatDateTime(locale, v.createdAt)}</td>
                <td className="px-4 py-2">
                  <div className="flex items-center justify-end gap-2">
                    {v.number !== b.number && (
                      <Link href={`?a=${v.number}&b=${b.number}`} className="text-xs text-blue-700 hover:underline">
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

      <section className="rounded-xl border border-zinc-200 bg-white">
        <form className="flex flex-wrap items-center gap-2 border-b border-zinc-200 px-4 py-3 text-sm">
          <span className="font-medium">{t("Compare")}</span>
          <select name="a" defaultValue={a.number} aria-label={t("Older version")} className="rounded-md border border-zinc-300 px-2 py-1">
            {versions.map((v) => (
              <option key={v.id} value={v.number}>
                v{v.number}
              </option>
            ))}
          </select>
          <span>{t("with")}</span>
          <select name="b" defaultValue={b.number} aria-label={t("Newer version")} className="rounded-md border border-zinc-300 px-2 py-1">
            {versions.map((v) => (
              <option key={v.id} value={v.number}>
                v{v.number}
              </option>
            ))}
          </select>
          <button type="submit" className="rounded-md border border-zinc-300 px-3 py-1 hover:bg-zinc-100">
            {t("Show")}
          </button>
          <span className="ml-auto text-xs text-zinc-600">
            <span className="text-emerald-700">{t("+{count} words", { count: stats.added })}</span> · <span className="text-red-700">{t("−{count} words", { count: stats.removed })}</span>
          </span>
        </form>
        {a.id === b.id ? (
          <p className="px-4 py-6 text-sm text-zinc-600">{t("Choose two different versions to see the differences.")}</p>
        ) : (
          <pre className="px-4 py-4 font-sans text-sm leading-relaxed whitespace-pre-wrap">
            {parts.map((p, i) =>
              p.type === "same" ? (
                <span key={i}>{p.text}</span>
              ) : p.type === "added" ? (
                <ins key={i} className="bg-emerald-100 text-emerald-900 no-underline">
                  {p.text}
                </ins>
              ) : (
                <del key={i} className="bg-red-100 text-red-900">
                  {p.text}
                </del>
              ),
            )}
          </pre>
        )}
      </section>
    </main>
  );
}
