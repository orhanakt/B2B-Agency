"use client";

import { startTransition, useActionState } from "react";
import { Field, FormMessage, inputClass, submitWithoutReset } from "@/components/form";
import type { FormState } from "./actions";
import { useT } from "@/i18n/client";

type Values = { companyName: string; sector: string; contactName: string; contactEmail: string; assignedEditorId: string | null };

/** FR-7 client profile form, used for both create and edit. */
export function ClientForm({
  action: serverAction,
  editors,
  initial,
  submitLabel,
  title,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  editors: { id: string; name: string }[];
  initial?: Values;
  submitLabel: string;
  title: string;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState<FormState, FormData>(serverAction, { ok: false, message: null });
  const err = state.fieldErrors ?? {};

  return (
    <form onSubmit={submitWithoutReset(action, startTransition)} className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-4">
      <h2 className="font-medium">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Company name" error={err.companyName}>
          <input name="companyName" defaultValue={initial?.companyName} required aria-invalid={!!err.companyName} className={inputClass} />
        </Field>
        <Field label="Sector" error={err.sector}>
          <input name="sector" defaultValue={initial?.sector} required aria-invalid={!!err.sector} className={inputClass} />
        </Field>
        <Field label="Contact person" error={err.contactName}>
          <input name="contactName" defaultValue={initial?.contactName} required aria-invalid={!!err.contactName} className={inputClass} />
        </Field>
        <Field label="Contact email" error={err.contactEmail}>
          <input
            name="contactEmail"
            type="email"
            defaultValue={initial?.contactEmail}
            required
            aria-invalid={!!err.contactEmail}
            className={inputClass}
          />
        </Field>
        <Field label="Assigned editor" error={err.assignedEditorId}>
          <select name="assignedEditorId" defaultValue={initial?.assignedEditorId ?? ""} className={inputClass}>
            <option value="">{t("Unassigned")}</option>
            {editors.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-md bg-zinc-900 px-4 py-2 text-sm text-white disabled:opacity-60">
          {pending ? t("Saving…") : submitLabel}
        </button>
        <FormMessage ok={state.ok} message={state.message} />
      </div>
    </form>
  );
}
