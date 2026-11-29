import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { readStoredFile } from "@/lib/storage";
import { canAccessClient } from "@/domain/access";
import { handle, HttpError, requireApiUser } from "@/lib/http";

/** Download a brief reference file. Same access rule as the brief itself (FR-5, NFR-8). */
export const GET = handle(async (_req: NextRequest, ctx: RouteContext<"/api/brief-files/[id]">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;

  const file = await db.briefFile.findUnique({
    where: { id },
    include: { brief: { select: { client: { select: { id: true, assignedEditorId: true } } } } },
  });
  if (!file || !canAccessClient(user, file.brief.client)) throw new HttpError(404, "NOT_FOUND");

  const data = await readStoredFile(file.storagePath).catch(() => null);
  if (!data) throw new HttpError(404, "FILE_MISSING");

  const ascii = file.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "");
  return new Response(new Uint8Array(data), {
    headers: {
      "content-type": file.mimeType,
      "content-disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      "x-content-type-options": "nosniff",
      "cache-control": "private, no-store",
    },
  });
});
