import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { isPackageActiveIn, monthStart, planMonthlyItems } from "@/domain/package-plan";

type PackageWithClient = {
  id: string;
  clientId: string;
  linkedinPosts: number;
  blogArticles: number;
  startMonth: Date;
  endMonth: Date | null;
  client: { assignedEditorId: string | null };
};

/**
 * Creates the PLANNED items of one package for one month (FR-12). Does nothing if the
 * package is not active that month or already has items for it, so it is safe to repeat.
 */
export async function generateForPackage(pkg: PackageWithClient, month: Date, actorId: string | null = null): Promise<number> {
  const period = monthStart(month);
  if (!isPackageActiveIn(pkg, period)) return 0;

  return db.$transaction(async (tx) => {
    const existing = await tx.contentItem.count({ where: { clientId: pkg.clientId, periodMonth: period } });
    if (existing > 0) return 0;

    const items = planMonthlyItems(pkg, period).map((i) => ({
      ...i,
      clientId: pkg.clientId,
      packageId: pkg.id,
      // Default to the client's editor; the Administrator can reassign per item (FR-14).
      editorId: pkg.client.assignedEditorId,
    }));
    await tx.contentItem.createMany({ data: items });
    await audit(tx, {
      actorId,
      action: "package.month_generated",
      entityType: "Package",
      entityId: pkg.id,
      data: { month: period.toISOString().slice(0, 10), count: items.length },
    });
    return items.length;
  });
}

/** FR-12 job: run daily; on the first day of a package month it creates that month's items. */
export async function generateMonthlyItems(today: Date = new Date()): Promise<{ created: number }> {
  const packages = await db.package.findMany({ include: { client: { select: { assignedEditorId: true } } } });
  let created = 0;
  for (const pkg of packages) created += await generateForPackage(pkg, today);
  return { created };
}
