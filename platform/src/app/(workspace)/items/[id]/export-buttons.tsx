"use client";

import { useState } from "react";
import { useT } from "@/i18n/client";
import { CopyIcon, DownloadIcon } from "@/components/icons";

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

  const btn = "btn btn-secondary btn-sm";
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button type="button" onClick={copy} className={btn}>
        <CopyIcon size={15} />
        {copied === "ok" ? t("Copied") : copied === "failed" ? t("Copy failed") : t("Copy text")}
      </button>
      <a href={`/api/items/${itemId}/export?format=docx`} className={btn} download>
        <DownloadIcon size={15} />
        .docx
      </a>
      <a href={`/api/items/${itemId}/export?format=txt`} className={btn} download>
        <DownloadIcon size={15} />
        .txt
      </a>
      <span className="sr-only" role="status">
        {copied === "ok" ? t("Text copied to clipboard") : ""}
      </span>
    </div>
  );
}
