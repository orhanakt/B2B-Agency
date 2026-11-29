import type { NextRequest } from "next/server";
import { getDraftStatus } from "@/lib/ai/draft-service";
import { handle, json, requireApiUser } from "@/lib/http";

/** Polled by the editor while a draft is being generated. */
export const GET = handle(async (_req: NextRequest, ctx: RouteContext<"/api/items/[id]/ai-drafts/[requestId]">) => {
  const user = await requireApiUser();
  const { id, requestId } = await ctx.params;
  return json(200, await getDraftStatus(user, id, requestId));
});
