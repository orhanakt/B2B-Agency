"use client";

import { startTransition, useActionState } from "react";
import type { AiSettings } from "@/lib/settings";
import { useT } from "@/i18n/client";
import { saveAiSettings, type SaveState } from "./actions";

const input = "rounded-md border border-zinc-300 px-3 py-2 aria-[invalid=true]:border-red-500";

function FieldError({ message }: { message?: string }) {
  const { t } = useT();
  return message ? <p className="text-sm text-red-700">{t(message)}</p> : null;
}

/**
 * `version` changes whenever the saved settings change, which remounts the fields so they
 * show the stored values (e.g. after Restore defaults) while keeping the status message.
 */
export function AiSettingsForm({
  initial,
  placeholders,
  version,
}: {
  initial: AiSettings;
  placeholders: string[];
  version: string;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState<SaveState, FormData>(saveAiSettings, { ok: false, message: null });
  const err = state.fieldErrors ?? {};

  return (
    <form
      // Submitted manually so React does not reset the fields when validation fails.
      onSubmit={(e) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => action(formData));
      }}
      className="flex flex-col gap-6"
    >
      <div key={version} className="flex flex-col gap-6">
      <section className="rounded-xl border border-zinc-200 bg-white p-4">
        <h2 className="mb-3 font-medium">{t("Model and limit")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            {t("AI model name")}
            <input name="model" defaultValue={initial.model} required aria-invalid={!!err.model} className={input} />
            <FieldError message={err.model} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {t("AI generations per content item (FR-18)")}
            <input
              name="generationLimit"
              type="number"
              min={1}
              max={50}
              defaultValue={initial.generationLimit}
              required
              aria-invalid={!!err.generationLimit}
              className={input}
            />
            <FieldError message={err.generationLimit} />
          </label>
        </div>
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-4">
        <h2 className="mb-3 font-medium">{t("Target length in words (FR-16)")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {(
            [
              ["linkedin", t("LinkedIn post"), initial.targetLength.LINKEDIN_POST],
              ["blog", t("Blog article"), initial.targetLength.BLOG_ARTICLE],
            ] as const
          ).map(([key, label, range]) => (
            <fieldset key={key} className="flex flex-col gap-1 text-sm">
              <legend className="mb-1">{label}</legend>
              <div className="flex items-center gap-2">
                <input
                  name={`${key}Min`}
                  type="number"
                  min={10}
                  defaultValue={range.min}
                  aria-label={t("{label} minimum", { label })}
                  aria-invalid={!!err[key]}
                  className={`${input} w-28`}
                />
                <span>–</span>
                <input
                  name={`${key}Max`}
                  type="number"
                  min={10}
                  defaultValue={range.max}
                  aria-label={t("{label} maximum", { label })}
                  aria-invalid={!!err[key]}
                  className={`${input} w-28`}
                />
              </div>
              <FieldError message={err[key]} />
            </fieldset>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-zinc-200 bg-white p-4">
        <h2 className="mb-1 font-medium">{t("Prompt template")}</h2>
        <p className="mb-3 text-sm text-zinc-600">
          {t("Placeholders filled in by the n8n workflow:")}{" "}
          {placeholders.map((p) => (
            <code key={p} className="mr-1 rounded bg-zinc-100 px-1 text-xs">{`{{${p}}}`}</code>
          ))}
        </p>
        <textarea
          name="promptTemplate"
          defaultValue={initial.promptTemplate}
          rows={9}
          required
          aria-label={t("Prompt template")}
          aria-invalid={!!err.promptTemplate}
          className={`${input} w-full font-mono text-sm`}
        />
        <FieldError message={err.promptTemplate} />
      </section>

      </div>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          name="intent"
          value="save"
          disabled={pending}
          className="rounded-md bg-zinc-900 px-4 py-2 text-white disabled:opacity-60"
        >
          {pending ? t("Saving…") : t("Save settings")}
        </button>
        <button
          type="submit"
          name="intent"
          value="reset"
          disabled={pending}
          formNoValidate
          className="rounded-md border border-zinc-300 px-4 py-2 disabled:opacity-60"
        >
          {t("Restore defaults")}
        </button>
        {state.message && (
          <p role="status" className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-700"}`}>
            {t(state.message)}
          </p>
        )}
      </div>
    </form>
  );
}
