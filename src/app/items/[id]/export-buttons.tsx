"use client";

import { useState } from "react";
import { useT } from "@/i18n/client";

/** FR-29: copy the approved text, or download it as .docx / .txt. */
export function ExportButtons({ itemId, plainText }: { itemId: string; plainText: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState<"ok" | "failed" | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied("ok");
    } catch {
      setCopied("failed");
    }
    setTimeout(() => setCopied(null), 2500);
  }

  const btn = "rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100";
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={copy} className={btn}>
        {copied === "ok" ? t("Copied") : copied === "failed" ? t("Copy failed") : t("Copy text")}
      </button>
      <a href={`/api/items/${itemId}/export?format=docx`} className={btn} download>
        .docx
      </a>
      <a href={`/api/items/${itemId}/export?format=txt`} className={btn} download>
        .txt
      </a>
      <span className="sr-only" role="status">
        {copied === "ok" ? t("Text copied to clipboard") : ""}
      </span>
    </div>
  );
}
