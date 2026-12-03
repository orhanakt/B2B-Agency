"use client";

import { startTransition, useActionState } from "react";
import { Field, FormMessage, inputClass, submitWithoutReset } from "@/components/form";
import type { FormState } from "../actions";
import { useT } from "@/i18n/client";
import { tk } from "@/i18n/translate";

/** FR-11: monthly package quantities and start month. */
export function PackageForm({
  action: serverAction,
  initial,
  startLocked,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  initial: { linkedinPosts: number; blogArticles: number; startMonth: string } | null;
  startLocked: boolean;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState<FormState, FormData>(serverAction, { ok: false, message: null });
  const err = state.fieldErrors ?? {};

  return (
    <form onSubmit={submitWithoutReset(action, startTransition)} className="panel">
      <h2 className="panel-head panel-title">{t("Monthly package")}</h2>
      <div className="grid gap-5 p-5 sm:grid-cols-3">
        <Field label="LinkedIn posts per month" error={err.linkedinPosts}>
          <input
            name="linkedinPosts"
            type="number"
            min={0}
            max={100}
            defaultValue={initial?.linkedinPosts ?? 12}
            required
            aria-invalid={!!err.linkedinPosts}
            className={inputClass}
          />
        </Field>
        <Field label="Blog articles per month" error={err.blogArticles}>
          <input
            name="blogArticles"
            type="number"
            min={0}
            max={50}
            defaultValue={initial?.blogArticles ?? 2}
            required
            aria-invalid={!!err.blogArticles}
            className={inputClass}
          />
        </Field>
        <Field
          label="Start month"
          error={err.startMonth}
          hint={startLocked ? tk("Locked: items already exist for this package.") : undefined}
        >
          {startLocked && <input type="hidden" name="startMonth" value={initial?.startMonth} />}
          <input
            name={startLocked ? undefined : "startMonth"}
            type="month"
            defaultValue={initial?.startMonth}
            required
            disabled={startLocked}
            aria-invalid={!!err.startMonth}
            className={inputClass}
          />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-4">
        <button type="submit" disabled={pending} className="btn btn-primary">
          {pending ? t("Saving…") : initial ? t("Save package") : t("Define package")}
        </button>
        <FormMessage ok={state.ok} message={state.message} />
      </div>
    </form>
  );
}
