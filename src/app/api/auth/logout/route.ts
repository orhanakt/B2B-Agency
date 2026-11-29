import { destroySession } from "@/lib/auth/session";
import { handle, json } from "@/lib/http";

export const POST = handle(async () => {
  await destroySession();
  return json(200, { ok: true });
});
