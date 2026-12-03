import "server-only";
import type { AiBriefPayload, ContentType } from "@/domain/brief";

/**
 * The fixed request/response contract between the app and the single n8n workflow
 * (SRS 6.3, NFR-18). Changing AI provider means changing the n8n workflow only.
 *
 * Flow (asynchronous, so a slow AI call never holds an HTTP request open):
 *   1. App  → n8n   POST N8N_WEBHOOK_URL         DraftJob          (n8n answers 202 at once)
 *   2. n8n  → Groq API (OpenAI-compatible; default model openai/gpt-oss-120b)
 *   3. n8n  → App   POST {callbackUrl}           DraftCallback     (header x-webhook-secret)
 */
export type DraftJob = {
  requestId: string;
  callbackUrl: string;
  contentItemId: string;
  contentType: ContentType;
  topic: string;
  language: "TR" | "EN";
  targetLength: { min: number; max: number };
  brief: AiBriefPayload;
  instructions: string;
  model: string;
  promptTemplate: string;
};

export type DraftCallback =
  | {
      requestId: string;
      status: "succeeded";
      text: string;
      model?: string;
      usage?: { promptTokens: number; completionTokens: number; costUsd?: number };
    }
  | { requestId: string; status: "failed"; errorCode: string };

export const WEBHOOK_SECRET_HEADER = "x-webhook-secret";

/** Sends the job to n8n. Throws if n8n cannot be reached so the caller can mark the request failed. */
export async function sendDraftJob(job: DraftJob): Promise<void> {
  const url = process.env.N8N_WEBHOOK_URL;
  const secret = process.env.N8N_WEBHOOK_SECRET;
  if (!url || !secret) throw new Error("N8N_WEBHOOK_URL / N8N_WEBHOOK_SECRET are not set");

  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", [WEBHOOK_SECRET_HEADER]: secret },
    body: JSON.stringify(job),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`n8n responded ${res.status}`);
}

/** True when no n8n is configured in development: drafts are then produced by a local mock. */
export function isMockAiEnabled(): boolean {
  return !process.env.N8N_WEBHOOK_URL && process.env.NODE_ENV !== "production";
}

export function mockDraft(job: DraftJob): string {
  return [
    `<h2>${escapeHtml(job.topic)}</h2>`,
    `<p>[MOCK AI DRAFT – set N8N_WEBHOOK_URL to use the real workflow]</p>`,
    `<p>${escapeHtml(job.brief.businessDescription ?? "")}</p>`,
    `<p>Target: ${job.targetLength.min}–${job.targetLength.max} words, language ${job.language}.</p>`,
  ].join("\n");
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
