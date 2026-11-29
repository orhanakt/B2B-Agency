"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ContentEventType } from "@/domain/content-status";
import { useT } from "@/i18n/client";
import { tk } from "@/i18n/translate";

/** API error codes → messages (translation keys). */
const ERRORS: Record<string, string> = {
  FORBIDDEN_ROLE: tk("You are not allowed to do this."),
  INVALID_TRANSITION: tk("This action is not possible in the current status. Reload the page."),
  CHECKLIST_INCOMPLETE: tk("All three editorial checks must be confirmed."),
  COMMENT_TOO_SHORT: tk("A revision request needs a comment of at least 10 characters."),
  NO_VERSION: tk("There is no text to submit."),
  STALE_VERSION: tk("The text changed since you opened it; reload and review again."),
  WRONG_STATUS: tk("AI drafts can only be requested while drafting."),
  NO_BRIEF: tk("The client has not submitted a brief yet."),
  NO_TOPIC: tk("Set a topic before requesting a draft."),
  LIMIT_REACHED: tk("The AI generation limit for this item is reached."),
  REQUEST_IN_PROGRESS: tk("A draft is already being generated."),
  INSTRUCTIONS_TOO_LONG: tk("Instructions can be at most 500 characters."),
};

const LABELS: Record<ContentEventType, string> = {
  START_DRAFT: tk("Start drafting"),
  SUBMIT_FOR_REVIEW: tk("Submit for review"),
  APPROVE: tk("Approve"),
  REQUEST_REVISION: tk("Request revision"),
  GRANT_EXTRA_ROUND: tk("Grant extra round"),
  DECLINE_EXTRA_ROUND: tk("Decline extra round"),
  RESUME_EDITING: tk("Resume editing"),
  MARK_DELIVERED: tk("Mark as delivered"),
  CANCEL: tk("Cancel item"),
};

type Props = {
  itemId: string;
  events: ContentEventType[];
  latestVersionId: string | null;
  canRequestAi: boolean;
  failedAiRequestId: string | null;
};

/**
 * Action buttons for the content item page. The server decides which events are offered
 * and re-checks every one of them, so this component holds no business rules.
 */
export function ItemActions({ itemId, events, latestVersionId, canRequestAi, failedAiRequestId }: Props) {
  const { t } = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [checklist, setChecklist] = useState({ factsVerified: false, readabilityChecked: false, toneMatchesBrief: false });
  const [comment, setComment] = useState("");
  const [instructions, setInstructions] = useState("");

  async function post(url: string, body: unknown) {
    setBusy(true);
    setError(null);
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(ERRORS[data.error] ?? data.message ?? "Something went wrong");
      return null;
    }
    return data;
  }

  async function fire(type: ContentEventType) {
    const body =
      type === "SUBMIT_FOR_REVIEW"
        ? { type, checklist }
        : type === "APPROVE"
          ? { type, versionId: latestVersionId }
          : type === "REQUEST_REVISION"
            ? { type, comment }
            : { type };
    if (await post(`/api/items/${itemId}/transition`, body)) router.refresh();
  }

  async function generate(retryOf?: string) {
    const data = await post(`/api/items/${itemId}/ai-drafts`, retryOf ? { retryOf } : { instructions });
    if (!data) return;
    // Poll until the draft arrives or the request fails / times out (FR-19, NFR-2).
    setBusy(true);
    for (let i = 0; i < 50; i++) {
      const res = await fetch(`/api/items/${itemId}/ai-drafts/${data.requestId}`);
      const status = await res.json();
      if (status.status !== "PENDING") {
        setBusy(false);
        if (status.status !== "SUCCEEDED") setError("The draft could not be generated. You can retry.");
        router.refresh();
        return;
      }
      await new Promise((r) => setTimeout(r, 2000));
    }
    setBusy(false);
    router.refresh();
  }

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white p-4">
      {canRequestAi && (
        <div className="flex flex-col gap-2">
          <label className="text-sm">
            {t("Instructions for the AI (optional, max 500)")}
            <textarea
              maxLength={500}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="mt-1 w-full rounded-md border border-zinc-300 p-2"
            />
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => generate()} className="rounded-md bg-blue-700 px-3 py-1.5 text-white disabled:opacity-60">
              {t("Generate AI draft")}
            </button>
            {failedAiRequestId && (
              <button type="button" disabled={busy} onClick={() => generate(failedAiRequestId)} className="rounded-md border border-zinc-300 px-3 py-1.5 disabled:opacity-60">
                {t("Retry")}
              </button>
            )}
          </div>
        </div>
      )}

      {events.includes("SUBMIT_FOR_REVIEW") && (
        <fieldset className="flex flex-col gap-1 text-sm">
          <legend className="mb-1 font-medium">{t("Editorial checklist")}</legend>
          {(
            [
              ["factsVerified", tk("Facts verified")],
              ["readabilityChecked", tk("Readability checked")],
              ["toneMatchesBrief", tk("Tone matches the brief")],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2">
              <input type="checkbox" checked={checklist[key]} onChange={(e) => setChecklist({ ...checklist, [key]: e.target.checked })} />
              {t(label)}
            </label>
          ))}
        </fieldset>
      )}

      {events.includes("REQUEST_REVISION") && (
        <label className="text-sm">
          {t("What should change? (at least 10 characters)")}
          <textarea value={comment} onChange={(e) => setComment(e.target.value)} className="mt-1 w-full rounded-md border border-zinc-300 p-2" />
        </label>
      )}

      <div className="flex flex-wrap gap-2">
        {events.map((type) => (
          <button
            key={type}
            type="button"
            disabled={busy}
            onClick={() => fire(type)}
            className={`rounded-md px-3 py-1.5 text-sm disabled:opacity-60 ${
              type === "APPROVE" || type === "MARK_DELIVERED"
                ? "bg-emerald-700 text-white"
                : type === "CANCEL"
                  ? "border border-red-300 text-red-700"
                  : "bg-zinc-900 text-white"
            }`}
          >
            {t(LABELS[type])}
          </button>
        ))}
        {events.length === 0 && !canRequestAi && <p className="text-sm text-zinc-500">{t("No actions available for you right now.")}</p>}
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {t(error)}
        </p>
      )}
    </section>
  );
}
