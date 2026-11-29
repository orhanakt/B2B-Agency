"use client";

import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import type { FormState } from "../actions";

/** FR-12: create the month's planned items now instead of waiting for the daily job. */
export function GenerateButton({ run }: { run: () => Promise<FormState> }) {
  const { t } = useT();
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<FormState | null>(null);
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(async () => setState(await run()))}
        className="rounded-md bg-zinc-900 px-4 py-2 text-sm text-white disabled:opacity-60"
      >
        {pending ? t("Creating…") : t("Create this month's items")}
      </button>
      {state?.message && (
        <span role="status" className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-700"}`}>
          {t(state.message)}
        </span>
      )}
    </div>
  );
}
