"use client";

import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { restoreVersionAction } from "./actions";

/** FR-22: copy an earlier version into a new current version. */
export function RestoreButton({ itemId, versionId, number }: { itemId: string; versionId: string; number: number }) {
  const { t } = useT();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(t("Restore version {number}? It becomes the new current text; nothing is deleted.", { number }))) return;
          startTransition(async () => {
            const result = await restoreVersionAction(itemId, versionId);
            if (result?.error) setError(result.error);
          });
        }}
        className="btn btn-secondary btn-sm"
      >
        {pending ? "…" : t("Restore")}
      </button>
      {error && (
        <span role="alert" className="text-xs text-danger">
          {t(error)}
        </span>
      )}
    </span>
  );
}
