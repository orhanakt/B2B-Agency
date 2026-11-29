"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loadItemForActor, NotFoundOrForbidden } from "@/lib/content/items";
import { canMarkCommentInternal } from "@/domain/access";
import { tk } from "@/i18n/translate";

export type ActionResult = { ok: boolean; message: string | null };

/** FR-18: after the generation limit is reached, only the Administrator can allow more requests. */
export async function grantExtraGenerationAction(itemId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || user.role !== "ADMIN") return { ok: false, message: tk("Only the Administrator can allow more AI generations.") };
  await db.$transaction(async (tx) => {
    const item = await tx.contentItem.update({
      where: { id: itemId },
      data: { extraAiGenerations: { increment: 1 } },
      select: { extraAiGenerations: true },
    });
    await audit(tx, {
      actorId: user.id,
      action: "ai.extra_generation_granted",
      entityType: "ContentItem",
      entityId: itemId,
      data: { extraAiGenerations: item.extraAiGenerations },
    });
  });
  refresh();
  return { ok: true, message: tk("One more AI generation allowed.") };
}

const commentSchema = z.object({
  body: z.string().trim().min(1, tk("Write a comment")).max(5000, tk("At most 5000 characters")),
  parentId: z
    .string()
    .optional()
    .transform((v) => v || null),
  internal: z.boolean(),
});

/**
 * FR-28: comments and replies on a content item. Agency staff can mark a comment as
 * internal; internal comments are never shown to Client Representatives. A reply to an
 * internal comment is internal too, so a thread never leaks to the client halfway.
 */
export async function addCommentAction(itemId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: tk("Please sign in again.") };

  const parsed = commentSchema.safeParse({
    body: formData.get("body") ?? "",
    parentId: formData.get("parentId") ?? undefined,
    internal: formData.get("internal") === "on",
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };

  try {
    await loadItemForActor(user, itemId);
  } catch (e) {
    if (e instanceof NotFoundOrForbidden) return { ok: false, message: tk("Not found.") };
    throw e;
  }

  let internal = parsed.data.internal && canMarkCommentInternal(user);
  if (parsed.data.parentId) {
    const parent = await db.comment.findFirst({
      where: { id: parsed.data.parentId, contentItemId: itemId },
      select: { internal: true },
    });
    // Clients cannot reply to (or even see) internal comments.
    if (!parent || (parent.internal && user.role === "CLIENT")) return { ok: false, message: tk("Comment not found.") };
    internal = internal || parent.internal;
  }

  await db.$transaction(async (tx) => {
    const comment = await tx.comment.create({
      data: { contentItemId: itemId, authorId: user.id, body: parsed.data.body, parentId: parsed.data.parentId, internal },
    });
    await audit(tx, {
      actorId: user.id,
      action: "comment.created",
      entityType: "ContentItem",
      entityId: itemId,
      data: { commentId: comment.id, internal },
    });
  });
  refresh();
  return { ok: true, message: null };
}
