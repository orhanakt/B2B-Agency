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
      <form
        onSubmit={submitWithoutReset(action, startTransition)}
        className="grid grid-cols-2 items-center gap-2 px-5 py-3 xl:grid-cols-[4.5rem_minmax(12rem,1fr)_9.5rem_10rem_auto_4.5rem]"
      >
        <span className="col-span-2 text-[13px] text-ink-3 xl:col-span-1">{label}</span>
        <input
          name="topic"
          defaultValue={item.topic ?? ""}
          placeholder={t("Topic")}
          aria-label={t("{label} topic", { label })}
          disabled={!item.editable}
          maxLength={200}
          className={`${inputClass} col-span-2 xl:col-span-1`}
        />
        <input
          name="plannedDate"
          type="date"
          defaultValue={item.plannedDate ?? ""}
          aria-label={t("Planned date")}
          disabled={!item.editable}
          className={inputClass}
        />
        <select
          name="editorId"
          defaultValue={item.editorId ?? ""}
          aria-label={t("Editor")}
          disabled={!item.editable}
          className={inputClass}
        >
          <option value="">{t("Unassigned")}</option>
          {editors.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </select>
        <Link href={`/items/${item.id}`} className={`badge justify-self-start transition-opacity hover:opacity-80 ${item.statusClass}`}>
          {item.statusLabel}
        </Link>
        {item.editable ? (
          <button type="submit" disabled={pending} className="btn btn-secondary btn-sm justify-self-end">
            {pending ? "…" : t("Save")}
          </button>
        ) : (
          <span aria-hidden="true" />
        )}
        {state.message && (
          <span role="status" className={`col-span-2 text-xs xl:col-span-6 xl:text-right ${state.ok ? "text-success" : "text-danger"}`}>
            {t(state.message)}
          </span>
        )}
      </form>
    </li>
  );
}
