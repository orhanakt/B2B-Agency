import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { loadItemForActor } from "@/lib/content/items";
import { blocksToDocx } from "@/lib/content/export";
import { blocksToText, exportFileName, htmlToBlocks } from "@/domain/html";
import { handle, HttpError, requireApiUser } from "@/lib/http";

/** FR-29: download approved text as .docx or .txt. Only Approved or Delivered items. */
export const GET = handle(async (req: NextRequest, ctx: RouteContext<"/api/items/[id]/export">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const format = req.nextUrl.searchParams.get("format");
  if (format !== "docx" && format !== "txt") throw new HttpError(400, "INVALID_FORMAT");

  const item = await loadItemForActor(user, id);
  if ((item.status !== "APPROVED" && item.status !== "DELIVERED") || !item.approvedVersionId) {
    throw new HttpError(409, "NOT_APPROVED", "Only approved content can be exported");
  }

  // Export exactly what the client approved.
  const version = await db.contentVersion.findUniqueOrThrow({ where: { id: item.approvedVersionId } });
  const blocks = htmlToBlocks(version.body);
  const fileName = exportFileName(item.topic, format);
  const disposition = `attachment; filename="${fileName.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;

  if (format === "txt") {
    return new Response("﻿" + blocksToText(blocks), {
      headers: { "content-type": "text/plain; charset=utf-8", "content-disposition": disposition },
    });
  }

  const buffer = await blocksToDocx(blocks, { title: item.topic ?? "Content", client: item.client.companyName });
  return new Response(new Uint8Array(buffer), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "content-disposition": disposition,
    },
  });
});
