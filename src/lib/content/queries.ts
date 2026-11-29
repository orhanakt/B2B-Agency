import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { Actor } from "@/domain/access";

/**
 * Database filter that matches `canAccessItem` (src/domain/access.ts) for list queries.
 * Keep the two in sync: lists use this, single-item reads use `loadItemForActor`.
 */
export function itemWhereForActor(actor: Actor): Prisma.ContentItemWhereInput {
  switch (actor.role) {
    case "ADMIN":
      return {};
    case "EDITOR":
      return { OR: [{ editorId: actor.id }, { client: { assignedEditorId: actor.id } }] };
    case "CLIENT":
      // A client user without an organisation must see nothing, not everything.
      return { clientId: actor.clientId ?? "__none__" };
  }
}
