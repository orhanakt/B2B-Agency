import "server-only";
import { z } from "zod";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/current-user";
import { TransitionError } from "@/domain/content-status";
import { NotFoundOrForbidden } from "@/lib/content/items";
import { DraftRequestError } from "@/lib/ai/draft-service";
import { VersionError } from "@/lib/content/version-service";
import { logError } from "@/lib/error-log";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message = code,
  ) {
    super(message);
  }
}

export async function requireApiUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "UNAUTHENTICATED");
  return user;
}

export async function parseJson<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new HttpError(400, "INVALID_BODY", z.prettifyError(parsed.error));
  return parsed.data;
}

/** Wraps a route handler so domain errors become consistent JSON responses. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (error) {
      if (error instanceof HttpError) return json(error.status, { error: error.code, message: error.message });
      // NFR-8: other clients' items return 404, never their content.
      if (error instanceof NotFoundOrForbidden) return json(404, { error: "NOT_FOUND" });
      if (error instanceof TransitionError) {
        return json(error.code === "FORBIDDEN_ROLE" ? 403 : 409, { error: error.code, message: error.message });
      }
      if (error instanceof VersionError) {
        const status = error.code === "FORBIDDEN_ROLE" ? 403 : error.code === "EMPTY" || error.code === "TOO_LONG" ? 400 : 409;
        return json(status, { error: error.code });
      }
      if (error instanceof DraftRequestError) {
        return json(error.code === "FORBIDDEN_ROLE" ? 403 : 409, { error: error.code });
      }
      // NFR-19: unexpected errors are stored with time, user and module.
      const user = await getCurrentUser().catch(() => null);
      const req = args[0] instanceof Request ? args[0] : null;
      await logError(req ? `api:${new URL(req.url).pathname}` : "api", error, {
        userId: user?.id,
        data: req ? { method: req.method } : undefined,
      });
      return json(500, { error: "INTERNAL" });
    }
  };
}

export function json(status: number, body: unknown): Response {
  return Response.json(body, { status });
}
