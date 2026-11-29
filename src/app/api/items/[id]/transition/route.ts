import type { NextRequest } from "next/server";
import { z } from "zod";
import { runTransition } from "@/lib/content/transition-service";
import { handle, json, parseJson, requireApiUser } from "@/lib/http";

/** Body = one state-machine event (see src/domain/content-status.ts). */
const eventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("START_DRAFT") }),
  z.object({
    type: z.literal("SUBMIT_FOR_REVIEW"),
    checklist: z.object({
      factsVerified: z.boolean(),
      readabilityChecked: z.boolean(),
      toneMatchesBrief: z.boolean(),
    }),
  }),
  z.object({ type: z.literal("APPROVE"), versionId: z.string().min(1) }),
  z.object({ type: z.literal("REQUEST_REVISION"), comment: z.string().max(5000) }),
  z.object({ type: z.literal("GRANT_EXTRA_ROUND") }),
  z.object({ type: z.literal("DECLINE_EXTRA_ROUND") }),
  z.object({ type: z.literal("RESUME_EDITING") }),
  z.object({ type: z.literal("MARK_DELIVERED") }),
  z.object({ type: z.literal("CANCEL") }),
]);

export const POST = handle(async (req: NextRequest, ctx: RouteContext<"/api/items/[id]/transition">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const event = await parseJson(req, eventSchema);
  const changes = await runTransition(user, id, event);
  return json(200, { status: changes.status });
});
