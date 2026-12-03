"use client";

import { startTransition, useActionState } from "react";
import type { AiSettings } from "@/lib/settings";
import { useT } from "@/i18n/client";
import { saveAiSettings, type SaveState } from "./actions";

const input = "input";

function FieldError({ message }: { message?: string }) {
  const { t } = useT();
  return message ? <p className="text-[13px] text-danger">{t(message)}</p> : null;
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
      className="flex flex-col gap-8"
    >
      <div key={version} className="flex flex-col gap-8">
      <section className="panel">
        <h2 className="panel-head panel-title">{t("Model and limit")}</h2>
        <div className="grid gap-5 p-5 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {t("AI model name")}
            <input name="model" defaultValue={initial.model} required aria-invalid={!!err.model} className={input} />
            <FieldError message={err.model} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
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

      <section className="panel">
        <h2 className="panel-head panel-title">{t("Target length in words (FR-16)")}</h2>
        <div className="grid gap-5 p-5 sm:grid-cols-2">
          {(
            [
              ["linkedin", t("LinkedIn post"), initial.targetLength.LINKEDIN_POST],
              ["blog", t("Blog article"), initial.targetLength.BLOG_ARTICLE],
            ] as const
          ).map(([key, label, range]) => (
            <fieldset key={key} className="flex flex-col gap-1 text-sm">
              <legend className="mb-1.5 font-medium">{label}</legend>
              <div className="flex items-center gap-2">
                <input
                  name={`${key}Min`}
                  type="number"
                  min={10}
                  defaultValue={range.min}
                  aria-label={t("{label} minimum", { label })}
                  aria-invalid={!!err[key]}
                  className={`${input} w-28 font-normal`}
                />
                <span className="text-ink-3">–</span>
                <input
                  name={`${key}Max`}
                  type="number"
                  min={10}
                  defaultValue={range.max}
                  aria-label={t("{label} maximum", { label })}
                  aria-invalid={!!err[key]}
                  className={`${input} w-28 font-normal`}
                />
              </div>
              <FieldError message={err[key]} />
            </fieldset>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2 className="panel-head panel-title">{t("Prompt template")}</h2>
        <div className="p-5">
        <p className="mb-3 text-sm leading-relaxed text-ink-2">
          {t("Placeholders filled in by the n8n workflow:")}{" "}
          {placeholders.map((p) => (
            <code key={p} className="mr-1 rounded bg-sunken px-1.5 py-0.5 font-mono text-xs text-ink">{`{{${p}}}`}</code>
          ))}
        </p>
        <textarea
          name="promptTemplate"
          defaultValue={initial.promptTemplate}
          rows={9}
          required
          aria-label={t("Prompt template")}
          aria-invalid={!!err.promptTemplate}
          className={`${input} font-mono text-[13px]`}
        />
        <FieldError message={err.promptTemplate} />
        </div>
      </section>

      </div>

      <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center gap-3 bg-paper/95 px-1 py-4 backdrop-blur">
        <button
          type="submit"
          name="intent"
          value="save"
          disabled={pending}
          className="btn btn-primary"
        >
          {pending ? t("Saving…") : t("Save settings")}
        </button>
        <button
          type="submit"
          name="intent"
          value="reset"
          disabled={pending}
          formNoValidate
          className="btn btn-secondary"
        >
          {t("Restore defaults")}
        </button>
        {state.message && (
          <p role="status" className={`text-sm ${state.ok ? "text-success" : "text-danger"}`}>
            {t(state.message)}
          </p>
        )}
      </div>
    </form>
  );
}
