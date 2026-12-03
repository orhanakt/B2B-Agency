"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useT } from "@/i18n/client";
import { CloseIcon, MenuIcon } from "./icons";
import { LanguageSwitcher } from "./language-switcher";
import { SignOutButton } from "./sign-out-button";
import { initials } from "./ui";

export type NavItem = { href: string; label: string; icon: ReactNode };

/**
 * Workspace navigation: a fixed sidebar on wide screens, a top bar with a drawer on small ones.
 * Which links appear is decided on the server from the user's role.
 */
export function AppNav({ groups, user }: { groups: NavItem[][]; user: { name: string; role: string } }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const brand = (
    <Link href="/dashboard" className="font-serif text-lg font-medium tracking-[-0.01em]">
      Content Workspace
    </Link>
  );

  const body = (
    <>
      <nav aria-label={t("Main")} className="flex flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-3 py-2">
        {groups
          .filter((g) => g.length > 0)
          .map((group, i) => (
            <ul key={i} className={`flex flex-col gap-0.5 ${i > 0 ? "border-t border-line pt-5" : ""}`}>
              {group.map((item) => (
                <li key={item.href}>
                  <NavLink item={item} onNavigate={() => setOpen(false)} />
                </li>
              ))}
            </ul>
          ))}
      </nav>
      <div className="flex flex-col gap-3 border-t border-line px-3 pt-4 pb-4">
        <div className="flex items-center gap-3 px-1">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-[13px] font-semibold text-accent"
          >
            {initials(user.name)}
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-medium">{user.name}</span>
            <span className="block truncate text-xs text-ink-2">{user.role}</span>
          </span>
        </div>
        <LanguageSwitcher className="w-full" />
        <SignOutButton />
      </div>
    </>
  );

  return (
    <>
      {/* Wide screens */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-line bg-paper lg:flex">
        <div className="flex h-16 items-center px-6">{brand}</div>
        {body}
      </aside>

      {/* Small screens */}
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-paper/95 px-4 backdrop-blur lg:hidden">
        {brand}
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={t("Menu")}
          className="btn btn-ghost size-10 px-0"
        >
          <MenuIcon size={20} />
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/30" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            id="mobile-nav"
            role="dialog"
            aria-modal="true"
            aria-label={t("Menu")}
            className="absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col bg-paper"
          >
            <div className="flex h-14 items-center justify-between px-4">
              {brand}
              <button
                type="button"
                autoFocus
                onClick={() => setOpen(false)}
                aria-label={t("Close menu")}
                className="btn btn-ghost size-10 px-0"
              >
                <CloseIcon size={20} />
              </button>
            </div>
            {body}
          </div>
        </div>
      )}
    </>
  );
}

function NavLink({ item, onNavigate }: { item: NavItem; onNavigate: () => void }) {
  const pathname = usePathname();
  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-9 items-center gap-3 rounded-lg px-2.5 text-sm transition-colors ${
        active
          ? "bg-surface font-medium text-ink shadow-[0_0_0_1px_var(--line)] [&_svg]:text-accent"
          : "text-ink-2 hover:bg-sunken hover:text-ink"
      }`}
    >
      {item.icon}
      {item.label}
    </Link>
  );
}
