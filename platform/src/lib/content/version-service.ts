import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import type { CurrentUser } from "@/lib/auth/current-user";
import { isBlankHtml, MAX_CONTENT_HTML_LENGTH, sanitizeContentHtml } from "@/domain/html";
import { loadItemForActor } from "./items";

export class VersionError extends Error {
  constructor(public readonly code: "FORBIDDEN_ROLE" | "LOCKED" | "EMPTY" | "TOO_LONG" | "CONFLICT" | "UNCHANGED") {
    super(code);
    this.name = "VersionError";
  }
}

/**
 * FR-21: an Editor (or the Administrator) saves the draft text; every save is a new version.
 * Text can only change while the item is in Drafting, so text under client review or
 * already approved is locked (FR-25).
 *
 * `baseVersionId` is the version the editor started from. If someone saved in the meantime
 * the save is refused instead of silently overwriting their work.
 */
export async function saveVersion(actor: CurrentUser, itemId: string, input: { body: string; baseVersionId: string | null }) {
  if (actor.role === "CLIENT") throw new VersionError("FORBIDDEN_ROLE");
  if (input.body.length > MAX_CONTENT_HTML_LENGTH) throw new VersionError("TOO_LONG");

  const body = sanitizeContentHtml(input.body);
  if (isBlankHtml(body)) throw new VersionError("EMPTY");

  return db.$transaction(async (tx) => {
    const item = await loadItemForActor(actor, itemId, tx);
    if (item.status !== "DRAFTING") throw new VersionError("LOCKED");

    const latest = await tx.contentVersion.findFirst({
      where: { contentItemId: item.id },
      orderBy: { number: "desc" },
      select: { id: true, number: true, body: true },
    });
    if ((latest?.id ?? null) !== input.baseVersionId) throw new VersionError("CONFLICT");
    if (latest && latest.body === body) throw new VersionError("UNCHANGED");

    // The unique (contentItemId, number) index rejects a parallel save that raced past the check.
    const version = await tx.contentVersion.create({
      data: { contentItemId: item.id, number: (latest?.number ?? 0) + 1, body, source: "EDITOR", authorId: actor.id },
      select: { id: true, number: true },
    });
    await audit(tx, {
      actorId: actor.id,
      action: "content.version_saved",
      entityType: "ContentItem",
      entityId: item.id,
      data: { versionId: version.id, number: version.number },
    });
    return version;
  });
}

/**
 * FR-22: restore an earlier version by saving a copy of it as the newest version. History is
 * never rewritten, so the restore itself stays visible in the version list.
 */
export async function restoreVersion(actor: CurrentUser, itemId: string, versionId: string) {
  if (actor.role === "CLIENT") throw new VersionError("FORBIDDEN_ROLE");
  return db.$transaction(async (tx) => {
    const item = await loadItemForActor(actor, itemId, tx);
    if (item.status !== "DRAFTING") throw new VersionError("LOCKED");

    const source = await tx.contentVersion.findFirst({ where: { id: versionId, contentItemId: item.id } });
    if (!source) throw new VersionError("CONFLICT");
    const latest = await tx.contentVersion.findFirst({
      where: { contentItemId: item.id },
      orderBy: { number: "desc" },
      select: { number: true, body: true },
    });
    if (latest && latest.body === source.body) throw new VersionError("UNCHANGED");

    const version = await tx.contentVersion.create({
      data: {
        contentItemId: item.id,
        number: (latest?.number ?? 0) + 1,
        body: source.body,
        source: "RESTORED",
        authorId: actor.id,
        briefId: source.briefId,
      },
      select: { id: true, number: true },
    });
    await audit(tx, {
      actorId: actor.id,
      action: "content.version_restored",
      entityType: "ContentItem",
      entityId: item.id,
      data: { from: source.number, to: version.number },
    });
    return version;
  });
}
