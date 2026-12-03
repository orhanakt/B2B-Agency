/**
 * Content item state machine (SRS Figure 1, FR-23 .. FR-27, FR-30).
 *
 * This file is pure: no database, no Next.js. Every status change in the app must go
 * through `applyEvent`, so the rules live in exactly one place and are unit tested.
 */

export type ContentStatus =
  | "PLANNED"
  | "DRAFTING"
  | "CLIENT_REVIEW"
  | "REVISION_REQUESTED"
  | "AWAITING_AGENCY_DECISION"
  | "APPROVED"
  | "DELIVERED"
  | "CANCELLED";

export type Role = "ADMIN" | "EDITOR" | "CLIENT";

/** Revision rounds included in every item (FR-27). */
export const INCLUDED_REVISION_ROUNDS = 2;
/** Minimum length of the comment that must accompany a revision request (FR-26). */
export const MIN_REVISION_COMMENT_LENGTH = 10;

export type EditorialChecklist = {
  factsVerified: boolean;
  readabilityChecked: boolean;
  toneMatchesBrief: boolean;
};

export type ContentEvent =
  | { type: "START_DRAFT" }
  | { type: "SUBMIT_FOR_REVIEW"; checklist: EditorialChecklist }
  | { type: "APPROVE"; versionId: string }
  | { type: "REQUEST_REVISION"; comment: string }
  | { type: "GRANT_EXTRA_ROUND" }
  | { type: "DECLINE_EXTRA_ROUND" }
  | { type: "RESUME_EDITING" }
  | { type: "MARK_DELIVERED" }
  | { type: "CANCEL" };

export type ContentEventType = ContentEvent["type"];

/** The part of a content item the state machine needs. */
export type ItemState = {
  status: ContentStatus;
  revisionCount: number;
  extraRoundsGranted: number;
  /** Id of the newest saved version, or null if nothing has been written yet. */
  latestVersionId: string | null;
};

/** Fields the caller must persist after a successful event. */
export type ItemChanges = {
  status: ContentStatus;
  revisionCount?: number;
  extraRoundsGranted?: number;
  approvedVersionId?: string;
  /** Tells the caller which side effects to run (emails, timestamps, audit entry). */
  effect:
    | "draft_started"
    | "submitted_for_review"
    | "approved"
    | "revision_requested"
    | "awaiting_agency_decision"
    | "extra_round_granted"
    | "extra_round_declined"
    | "editing_resumed"
    | "delivered"
    | "cancelled";
};

export class TransitionError extends Error {
  constructor(
    public readonly code:
      | "INVALID_TRANSITION"
      | "FORBIDDEN_ROLE"
      | "CHECKLIST_INCOMPLETE"
      | "COMMENT_TOO_SHORT"
      | "NO_VERSION"
      | "STALE_VERSION",
    message: string,
  ) {
    super(message);
    this.name = "TransitionError";
  }
}

type Rule = {
  from: readonly ContentStatus[];
  roles: readonly Role[];
};

/** Who may fire each event, and from which statuses. */
export const RULES: Record<ContentEventType, Rule> = {
  START_DRAFT: { from: ["PLANNED"], roles: ["EDITOR", "ADMIN"] },
  SUBMIT_FOR_REVIEW: { from: ["DRAFTING"], roles: ["EDITOR", "ADMIN"] },
  APPROVE: { from: ["CLIENT_REVIEW"], roles: ["CLIENT"] },
  REQUEST_REVISION: { from: ["CLIENT_REVIEW"], roles: ["CLIENT"] },
  GRANT_EXTRA_ROUND: { from: ["AWAITING_AGENCY_DECISION"], roles: ["ADMIN"] },
  DECLINE_EXTRA_ROUND: { from: ["AWAITING_AGENCY_DECISION"], roles: ["ADMIN"] },
  RESUME_EDITING: { from: ["REVISION_REQUESTED"], roles: ["EDITOR", "ADMIN"] },
  MARK_DELIVERED: { from: ["APPROVED"], roles: ["EDITOR", "ADMIN"] },
  CANCEL: {
    from: ["PLANNED", "DRAFTING", "CLIENT_REVIEW", "REVISION_REQUESTED", "AWAITING_AGENCY_DECISION"],
    roles: ["ADMIN"],
  },
};

/** Revision rounds the client may still use without an agency decision. */
export function revisionRoundsLeft(item: Pick<ItemState, "revisionCount" | "extraRoundsGranted">): number {
  return Math.max(0, INCLUDED_REVISION_ROUNDS + item.extraRoundsGranted - item.revisionCount);
}

/** Events the given role may fire on the item right now (used to render buttons). */
export function availableEvents(status: ContentStatus, role: Role): ContentEventType[] {
  return (Object.keys(RULES) as ContentEventType[]).filter(
    (type) => RULES[type].from.includes(status) && RULES[type].roles.includes(role),
  );
}

export function applyEvent(item: ItemState, event: ContentEvent, role: Role): ItemChanges {
  const rule = RULES[event.type];

  if (!rule.roles.includes(role)) {
    throw new TransitionError("FORBIDDEN_ROLE", `${role} cannot ${event.type}`);
  }
  if (!rule.from.includes(item.status)) {
    throw new TransitionError("INVALID_TRANSITION", `Cannot ${event.type} from ${item.status}`);
  }

  switch (event.type) {
    case "START_DRAFT":
      return { status: "DRAFTING", effect: "draft_started" };

    case "SUBMIT_FOR_REVIEW": {
      const { factsVerified, readabilityChecked, toneMatchesBrief } = event.checklist;
      if (!(factsVerified && readabilityChecked && toneMatchesBrief)) {
        throw new TransitionError("CHECKLIST_INCOMPLETE", "All three editorial checks must be confirmed");
      }
      if (!item.latestVersionId) {
        throw new TransitionError("NO_VERSION", "There is no text to submit");
      }
      return { status: "CLIENT_REVIEW", effect: "submitted_for_review" };
    }

    case "APPROVE":
      // The client approves what they saw. If the editor saved a newer version meanwhile,
      // the approval is rejected and the client must reload.
      if (!item.latestVersionId || event.versionId !== item.latestVersionId) {
        throw new TransitionError("STALE_VERSION", "The text changed since you opened it; reload and review again");
      }
      return { status: "APPROVED", approvedVersionId: event.versionId, effect: "approved" };

    case "REQUEST_REVISION":
      if (event.comment.trim().length < MIN_REVISION_COMMENT_LENGTH) {
        throw new TransitionError(
          "COMMENT_TOO_SHORT",
          `A revision request needs a comment of at least ${MIN_REVISION_COMMENT_LENGTH} characters`,
        );
      }
      if (revisionRoundsLeft(item) === 0) {
        // Not counted yet: it only becomes a revision round if the Administrator grants it.
        return { status: "AWAITING_AGENCY_DECISION", effect: "awaiting_agency_decision" };
      }
      return {
        status: "REVISION_REQUESTED",
        revisionCount: item.revisionCount + 1,
        effect: "revision_requested",
      };

    case "GRANT_EXTRA_ROUND":
      return {
        status: "REVISION_REQUESTED",
        extraRoundsGranted: item.extraRoundsGranted + 1,
        revisionCount: item.revisionCount + 1,
        effect: "extra_round_granted",
      };

    case "DECLINE_EXTRA_ROUND":
      return { status: "CLIENT_REVIEW", effect: "extra_round_declined" };

    case "RESUME_EDITING":
      return { status: "DRAFTING", effect: "editing_resumed" };

    case "MARK_DELIVERED":
      return { status: "DELIVERED", effect: "delivered" };

    case "CANCEL":
      return { status: "CANCELLED", effect: "cancelled" };
  }
}
