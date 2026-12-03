"use client";

import { useTransition } from "react";
import { useT } from "@/i18n/client";
import { setLocaleAction } from "@/i18n/actions";

/** NFR-13: switch between Turkish and English. */
export function LanguageSwitcher({ className = "" }: { className?: string }) {
  const { t, locale } = useT();
  const [pending, startTransition] = useTransition();
  return (
    <div
      role="group"
      aria-label={t("Interface language")}
      className={`inline-flex rounded-lg border border-line bg-sunken p-0.5 text-xs ${className}`}
    >
      {(["TR", "EN"] as const).map((l) => (
        <button
          key={l}
          type="button"
          lang={l === "TR" ? "tr" : "en"}
          aria-pressed={locale === l}
          disabled={pending || locale === l}
          onClick={() => startTransition(() => setLocaleAction(l))}
          className={`flex-1 rounded-md px-2.5 py-1 font-medium transition-colors ${
            locale === l ? "bg-surface text-ink shadow-[0_0_0_1px_var(--line)]" : "cursor-pointer text-ink-2 hover:text-ink"
          }`}
        >
          {l === "TR" ? "Türkçe" : "English"}
        </button>
      ))}
    </div>
  );
}
