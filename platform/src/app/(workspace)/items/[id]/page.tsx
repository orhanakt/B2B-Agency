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
import { PageHeader } from "@/components/admin-header";
import { StatusBadge } from "@/components/ui";
import { HistoryIcon } from "@/components/icons";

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

  const meta = [
    item.client.companyName,
    t(CONTENT_TYPE_LABEL[item.type]),
    item.plannedDate ? t("planned {date}", { date: item.plannedDate.toISOString().slice(0, 10) }) : null,
  ];

  return (
    <>
      <PageHeader title={item.topic ?? t("No topic yet")} subtitle={meta} back={{ href: "/dashboard", label: t("Dashboard") }} />

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_19rem] xl:gap-x-10">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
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
            <section className="panel" aria-labelledby="text-heading">
              <div className="panel-head">
                <h2 id="text-heading" className="text-[13px] text-ink-2">
                  <span className="font-medium text-ink">{t("Current text")}</span>{" "}
                  {latest && `(v${latest.number}, ${latest.source === "AI_DRAFT" ? t("AI draft") : t("edited")})`}
                  {item.approvedAt && (
                    <span className="ml-2 text-success">· {t("approved {date}", { date: formatDateTime(locale, item.approvedAt) })}</span>
                  )}
                </h2>
                {exportable && <ExportButtons itemId={item.id} plainText={htmlToText(latest.body)} />}
              </div>
              {!showText || !latest ? (
                <p className="px-6 py-12 text-center text-ink-2 sm:px-10">{t("No text to show yet.")}</p>
              ) : (
                // Safe to render: every body is sanitised before it is stored (src/domain/html.ts).
                <article
                  className="content-body mx-auto max-w-[68ch] px-6 py-6 sm:px-10 sm:py-10"
                  dangerouslySetInnerHTML={{ __html: latest.body }}
                />
              )}
            </section>
          )}

        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-8 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="panel divide-y divide-line text-sm">
            <div className="px-4 py-3.5">
              <StatusBadge label={t(STATUS_LABEL[item.status].label)} className={STATUS_LABEL[item.status].className} />
            </div>
            <p className="px-4 py-3 text-ink-2">{t("Revision rounds left: {count}", { count: revisionRoundsLeft(item) })}</p>
            {isAgency && (
              <div className="flex flex-col items-start gap-2 px-4 py-3 text-ink-2">
                <span>{t("AI generations used: {used} of {limit}", { used: successfulAi, limit: aiLimit })}</span>
                {successfulAi >= aiLimit &&
                  (user.role === "ADMIN" ? (
                    <GrantGenerationButton itemId={item.id} />
                  ) : (
                    <span className="text-[13px] text-warn">{t("Limit reached: ask the Administrator to allow more.")}</span>
                  ))}
              </div>
            )}
            {showText && versionCount > 0 && (
              <Link
                href={`/items/${item.id}/versions`}
                className="flex items-center gap-2 rounded-b-xl px-4 py-3 text-accent transition-colors hover:bg-paper"
              >
                <HistoryIcon size={16} />
                {t("Version history ({count})", { count: versionCount })}
              </Link>
            )}
          </div>

          <ItemActions
            itemId={item.id}
            events={availableEvents(item.status, user.role)}
            latestVersionId={latest?.id ?? null}
            canRequestAi={isAgency && item.status === "DRAFTING" && successfulAi < aiLimit}
            failedAiRequestId={
              lastAiRequest && (lastAiRequest.status === "FAILED" || lastAiRequest.status === "TIMED_OUT") ? lastAiRequest.id : null
            }
          />
        </aside>

        <div className="min-w-0 lg:col-start-1 lg:row-start-2">
          <Comments itemId={item.id} thread={thread} canMarkInternal={canMarkCommentInternal(user)} />
        </div>
      </div>
    </>
  );
}
