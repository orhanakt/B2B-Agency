"use client";

import { startTransition, useActionState } from "react";
import { FormMessage, inputClass, submitWithoutReset } from "@/components/form";
import type { BriefTextField } from "@/domain/brief";
import { saveBriefAction, type BriefFormState } from "./actions";
import { useT } from "@/i18n/client";

type Field = { name: BriefTextField; label: string; value: string; confidential: boolean; required: boolean; hint: string };
type StoredFile = { id: string; fileName: string; sizeBytes: number };

const formatSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

/** FR-8 brief form with confidential markers (FR-10) and reference files. Every save is a new version (FR-9). */
export function BriefForm({
  clientId,
  fields,
  language,
  files,
  version,
}: {
  clientId: string;
  fields: Field[];
  language: "TR" | "EN";
  files: StoredFile[];
  version: number;
}) {
  const { t } = useT();
  const [state, action, pending] = useActionState<BriefFormState, FormData>(saveBriefAction.bind(null, clientId), {
    ok: false,
    message: null,
  });
  const err = state.fieldErrors ?? {};

  return (
    <form
      onSubmit={submitWithoutReset(action, startTransition)}
      className="flex flex-col gap-4"
    >
      {/* Remount on a new version so the fields show what was stored. */}
      <div key={version} className="flex flex-col gap-4">
        <div className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-4">
          {fields.map((f) => (
            <div key={f.name} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <label htmlFor={f.name} className="text-sm font-medium">
                  {f.label}
                  {f.required && <span className="text-red-700"> *</span>}
                </label>
                <label className="flex items-center gap-2 text-xs text-zinc-600">
                  <input
                    type="checkbox"
                    name="confidential"
                    value={f.name}
                    defaultChecked={f.confidential}
                    aria-label={t("{label}: confidential, never sent to AI", { label: f.label })}
                  />
                  {t("Confidential: never sent to AI")}
                </label>
              </div>
              <textarea
                id={f.name}
                name={f.name}
                defaultValue={f.value}
                rows={f.name === "businessDescription" ? 4 : 2}
                required={f.required}
                maxLength={5000}
                aria-invalid={!!err[f.name]}
                aria-describedby={`${f.name}-hint`}
                className={`${inputClass} w-full`}
              />
              <span id={`${f.name}-hint`} className={`text-xs ${err[f.name] ? "text-red-700" : "text-zinc-500"}`}>
                {err[f.name] ? t(err[f.name]) : f.hint}
              </span>
            </div>
          ))}

          <label className="flex max-w-xs flex-col gap-1 text-sm">
            <span className="font-medium">
              {t("Content language")} <span className="text-red-700">*</span>
            </span>
            <select name="language" defaultValue={language} className={inputClass}>
              <option value="TR">{t("Turkish")}</option>
              <option value="EN">{t("English")}</option>
            </select>
          </label>
        </div>

        <fieldset className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4">
          <legend className="px-1 text-sm font-medium">{t("Reference files")}</legend>
          {files.length > 0 && (
            <ul className="flex flex-col gap-1 text-sm">
              {files.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-2">
                  <a href={`/api/brief-files/${f.id}`} className="text-blue-700 underline">
                    {f.fileName}
                  </a>
                  <span className="flex items-center gap-3 text-xs text-zinc-600">
                    {formatSize(f.sizeBytes)}
                    <label className="flex items-center gap-1">
                      <input type="checkbox" name="removeFile" value={f.id} aria-label={t("Remove {name}", { name: f.fileName })} /> {t("Remove")}
                    </label>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <input
            type="file"
            name="files"
            multiple
            accept=".pdf,.docx,.jpg,.jpeg,.png,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png"
            aria-describedby="files-hint"
            aria-invalid={!!err.files}
            className="text-sm"
          />
          <span id="files-hint" className={`text-xs ${err.files ? "text-red-700" : "text-zinc-500"}`}>
            {err.files ?? t("PDF, DOCX, JPG or PNG, up to 10 MB each, at most 5 per save.")}
          </span>
        </fieldset>
      </div>

      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-md bg-zinc-900 px-4 py-2 text-white disabled:opacity-60">
          {pending ? t("Saving…") : version === 0 ? t("Submit brief") : t("Save new version")}
        </button>
        <FormMessage ok={state.ok} message={state.message} />
      </div>
    </form>
  );
}
