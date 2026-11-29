"use client";

import { useTransition } from "react";
import { useT } from "@/i18n/client";
import { setLocaleAction } from "@/i18n/actions";

/** NFR-13: switch between Turkish and English. */
export function LanguageSwitcher() {
  const { t, locale } = useT();
  const [pending, startTransition] = useTransition();
  return (
    <div role="group" aria-label={t("Interface language")} className="flex overflow-hidden rounded-md border border-zinc-300 text-xs">
      {(["TR", "EN"] as const).map((l) => (
        <button
          key={l}
          type="button"
          lang={l === "TR" ? "tr" : "en"}
          aria-pressed={locale === l}
          disabled={pending || locale === l}
          onClick={() => startTransition(() => setLocaleAction(l))}
          className={`px-2 py-1 ${locale === l ? "bg-zinc-900 text-white" : "bg-white hover:bg-zinc-100"}`}
        >
          {l === "TR" ? "Türkçe" : "English"}
        </button>
      ))}
    </div>
  );
}
