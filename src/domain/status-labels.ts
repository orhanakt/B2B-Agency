import type { ContentStatus, Role } from "./content-status";
import { tk } from "../i18n/translate";

/**
 * One name and colour per status, used on every screen (SRS 6.1). Labels are English
 * translation keys; render them with t(label) so they follow the user's language (NFR-13).
 */
export const STATUS_LABEL: Record<ContentStatus, { label: string; className: string }> = {
  PLANNED: { label: tk("Planned"), className: "bg-zinc-100 text-zinc-800" },
  DRAFTING: { label: tk("Drafting"), className: "bg-blue-100 text-blue-900" },
  CLIENT_REVIEW: { label: tk("Client review"), className: "bg-amber-100 text-amber-900" },
  REVISION_REQUESTED: { label: tk("Revision requested"), className: "bg-orange-100 text-orange-900" },
  AWAITING_AGENCY_DECISION: { label: tk("Awaiting agency decision"), className: "bg-purple-100 text-purple-900" },
  APPROVED: { label: tk("Approved"), className: "bg-emerald-100 text-emerald-900" },
  DELIVERED: { label: tk("Delivered"), className: "bg-green-200 text-green-950" },
  CANCELLED: { label: tk("Cancelled"), className: "bg-zinc-200 text-zinc-600 line-through" },
};

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: tk("Administrator"),
  EDITOR: tk("Editor"),
  CLIENT: tk("Client representative"),
};

export const CONTENT_TYPE_LABEL = { LINKEDIN_POST: tk("LinkedIn post"), BLOG_ARTICLE: tk("Blog article") } as const;
