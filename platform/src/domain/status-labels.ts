import type { ContentStatus, Role } from "./content-status";
import { tk } from "../i18n/translate";

/**
 * One name and colour per status, used on every screen (SRS 6.1). The colour classes are
 * defined in globals.css (`.st-*`). Labels are English
 * translation keys; render them with t(label) so they follow the user's language (NFR-13).
 */
export const STATUS_LABEL: Record<ContentStatus, { label: string; className: string }> = {
  PLANNED: { label: tk("Planned"), className: "st-planned" },
  DRAFTING: { label: tk("Drafting"), className: "st-drafting" },
  CLIENT_REVIEW: { label: tk("Client review"), className: "st-review" },
  REVISION_REQUESTED: { label: tk("Revision requested"), className: "st-revision" },
  AWAITING_AGENCY_DECISION: { label: tk("Awaiting agency decision"), className: "st-decision" },
  APPROVED: { label: tk("Approved"), className: "st-approved" },
  DELIVERED: { label: tk("Delivered"), className: "st-delivered" },
  CANCELLED: { label: tk("Cancelled"), className: "st-cancelled" },
};

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: tk("Administrator"),
  EDITOR: tk("Editor"),
  CLIENT: tk("Client representative"),
};

export const CONTENT_TYPE_LABEL = { LINKEDIN_POST: tk("LinkedIn post"), BLOG_ARTICLE: tk("Blog article") } as const;
