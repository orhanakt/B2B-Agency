/**
 * Role-based access rules (FR-5, FR-28, NFR-8).
 *
 * Pure functions: the server loads the user and the record, then asks these functions.
 * Every route handler and server component must check access on the server; hiding a
 * button in the UI is never enough.
 */

import type { Role } from "./content-status";

export type Actor = {
  id: string;
  role: Role;
  /** Organisation of a CLIENT user; null for agency staff. */
  clientId: string | null;
};

export type ClientRef = {
  id: string;
  assignedEditorId: string | null;
};

export type ItemRef = {
  clientId: string;
  editorId: string | null;
  client: ClientRef;
};

/**
 * Administrator: every client.
 * Editor: clients assigned to them.
 * Client Representative: only their own organisation.
 */
export function canAccessClient(actor: Actor, client: ClientRef): boolean {
  switch (actor.role) {
    case "ADMIN":
      return true;
    case "EDITOR":
      return client.assignedEditorId === actor.id;
    case "CLIENT":
      return actor.clientId === client.id;
  }
}

/**
 * Same as client access, plus: an editor the Administrator assigned to one specific item
 * (FR-12, FR-14) can work on that item even if the client is assigned to someone else.
 */
export function canAccessItem(actor: Actor, item: ItemRef): boolean {
  if (actor.role === "EDITOR" && item.editorId === actor.id) return true;
  return canAccessClient(actor, item.client);
}

/** Internal comments are only for agency staff (FR-28). */
export function canSeeComment(actor: Actor, comment: { internal: boolean }): boolean {
  return !comment.internal || actor.role !== "CLIENT";
}

export function canMarkCommentInternal(actor: Actor): boolean {
  return actor.role !== "CLIENT";
}

/** Clients only see text the agency has sent them, never work in progress. */
export function canSeeDraftText(actor: Actor, status: string): boolean {
  if (actor.role !== "CLIENT") return true;
  return ["CLIENT_REVIEW", "REVISION_REQUESTED", "AWAITING_AGENCY_DECISION", "APPROVED", "DELIVERED"].includes(status);
}
