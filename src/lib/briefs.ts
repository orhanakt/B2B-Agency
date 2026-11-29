import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { enqueueEmail } from "@/lib/email/outbox";
import { deleteStoredFile, saveFile } from "@/lib/storage";
import type { CurrentUser } from "@/lib/auth/current-user";
import { canAccessClient } from "@/domain/access";
import {
  detectBriefFileType,
  extensionFor,
  MAX_FILES_PER_BRIEF,
  MAX_FILES_PER_SAVE,
  validateBriefFile,
  type BriefInput,
} from "@/domain/brief";
import { tk } from "@/i18n/translate";

/**
 * `reason` is an English translation key; `fileName` (when set) is shown in front of it,
 * so the action can translate the message into the user's language (NFR-13).
 */
export class BriefError extends Error {
  constructor(
    public readonly code: "FORBIDDEN" | "TOO_MANY_FILES" | "BAD_FILE",
    public readonly reason: string = code,
    public readonly fileName?: string,
  ) {
    super(fileName ? `${fileName}: ${reason}` : reason);
    this.name = "BriefError";
  }
}

const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";

/**
 * FR-8 / FR-9 / FR-10 (UC-1): save the brief as a new version with its reference files.
 * Files kept from the previous version are linked again; removed ones stay on the older
 * versions they belong to, so every AI draft can still be traced to the exact brief.
 */
export async function saveBrief(
  actor: CurrentUser,
  clientId: string,
  input: BriefInput,
  files: { newFiles: File[]; removeFileIds: string[] },
) {
  const client = await db.client.findUnique({
    where: { id: clientId },
    select: { id: true, companyName: true, assignedEditorId: true },
  });
  if (!client || !canAccessClient(actor, client)) throw new BriefError("FORBIDDEN");

  const uploads = files.newFiles.filter((f) => f.size > 0);
  if (uploads.length > MAX_FILES_PER_SAVE) throw new BriefError("TOO_MANY_FILES", tk("Upload at most 5 files at a time")); // MAX_FILES_PER_SAVE

  // Validate everything before writing anything (UC-1 2a).
  const checked = await Promise.all(
    uploads.map(async (file) => {
      const problem = validateBriefFile(file);
      if (problem) throw new BriefError("BAD_FILE", problem, file.name);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const type = detectBriefFileType(bytes, file.name);
      if (!type) throw new BriefError("BAD_FILE", tk("The content is not a PDF, DOCX, JPG or PNG file"), file.name);
      return { file, bytes, type };
    }),
  );

  const latest = await db.brief.findFirst({ where: { clientId }, orderBy: { version: "desc" }, include: { files: true } });
  const kept = (latest?.files ?? []).filter((f) => !files.removeFileIds.includes(f.id));
  if (kept.length + checked.length > MAX_FILES_PER_BRIEF) {
    throw new BriefError("TOO_MANY_FILES", tk("A brief can have at most 10 reference files")); // MAX_FILES_PER_BRIEF
  }

  const stored: string[] = [];
  try {
    const saved = await Promise.all(
      checked.map(async ({ file, bytes, type }) => {
        const storagePath = await saveFile(`briefs/${clientId}`, extensionFor(type), bytes);
        stored.push(storagePath);
        return { fileName: file.name.slice(0, 200), mimeType: type, sizeBytes: file.size, storagePath };
      }),
    );

    return await db.$transaction(async (tx) => {
      const current = await tx.brief.findFirst({ where: { clientId }, orderBy: { version: "desc" }, select: { version: true } });
      const brief = await tx.brief.create({
        data: {
          clientId,
          version: (current?.version ?? 0) + 1,
          authorId: actor.id,
          ...input,
          files: {
            create: [
              ...kept.map((f) => ({ fileName: f.fileName, mimeType: f.mimeType, sizeBytes: f.sizeBytes, storagePath: f.storagePath })),
              ...saved,
            ],
          },
        },
      });

      await audit(tx, {
        actorId: actor.id,
        action: "brief.saved",
        entityType: "Brief",
        entityId: brief.id,
        data: { clientId, version: brief.version, filesAdded: saved.length, filesRemoved: (latest?.files.length ?? 0) - kept.length },
      });

      // UC-1 step 4: tell the assigned editor, unless they made the change themselves.
      if (client.assignedEditorId && client.assignedEditorId !== actor.id) {
        const editor = await tx.user.findUnique({ where: { id: client.assignedEditorId }, select: { email: true, isActive: true } });
        if (editor?.isActive) {
          await enqueueEmail(tx, editor.email, "brief_updated", {
            client: client.companyName,
            version: String(brief.version),
            link: `${appUrl()}/clients/${clientId}/brief`,
          });
        }
      }
      return brief;
    });
  } catch (error) {
    // Do not leave orphaned files behind when the database write fails.
    await Promise.all(stored.map((p) => deleteStoredFile(p).catch(() => {})));
    throw error;
  }
}
