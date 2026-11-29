import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/lib/db";

/** Append-only audit entry. Call inside the same transaction as the change it records. */
export async function audit(
  tx: Tx,
  entry: { actorId: string | null; action: string; entityType: string; entityId: string; data?: Prisma.InputJsonValue },
) {
  await tx.auditLog.create({ data: entry });
}
