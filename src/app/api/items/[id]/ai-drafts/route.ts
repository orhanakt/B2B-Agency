import type { NextRequest } from "next/server";
import { z } from "zod";
import { requestDraft, retryDraft } from "@/lib/ai/draft-service";
import { MAX_EDITOR_INSTRUCTIONS } from "@/domain/brief";
import { handle, json, parseJson, requireApiUser } from "@/lib/http";

const body = z.union([
  z.object({ retryOf: z.string().min(1) }),
  z.object({ instructions: z.string().max(MAX_EDITOR_INSTRUCTIONS).optional() }),
]);

/** Start an AI draft (FR-15) or retry a failed one (FR-19). Returns 202 with the request id to poll. */
export const POST = handle(async (req: NextRequest, ctx: RouteContext<"/api/items/[id]/ai-drafts">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const input = await parseJson(req, body);
  const request =
    "retryOf" in input ? await retryDraft(user, id, input.retryOf) : await requestDraft(user, id, input);
  return json(202, { requestId: request.id });
});
