/**
 * AI generation limit and timeout (FR-18, FR-19, NFR-2).
 */

export const DEFAULT_AI_GENERATION_LIMIT = 5;
/** A request with no answer after this long is treated as failed (FR-19). */
export const AI_TIMEOUT_MS = 90_000;

export type AiRequestStatus = "PENDING" | "SUCCEEDED" | "FAILED" | "TIMED_OUT";

/**
 * Only successful generations use up the limit; failed and timed-out attempts do not (FR-19).
 * A pending request blocks a new one so an editor cannot fire several in parallel.
 */
export function checkAiRequestAllowed(input: {
  requests: { status: AiRequestStatus }[];
  extraAiGenerations: number;
  limit?: number;
}): { allowed: true } | { allowed: false; reason: "LIMIT_REACHED" | "REQUEST_IN_PROGRESS" } {
  const limit = (input.limit ?? DEFAULT_AI_GENERATION_LIMIT) + input.extraAiGenerations;
  if (input.requests.some((r) => r.status === "PENDING")) {
    return { allowed: false, reason: "REQUEST_IN_PROGRESS" };
  }
  const used = input.requests.filter((r) => r.status === "SUCCEEDED").length;
  if (used >= limit) {
    return { allowed: false, reason: "LIMIT_REACHED" };
  }
  return { allowed: true };
}

export function isTimedOut(requestedAt: Date, now: Date = new Date()): boolean {
  return now.getTime() - requestedAt.getTime() > AI_TIMEOUT_MS;
}
