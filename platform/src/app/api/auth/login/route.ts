import { z } from "zod";
import { verifyLogin } from "@/lib/auth/login";
import { createSession } from "@/lib/auth/session";
import { handle, HttpError, json, parseJson } from "@/lib/http";

const body = z.object({ email: z.email(), password: z.string().min(1) });

export const POST = handle(async (req: Request) => {
  const { email, password } = await parseJson(req, body);
  const result = await verifyLogin(email, password);
  if (!result.ok) {
    throw new HttpError(result.reason === "LOCKED" ? 423 : 401, result.reason);
  }
  await createSession(result.userId);
  return json(200, { ok: true });
});
