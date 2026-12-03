import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getAiSettings } from "@/lib/settings";
import { checkAiRequestAllowed, isTimedOut } from "@/domain/ai-limits";
import { MAX_EDITOR_INSTRUCTIONS, toAiBriefPayload } from "@/domain/brief";
import { looksLikeHtml, sanitizeContentHtml, textToHtml } from "@/domain/html";
import type { CurrentUser } from "@/lib/auth/current-user";
import { loadItemForActor } from "@/lib/content/items";
import { logError } from "@/lib/error-log";
import { mockDraft, sendDraftJob, isMockAiEnabled, type DraftCallback, type DraftJob } from "./n8n-client";

export class DraftRequestError extends Error {
  constructor(
    public readonly code: "WRONG_STATUS" | "NO_BRIEF" | "NO_TOPIC" | "LIMIT_REACHED" | "REQUEST_IN_PROGRESS" | "INSTRUCTIONS_TOO_LONG" | "FORBIDDEN_ROLE",
  ) {
    super(code);
    this.name = "DraftRequestError";
  }
}

/**
 * UC-3 Generate AI Draft. Creates a PENDING AiRequest and hands the job to n8n.
 * Returns immediately; the result arrives through `completeDraft` (the n8n callback).
 */
export async function requestDraft(
  actor: CurrentUser,
  itemId: string,
  input: { instructions?: string; retryOfId?: string },
) {
  if (actor.role === "CLIENT") throw new DraftRequestError("FORBIDDEN_ROLE");
  const instructions = (input.instructions ?? "").trim();
  if (instructions.length > MAX_EDITOR_INSTRUCTIONS) throw new DraftRequestError("INSTRUCTIONS_TOO_LONG");

  const item = await loadItemForActor(actor, itemId);
  if (item.status !== "DRAFTING") throw new DraftRequestError("WRONG_STATUS");
  if (!item.topic) throw new DraftRequestError("NO_TOPIC");

  const brief = await db.brief.findFirst({ where: { clientId: item.clientId }, orderBy: { version: "desc" } });
  if (!brief) throw new DraftRequestError("NO_BRIEF"); // UC-3 1a

  await expireStaleRequests(item.id);
  const settings = await getAiSettings();
  const requests = await db.aiRequest.findMany({ where: { contentItemId: item.id }, select: { status: true } });
  const check = checkAiRequestAllowed({
    requests,
    extraAiGenerations: item.extraAiGenerations,
    limit: settings.generationLimit,
  });
  if (!check.allowed) throw new DraftRequestError(check.reason);

  const request = await db.aiRequest.create({
    data: {
      contentItemId: item.id,
      editorId: actor.id,
      briefId: brief.id,
      topic: item.topic,
      instructions,
      model: settings.model,
      retryOfId: input.retryOfId,
    },
  });

  const job: DraftJob = {
    requestId: request.id,
    // n8n in Docker reaches the app through host.docker.internal, not localhost.
    callbackUrl: `${process.env.AI_CALLBACK_BASE_URL ?? process.env.APP_URL ?? "http://localhost:3000"}/api/ai/callback`,
    contentItemId: item.id,
    contentType: item.type,
    topic: item.topic,
    language: brief.language,
    targetLength: settings.targetLength[item.type],
    brief: toAiBriefPayload(brief), // FR-10: confidential fields removed here
    instructions,
    model: settings.model,
    promptTemplate: settings.promptTemplate,
  };

  if (isMockAiEnabled()) {
    await completeDraft({ requestId: request.id, status: "succeeded", text: mockDraft(job), model: "mock" });
    return request;
  }

  try {
    await sendDraftJob(job);
  } catch (error) {
    await completeDraft({ requestId: request.id, status: "failed", errorCode: "N8N_UNREACHABLE" });
    await logError("ai:n8n", error, { userId: actor.id, data: { requestId: request.id, contentItemId: item.id } });
  }
  return request;
}

/** FR-19 Retry: same brief version, topic and instructions as the failed request. */
export async function retryDraft(actor: CurrentUser, itemId: string, failedRequestId: string) {
  const failed = await db.aiRequest.findFirst({
    where: { id: failedRequestId, contentItemId: itemId, status: { in: ["FAILED", "TIMED_OUT"] } },
  });
  if (!failed) throw new DraftRequestError("WRONG_STATUS");
  return requestDraft(actor, itemId, { instructions: failed.instructions, retryOfId: failed.id });
}

/**
 * Handles the n8n callback. Idempotent: a request that is no longer PENDING is ignored,
 * so a late answer after a timeout cannot overwrite anything.
 */
export async function completeDraft(cb: DraftCallback): Promise<"ok" | "ignored"> {
  return db.$transaction(async (tx) => {
    const request = await tx.aiRequest.findUnique({ where: { id: cb.requestId } });
    if (!request || request.status !== "PENDING") return "ignored";

    if (cb.status === "failed") {
      await tx.aiRequest.update({
        where: { id: request.id },
        data: { status: "FAILED", errorCode: cb.errorCode, completedAt: new Date() },
      });
      return "ok";
    }

    const last = await tx.contentVersion.findFirst({
      where: { contentItemId: request.contentItemId },
      orderBy: { number: "desc" },
      select: { number: true },
    });
    const version = await tx.contentVersion.create({
      data: {
        contentItemId: request.contentItemId,
        number: (last?.number ?? 0) + 1,
        // AI output is untrusted: plain text becomes paragraphs, HTML is reduced to FR-21 formatting.
        body: sanitizeContentHtml(looksLikeHtml(cb.text) ? cb.text : textToHtml(cb.text)),
        source: "AI_DRAFT",
        briefId: request.briefId,
      },
    });
    await tx.aiRequest.update({
      where: { id: request.id },
      data: {
        status: "SUCCEEDED",
        completedAt: new Date(),
        resultVersionId: version.id,
        model: cb.model ?? request.model,
        promptTokens: cb.usage?.promptTokens,
        completionTokens: cb.usage?.completionTokens,
        costUsd: cb.usage?.costUsd,
      },
    });
    await audit(tx, {
      actorId: null,
      action: "ai.draft_received",
      entityType: "ContentItem",
      entityId: request.contentItemId,
      data: { requestId: request.id, versionId: version.id },
    });
    return "ok";
  });
}

/** Marks PENDING requests older than 90 s as TIMED_OUT (FR-19, NFR-2). */
export async function expireStaleRequests(contentItemId: string) {
  const pending = await db.aiRequest.findMany({ where: { contentItemId, status: "PENDING" } });
  const stale = pending.filter((r) => isTimedOut(r.requestedAt));
  if (stale.length) {
    await db.aiRequest.updateMany({
      where: { id: { in: stale.map((r) => r.id) }, status: "PENDING" },
      data: { status: "TIMED_OUT", errorCode: "TIMEOUT", completedAt: new Date() },
    });
  }
}

/** Polled by the editor's browser while waiting for a draft. */
export async function getDraftStatus(actor: CurrentUser, itemId: string, requestId: string) {
  await loadItemForActor(actor, itemId);
  await expireStaleRequests(itemId);
  const request = await db.aiRequest.findFirst({
    where: { id: requestId, contentItemId: itemId },
    select: { id: true, status: true, errorCode: true, resultVersionId: true },
  });
  if (!request) throw new DraftRequestError("WRONG_STATUS");
  return request;
}
