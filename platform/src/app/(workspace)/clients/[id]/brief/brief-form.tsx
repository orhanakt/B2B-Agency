"use client";

import { startTransition, useActionState } from "react";
import { FormMessage, inputClass, submitWithoutReset } from "@/components/form";
import type { BriefTextField } from "@/domain/brief";
import { saveBriefAction, type BriefFormState } from "./actions";
import { useT } from "@/i18n/client";
import { FileIcon, LockIcon } from "@/components/icons";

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
    <form onSubmit={submitWithoutReset(action, startTransition)} className="flex flex-col gap-8">
      {/* Remount on a new version so the fields show what was stored. */}
      <div key={version} className="flex flex-col gap-8">
        <div className="panel divide-y divide-line">
          {fields.map((f) => (
            <div key={f.name} className="flex flex-col gap-2 px-5 py-5">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <label htmlFor={f.name} className="text-[15px] font-medium">
                  {f.label}
                  {f.required && <span className="text-danger"> *</span>}
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-line px-2.5 py-1 text-xs text-ink-2 transition-colors hover:border-line-strong has-checked:border-[#f0dcae] has-checked:bg-warn-soft has-checked:text-warn">
                  <input
                    type="checkbox"
                    name="confidential"
                    value={f.name}
                    defaultChecked={f.confidential}
                    aria-label={t("{label}: confidential, never sent to AI", { label: f.label })}
                    className="size-3.5"
                  />
                  <LockIcon size={13} />
                  {t("Confidential: never sent to AI")}
                </label>
              </div>
              <textarea
                id={f.name}
                name={f.name}
                defaultValue={f.value}
                rows={f.name === "businessDescription" ? 5 : 3}
                required={f.required}
                maxLength={5000}
                aria-invalid={!!err[f.name]}
                aria-describedby={`${f.name}-hint`}
                className={inputClass}
              />
              <span id={`${f.name}-hint`} className={`text-[13px] ${err[f.name] ? "text-danger" : "text-ink-3"}`}>
                {err[f.name] ? t(err[f.name]) : f.hint}
              </span>
            </div>
          ))}

          <div className="px-5 py-5">
            <label className="flex max-w-xs flex-col gap-2 text-sm">
              <span className="text-[15px] font-medium">
                {t("Content language")} <span className="text-danger">*</span>
              </span>
              <select name="language" defaultValue={language} className={inputClass}>
                <option value="TR">{t("Turkish")}</option>
                <option value="EN">{t("English")}</option>
              </select>
            </label>
          </div>
        </div>

        <fieldset className="panel">
          <legend className="sr-only">{t("Reference files")}</legend>
          <p aria-hidden="true" className="panel-head panel-title">
            {t("Reference files")}
          </p>
          <div className="flex flex-col gap-3 p-5">
            {files.length > 0 && (
              <ul className="flex flex-col divide-y divide-line rounded-lg border border-line">
                {files.map((f) => (
                  <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                    <a href={`/api/brief-files/${f.id}`} className="link inline-flex min-w-0 items-center gap-2">
                      <FileIcon size={16} className="shrink-0 text-ink-3" />
                      <span className="truncate">{f.fileName}</span>
                    </a>
                    <span className="flex items-center gap-4 text-xs text-ink-2">
                      <span>{formatSize(f.sizeBytes)}</span>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 hover:text-danger">
                        <input type="checkbox" name="removeFile" value={f.id} aria-label={t("Remove {name}", { name: f.fileName })} />{" "}
                        {t("Remove")}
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
              aria-label={t("Add reference files")}
              aria-describedby="files-hint"
              aria-invalid={!!err.files}
              className={inputClass}
            />
            <span id="files-hint" className={`text-[13px] ${err.files ? "text-danger" : "text-ink-3"}`}>
              {err.files ?? t("PDF, DOCX, JPG or PNG, up to 10 MB each, at most 5 per save.")}
            </span>
          </div>
        </fieldset>
      </div>

      <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center gap-3 bg-paper/95 px-1 py-4 backdrop-blur">
        <button type="submit" disabled={pending} className="btn btn-primary">
          {pending ? t("Saving…") : version === 0 ? t("Submit brief") : t("Save new version")}
        </button>
        <FormMessage ok={state.ok} message={state.message} />
      </div>
    </form>
  );
}
