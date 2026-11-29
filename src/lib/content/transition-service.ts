import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db, type Tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { enqueueEmail } from "@/lib/email/outbox";
import { applyEvent, TransitionError, type ContentEvent, type ItemChanges } from "@/domain/content-status";
import type { CurrentUser } from "@/lib/auth/current-user";
import { loadItemForActor } from "./items";

const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";

/**
 * Runs one state-machine event for a content item: checks access, applies the domain rule,
 * saves the result, writes the audit entry and queues emails, all in one transaction.
 */
export async function runTransition(actor: CurrentUser, itemId: string, event: ContentEvent) {
  return db.$transaction(async (tx) => {
    const item = await loadItemForActor(actor, itemId, tx);

    const changes = applyEvent(
      {
        status: item.status,
        revisionCount: item.revisionCount,
        extraRoundsGranted: item.extraRoundsGranted,
        latestVersionId: item.latestVersion?.id ?? null,
      },
      event,
      actor.role,
    );

    // Optimistic lock: only update if nobody changed the status in the meantime.
    const { count } = await tx.contentItem.updateMany({
      where: { id: item.id, status: item.status },
      data: toUpdate(changes, actor.id),
    });
    if (count === 0) {
      throw new TransitionError("INVALID_TRANSITION", "The item was changed by someone else; reload and try again");
    }

    if (event.type === "REQUEST_REVISION") {
      await tx.comment.create({ data: { contentItemId: item.id, authorId: actor.id, body: event.comment } });
    }

    await audit(tx, {
      actorId: actor.id,
      action: `content.${changes.effect}`,
      entityType: "ContentItem",
      entityId: item.id,
      data: { from: item.status, to: changes.status, event: event as unknown as Prisma.InputJsonObject },
    });

    await notify(tx, item, changes, event);
    return changes;
  });
}

function toUpdate(changes: ItemChanges, actorId: string): Prisma.ContentItemUncheckedUpdateManyInput {
  const now = new Date();
  const data: Prisma.ContentItemUncheckedUpdateManyInput = { status: changes.status };
  if (changes.revisionCount !== undefined) data.revisionCount = changes.revisionCount;
  if (changes.extraRoundsGranted !== undefined) data.extraRoundsGranted = changes.extraRoundsGranted;

  switch (changes.effect) {
    case "submitted_for_review":
    case "extra_round_declined":
      // Restarts the FR-36 reminder clock.
      data.submittedForReviewAt = now;
      data.reviewReminderSentAt = null;
      data.reviewEscalatedAt = null;
      break;
    case "approved":
      data.approvedVersionId = changes.approvedVersionId;
      data.approvedById = actorId;
      data.approvedAt = now;
      break;
    case "delivered":
      data.deliveredAt = now;
      break;
  }
  return data;
}

type LoadedItem = Awaited<ReturnType<typeof loadItemForActor>>;

/** Emails required by FR-35. */
async function notify(tx: Tx, item: LoadedItem, changes: ItemChanges, event: ContentEvent) {
  const link = `${appUrl()}/items/${item.id}`;
  const topic = item.topic ?? "Content item";

  const clientUsers = () =>
    tx.user.findMany({ where: { clientId: item.clientId, role: "CLIENT", isActive: true }, select: { email: true } });
  const admins = () => tx.user.findMany({ where: { role: "ADMIN", isActive: true }, select: { email: true } });
  const editor = async () => {
    const id = item.editorId ?? item.client.assignedEditorId;
    return id ? tx.user.findMany({ where: { id, isActive: true }, select: { email: true } }) : [];
  };

  const send = async (recipients: { email: string }[], template: Parameters<typeof enqueueEmail>[2], extra = {}) => {
    for (const r of recipients) await enqueueEmail(tx, r.email, template, { topic, link, ...extra });
  };

  switch (changes.effect) {
    case "submitted_for_review":
      return send(await clientUsers(), "submitted_for_review");
    case "revision_requested":
    case "extra_round_granted":
      return send(await editor(), "revision_requested", {
        comment: event.type === "REQUEST_REVISION" ? event.comment : "Extra revision round granted",
      });
    case "approved":
      return send([...(await editor()), ...(await admins())], "approved");
    case "awaiting_agency_decision":
      return send(await admins(), "extra_revision_requested");
  }
}
