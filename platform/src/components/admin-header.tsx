import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeftIcon } from "./icons";

/**
 * Page title block shared by every workspace page. The sidebar carries the main navigation,
 * so a back link is only shown where the page sits under another page (an item, a client).
 * `subtitle` may be a list; its parts are shown side by side.
 */
export function PageHeader({
  title,
  subtitle,
  back,
  children,
}: {
  title: ReactNode;
  subtitle?: ReactNode | ReactNode[];
  back?: { href: string; label: string };
  children?: ReactNode;
}) {
  const parts = Array.isArray(subtitle) ? subtitle.filter(Boolean) : subtitle ? [subtitle] : [];
  return (
    <header className="mb-8">
      {back && (
        <Link
          href={back.href}
          className="-ml-1 mb-3 inline-flex items-center gap-1 rounded-md py-1 pr-2 text-sm text-ink-2 hover:text-ink"
        >
          <ChevronLeftIcon size={16} />
          <span className="max-w-[40ch] truncate">{back.label}</span>
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="font-serif text-[2rem] leading-tight font-medium tracking-[-0.01em] text-balance">{title}</h1>
          {parts.length > 0 && (
            <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
              {parts.map((p, i) => (
                <span key={i}>{p}</span>
              ))}
            </p>
          )}
        </div>
        {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      </div>
    </header>
  );
}
