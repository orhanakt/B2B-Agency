import type { Instrumentation } from "next";

/**
 * NFR-19: every unexpected server error (pages, server actions, route handlers) is stored with
 * time, user ID and module. Route handlers wrapped in `handle()` log their own errors.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logError, userIdFromCookieHeader } = await import("@/lib/error-log");
  const digest = typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : undefined;
  await logError(`${context.routeType}:${context.routePath}`, error, {
    userId: await userIdFromCookieHeader(request.headers.cookie),
    data: { method: request.method, path: request.path, digest: digest ?? null },
  });
};
