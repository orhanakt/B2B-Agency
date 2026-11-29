import type { NextRequest } from "next/server";
import { z } from "zod";
import { saveVersion } from "@/lib/content/version-service";
import { MAX_CONTENT_HTML_LENGTH } from "@/domain/html";
import { handle, json, parseJson, requireApiUser } from "@/lib/http";

const body = z.object({
  body: z.string().max(MAX_CONTENT_HTML_LENGTH),
  baseVersionId: z.string().min(1).nullable(),
});

/** FR-21: save the edited draft as a new version. */
export const POST = handle(async (req: NextRequest, ctx: RouteContext<"/api/items/[id]/versions">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const version = await saveVersion(user, id, await parseJson(req, body));
  return json(201, version);
});
