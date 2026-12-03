import "server-only";
import { db, type Tx } from "@/lib/db";
import { canAccessItem, type Actor } from "@/domain/access";

export class NotFoundOrForbidden extends Error {
  constructor() {
    super("Not found");
    this.name = "NotFoundOrForbidden";
  }
}

/**
 * Loads an item only if the actor may access it (FR-5, NFR-8). Missing and forbidden
 * items look the same to the caller, so ids of other clients' items are not revealed.
 */
export async function loadItemForActor(actor: Actor, itemId: string, client: Pick<Tx, "contentItem"> = db) {
  const item = await client.contentItem.findUnique({
    where: { id: itemId },
    include: {
      client: { select: { id: true, companyName: true, assignedEditorId: true } },
      versions: { orderBy: { number: "desc" }, take: 1, select: { id: true, number: true } },
    },
  });
  if (!item || !canAccessItem(actor, item)) throw new NotFoundOrForbidden();
  return { ...item, latestVersion: item.versions[0] ?? null };
}
