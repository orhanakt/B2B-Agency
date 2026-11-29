import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/current-user";
import { db } from "@/lib/db";
import { getAiSettings } from "@/lib/settings";
import { loadItemForActor, NotFoundOrForbidden } from "@/lib/content/items";
import { availableEvents, revisionRoundsLeft } from "@/domain/content-status";
import { canMarkCommentInternal, canSeeComment, canSeeDraftText } from "@/domain/access";
import { CONTENT_TYPE_LABEL, STATUS_LABEL } from "@/domain/status-labels";
import { getT } from "@/i18n/server";
import { formatDateTime } from "@/i18n/translate";
import { htmlToText } from "@/domain/html";
import { ItemActions } from "./item-actions";
import { DraftEditor } from "./draft-editor";
import { ExportButtons } from "./export-buttons";
import { Comments, type CommentView } from "./comments";
import { GrantGenerationButton } from "./grant-generation-button";

/**
 * Content item page (SRS 6.1): status, text or editor (FR-21), review actions, export (FR-29),
 * AI usage (FR-18), comments (FR-28) and a link to the version history (FR-22).
 */
export default async function ItemPage(props: PageProps<"/items/[id]">) {
  const user = await requireUser();
  const { t, locale } = await getT();
  const { id } = await props.params;

  let item;
  try {
    item = await loadItemForActor(user, id);
  } catch (e) {
    if (e instanceof NotFoundOrForbidden) notFound();
    throw e;
  }

  const isAgency = user.role !== "CLIENT";
  const [latest, comments, lastAiRequest, successfulAi, versionCount, settings] = await Promise.all([
    item.latestVersion ? db.contentVersion.findUnique({ where: { id: item.latestVersion.id } }) : null,
    db.comment.findMany({
      where: { contentItemId: item.id },
      include: { author: { select: { name: true, role: true } } },
      orderBy: { createdAt: "asc" },
    }),
    db.aiRequest.findFirst({
      where: { contentItemId: item.id },
      orderBy: { requestedAt: "desc" },
      select: { id: true, status: true },
    }),
    db.aiRequest.count({ where: { contentItemId: item.id, status: "SUCCEEDED" } }),
    db.contentVersion.count({ where: { contentItemId: item.id } }),
    getAiSettings(),
  ]);

  const showText = canSeeDraftText(user, item.status);
  const canEdit = isAgency && item.status === "DRAFTING";
  // FR-29: approved text can be copied or downloaded. Approved text is locked, so it equals the approved version.
  const exportable = (item.status === "APPROVED" || item.status === "DELIVERED") && latest !== null;
  const aiLimit = settings.generationLimit + item.extraAiGenerations;

  // FR-28: internal comments never leave the server for client users.
  const visible = comments.filter((c) => canSeeComment(user, c));
  const toView = (c: (typeof visible)[number]): CommentView => ({
    id: c.id,
    author: c.author.name,
    agency: c.author.role !== "CLIENT",
    createdAt: formatDateTime(locale, c.createdAt),
    body: c.body,
    internal: c.internal,
    replies: visible.filter((r) => r.parentId === c.id).map(toView),
  });
  const thread = visible.filter((c) => !c.parentId || !visible.some((p) => p.id === c.parentId)).map(toView);

  return (
    <main className="mx-auto w-full max-w-3xl p-6">
      <Link href="/dashboard" className="text-sm text-zinc-600 hover:underline">
        ← {t("Dashboard")}
      </Link>

      <header className="mt-4 mb-6">
        <p className="text-sm text-zinc-500">
          {item.client.companyName} · {t(CONTENT_TYPE_LABEL[item.type])}
          {item.plannedDate && ` · ${t("planned {date}", { date: item.plannedDate.toISOString().slice(0, 10) })}`}
        </p>
        <h1 className="text-2xl font-semibold">{item.topic ?? t("No topic yet")}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
          <span className={`rounded-full px-2 py-0.5 ${STATUS_LABEL[item.status].className}`}>
            {t(STATUS_LABEL[item.status].label)}
          </span>
          <span className="text-zinc-600">{t("Revision rounds left: {count}", { count: revisionRoundsLeft(item) })}</span>
          {showText && versionCount > 0 && (
            <Link href={`/items/${item.id}/versions`} className="text-blue-700 hover:underline">
              {t("Version history ({count})", { count: versionCount })}
            </Link>
          )}
        </div>
      </header>

      {canEdit ? (
        <DraftEditor
          // Remount when a new version arrives (AI draft or another save) so the editor shows it.
          key={latest?.id ?? "empty"}
          itemId={item.id}
          baseVersionId={latest?.id ?? null}
          baseVersionNumber={latest?.number ?? null}
          initialHtml={latest?.body ?? ""}
        />
      ) : (
        <section className="mb-6 rounded-xl border border-zinc-200 bg-white p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-medium text-zinc-500">
              {t("Current text")} {latest && `(v${latest.number}, ${latest.source === "AI_DRAFT" ? t("AI draft") : t("edited")})`}
              {item.approvedAt && <span className="ml-2 text-emerald-700">· {t("approved {date}", { date: formatDateTime(locale, item.approvedAt) })}</span>}
            </h2>
            {exportable && <ExportButtons itemId={item.id} plainText={htmlToText(latest.body)} />}
          </div>
          {!showText || !latest ? (
            <p className="text-zinc-500">{t("No text to show yet.")}</p>
          ) : (
            // Safe to render: every body is sanitised before it is stored (src/domain/html.ts).
            <article className="content-body" dangerouslySetInnerHTML={{ __html: latest.body }} />
          )}
        </section>
      )}

      {isAgency && (
        <p className="mb-3 flex flex-wrap items-center gap-3 text-sm text-zinc-600">
          {t("AI generations used: {used} of {limit}", { used: successfulAi, limit: aiLimit })}
          {successfulAi >= aiLimit &&
            (user.role === "ADMIN" ? (
              <GrantGenerationButton itemId={item.id} />
            ) : (
              <span className="text-amber-700">{t("Limit reached: ask the Administrator to allow more.")}</span>
            ))}
        </p>
      )}

      <ItemActions
        itemId={item.id}
        events={availableEvents(item.status, user.role)}
        latestVersionId={latest?.id ?? null}
        canRequestAi={isAgency && item.status === "DRAFTING" && successfulAi < aiLimit}
        failedAiRequestId={
          lastAiRequest && (lastAiRequest.status === "FAILED" || lastAiRequest.status === "TIMED_OUT") ? lastAiRequest.id : null
        }
      />

      <Comments itemId={item.id} thread={thread} canMarkInternal={canMarkCommentInternal(user)} />
    </main>
  );
}
