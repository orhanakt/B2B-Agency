"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";
import { inputClass, submitWithoutReset } from "@/components/form";
import type { FormState } from "../actions";
import { useT } from "@/i18n/client";

type Props = {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  item: {
    id: string;
    type: "LINKEDIN_POST" | "BLOG_ARTICLE";
    topic: string | null;
    plannedDate: string | null;
    editorId: string | null;
    statusLabel: string;
    statusClass: string;
    editable: boolean;
  };
  editors: { id: string; name: string }[];
};

/** One item of the monthly plan: topic, planned date and editor (FR-12, FR-14). */
export function PlanRow({ action: serverAction, item, editors }: Props) {
  const { t } = useT();
  const [state, action, pending] = useActionState<FormState, FormData>(serverAction, { ok: false, message: null });
  const label = item.type === "BLOG_ARTICLE" ? t("Blog") : "LinkedIn";

  return (
    <li>
      <form onSubmit={submitWithoutReset(action, startTransition)} className="flex flex-wrap items-center gap-2 px-4 py-2">
        <span className="w-16 text-xs text-zinc-500">{label}</span>
        <input
          name="topic"
          defaultValue={item.topic ?? ""}
          placeholder={t("Topic")}
          aria-label={t("{label} topic", { label })}
          disabled={!item.editable}
          maxLength={200}
          className={`${inputClass} min-w-48 flex-1`}
        />
        <input
          name="plannedDate"
          type="date"
          defaultValue={item.plannedDate ?? ""}
          aria-label={t("Planned date")}
          disabled={!item.editable}
          className={`${inputClass} w-40`}
        />
        <select
          name="editorId"
          defaultValue={item.editorId ?? ""}
          aria-label={t("Editor")}
          disabled={!item.editable}
          className={`${inputClass} w-40`}
        >
          <option value="">{t("Unassigned")}</option>
          {editors.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
        <Link href={`/items/${item.id}`} className={`rounded-full px-2 py-0.5 text-xs ${item.statusClass}`}>
          {item.statusLabel}
        </Link>
        {item.editable && (
          <button type="submit" disabled={pending} className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 disabled:opacity-60">
            {pending ? "…" : t("Save")}
          </button>
        )}
        {state.message && (
          <span role="status" className={`text-xs ${state.ok ? "text-emerald-700" : "text-red-700"}`}>
            {t(state.message)}
          </span>
        )}
      </form>
    </li>
  );
}
