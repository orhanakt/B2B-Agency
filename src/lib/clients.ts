import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { enqueueEmail } from "@/lib/email/outbox";
import { generateForPackage } from "@/lib/jobs/monthly-plan";
import { isPlanEditable, planChanges, type ClientInput, type PackageInput, type PlanItemInput } from "@/domain/clients";
import { monthStart } from "@/domain/package-plan";

export class ClientAdminError extends Error {
  constructor(public readonly code: "NOT_FOUND" | "INVALID_EDITOR" | "LOCKED" | "NO_PACKAGE" | "START_LOCKED") {
    super(code);
    this.name = "ClientAdminError";
  }
}

const appUrl = () => process.env.APP_URL ?? "http://localhost:3000";

async function assertEditor(editorId: string | null) {
  if (!editorId) return;
  const editor = await db.user.findUnique({ where: { id: editorId }, select: { role: true, isActive: true } });
  if (!editor || editor.role !== "EDITOR" || !editor.isActive) throw new ClientAdminError("INVALID_EDITOR");
}

/** FR-7: create a client organisation. */
export async function createClient(adminId: string, input: ClientInput) {
  await assertEditor(input.assignedEditorId);
  return db.$transaction(async (tx) => {
    const client = await tx.client.create({ data: input });
    await audit(tx, { actorId: adminId, action: "client.created", entityType: "Client", entityId: client.id, data: input });
    return client;
  });
}

/** FR-7: edit the profile. Changing the assigned editor does not move existing items (FR-14 does that per item). */
export async function updateClient(adminId: string, clientId: string, input: ClientInput) {
  await assertEditor(input.assignedEditorId);
  return db.$transaction(async (tx) => {
    const before = await tx.client.findUnique({ where: { id: clientId } });
    if (!before) throw new ClientAdminError("NOT_FOUND");
    await tx.client.update({ where: { id: clientId }, data: input });
    await audit(tx, {
      actorId: adminId,
      action: "client.updated",
      entityType: "Client",
      entityId: clientId,
      data: {
        before: {
          companyName: before.companyName,
          sector: before.sector,
          contactName: before.contactName,
          contactEmail: before.contactEmail,
          assignedEditorId: before.assignedEditorId,
        },
        after: input,
      },
    });
  });
}

/**
 * FR-11: define the client's monthly package. One package per client; changing the
 * quantities affects months that have not been generated yet. The start month can only
 * change while no items exist.
 */
export async function savePackage(adminId: string, clientId: string, input: PackageInput) {
  return db.$transaction(async (tx) => {
    const client = await tx.client.findUnique({ where: { id: clientId }, select: { id: true } });
    if (!client) throw new ClientAdminError("NOT_FOUND");
    const existing = await tx.package.findFirst({ where: { clientId }, orderBy: { createdAt: "desc" } });

    if (!existing) {
      const pkg = await tx.package.create({ data: { clientId, ...input } });
      await audit(tx, { actorId: adminId, action: "package.created", entityType: "Package", entityId: pkg.id, data: { ...input } });
      return pkg;
    }

    if (existing.startMonth.getTime() !== input.startMonth.getTime()) {
      const items = await tx.contentItem.count({ where: { packageId: existing.id } });
      if (items > 0) throw new ClientAdminError("START_LOCKED");
    }
    const pkg = await tx.package.update({ where: { id: existing.id }, data: input });
    await audit(tx, {
      actorId: adminId,
      action: "package.updated",
      entityType: "Package",
      entityId: pkg.id,
      data: {
        before: { linkedinPosts: existing.linkedinPosts, blogArticles: existing.blogArticles, startMonth: existing.startMonth },
        after: { ...input },
      },
    });
    return pkg;
  });
}

/** FR-12: create a month's items now instead of waiting for the daily job. */
export async function generateMonthNow(adminId: string, clientId: string, month: Date): Promise<number> {
  const pkg = await db.package.findFirst({
    where: { clientId },
    orderBy: { createdAt: "desc" },
    include: { client: { select: { assignedEditorId: true } } },
  });
  if (!pkg) throw new ClientAdminError("NO_PACKAGE");
  return generateForPackage(pkg, monthStart(month), adminId);
}

/**
 * FR-12 / FR-14: the Administrator sets topic, planned date and editor of an item.
 * Locked once approved; every change is logged and a newly assigned editor is notified (UC-2 step 4).
 */
export async function updatePlanItem(adminId: string, itemId: string, input: PlanItemInput) {
  await assertEditor(input.editorId);
  return db.$transaction(async (tx) => {
    const item = await tx.contentItem.findUnique({ where: { id: itemId } });
    if (!item) throw new ClientAdminError("NOT_FOUND");
    if (!isPlanEditable(item.status)) throw new ClientAdminError("LOCKED");

    const changes = planChanges(item, input);
    if (Object.keys(changes).length === 0) return { changed: false };

    await tx.contentItem.update({ where: { id: itemId }, data: input });
    await audit(tx, { actorId: adminId, action: "content.plan_changed", entityType: "ContentItem", entityId: itemId, data: changes });

    if (changes.editorId && input.editorId) {
      const editor = await tx.user.findUnique({ where: { id: input.editorId }, select: { email: true } });
      if (editor) {
        await enqueueEmail(tx, editor.email, "item_assigned", {
          topic: input.topic ?? "Content item",
          link: `${appUrl()}/items/${itemId}`,
          date: input.plannedDate?.toISOString().slice(0, 10) ?? "not set",
        });
      }
    }
    return { changed: true };
  });
}
