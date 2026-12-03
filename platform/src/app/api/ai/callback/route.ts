import type { NextRequest } from "next/server";
import { z } from "zod";
import { completeDraft } from "@/lib/ai/draft-service";
import { WEBHOOK_SECRET_HEADER } from "@/lib/ai/n8n-client";
import { safeEqual } from "@/lib/tokens";
import { handle, HttpError, json, parseJson } from "@/lib/http";

const body = z.discriminatedUnion("status", [
  z.object({
    requestId: z.string().min(1),
    status: z.literal("succeeded"),
    text: z.string().min(1).max(100_000),
    model: z.string().optional(),
    usage: z
      .object({
        promptTokens: z.number().int().nonnegative(),
        completionTokens: z.number().int().nonnegative(),
        costUsd: z.number().nonnegative().optional(),
      })
      .optional(),
  }),
  z.object({ requestId: z.string().min(1), status: z.literal("failed"), errorCode: z.string().max(100) }),
]);

/** n8n posts the generated draft here (SRS 6.3 / 6.4). Authenticated by the shared secret only. */
export const POST = handle(async (req: NextRequest) => {
  const secret = process.env.N8N_WEBHOOK_SECRET;
  const given = req.headers.get(WEBHOOK_SECRET_HEADER) ?? "";
  if (!secret || !safeEqual(given, secret)) throw new HttpError(401, "BAD_SECRET");

  const result = await completeDraft(await parseJson(req, body));
  return json(200, { result });
});
