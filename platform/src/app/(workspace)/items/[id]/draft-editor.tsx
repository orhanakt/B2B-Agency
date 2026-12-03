"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { RichTextEditor } from "@/components/rich-text-editor";
import { useT } from "@/i18n/client";
import { tk } from "@/i18n/translate";

const MESSAGES: Record<string, string> = {
  EMPTY: tk("The text is empty."),
  UNCHANGED: tk("Nothing changed since the last version."),
  CONFLICT: tk("Someone saved a newer version. Copy your changes, reload the page and try again."),
  LOCKED: tk("The text is locked because the item is no longer in drafting."),
  TOO_LONG: tk("The text is too long."),
};

/** FR-21: edit the current version; each save creates a new version on the server. */
export function DraftEditor({
  itemId,
  baseVersionId,
  baseVersionNumber,
  initialHtml,
}: {
  itemId: string;
  baseVersionId: string | null;
  baseVersionNumber: number | null;
  initialHtml: string;
}) {
  const { t } = useT();
  const router = useRouter();
  const [html, setHtml] = useState(initialHtml);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save() {
    setSaving(true);
    setMessage(null);
    const res = await fetch(`/api/items/${itemId}/versions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body: html, baseVersionId }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) {
      setMessage({ ok: false, text: t(MESSAGES[data.error] ?? "Saving failed.") });
      return;
    }
    setDirty(false);
    setMessage({ ok: true, text: t("Saved as version {number}.", { number: data.number }) });
    router.refresh();
  }

  return (
    <section>
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <h2 className="text-[13px] font-medium text-ink-2">
          {baseVersionNumber ? t("Draft (editing from v{number})", { number: baseVersionNumber }) : t("Draft (no text yet)")}
        </h2>
        {dirty && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-warn">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
            {t("Unsaved changes")}
          </span>
        )}
      </div>
      <RichTextEditor
        label={t("Draft text")}
        initialHtml={initialHtml}
        onChange={(value) => {
          setHtml(value);
          setDirty(true);
          setMessage(null);
        }}
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={save} disabled={saving || !dirty} className="btn btn-primary">
          {saving ? t("Saving…") : t("Save version")}
        </button>
        {message && (
          <p role="status" className={`text-sm ${message.ok ? "text-success" : "text-danger"}`}>
            {message.text}
          </p>
        )}
      </div>
    </section>
  );
}
