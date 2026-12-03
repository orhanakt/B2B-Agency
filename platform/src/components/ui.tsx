import type { ReactNode } from "react";

/** Status pill; `className` is one of the `.st-*` colours from STATUS_LABEL. */
export function StatusBadge({ label, className, ring }: { label: string; className: string; ring?: boolean }) {
  return <span className={`badge ${className} ${ring ? "overdue-ring" : ""}`}>{label}</span>;
}

/** Empty list or section: a quiet note, optionally with the next step. */
export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 px-5 py-8 text-sm text-ink-2">
      <div>{children}</div>
      {action}
    </div>
  );
}

/** Initials for a person's name, used in avatars. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts.at(-1)![0] : "")).toLocaleUpperCase("tr-TR");
}
