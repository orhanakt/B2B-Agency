import "server-only";
import { db } from "@/lib/db";
import { enqueueEmail } from "@/lib/email/outbox";
import { remindersDue } from "@/domain/working-days";

/**
 * FR-36: remind the client after 3 working days in Client Review and tell the
 * Administrator after 5. Each reminder is sent once per review round. Never approves anything.
 */
export async function sendReviewReminders(now: Date = new Date()): Promise<{ reminded: number; escalated: number }> {
  const appUrl = process.env.APP_URL ?? "http://localhost:3000";
  const items = await db.contentItem.findMany({
    where: { status: "CLIENT_REVIEW", submittedForReviewAt: { not: null } },
    select: { id: true, clientId: true, topic: true, submittedForReviewAt: true, reviewReminderSentAt: true, reviewEscalatedAt: true },
  });

  let reminded = 0;
  let escalated = 0;
  for (const item of items) {
    const due = remindersDue(item.submittedForReviewAt!, now);
    const payload = { topic: item.topic ?? "Content item", link: `${appUrl}/items/${item.id}` };

    if (due.remindClient && !item.reviewReminderSentAt) {
      await db.$transaction(async (tx) => {
        const users = await tx.user.findMany({ where: { clientId: item.clientId, role: "CLIENT", isActive: true } });
        for (const u of users) await enqueueEmail(tx, u.email, "review_reminder", payload);
        await tx.contentItem.update({ where: { id: item.id }, data: { reviewReminderSentAt: now } });
      });
      reminded++;
    }
    if (due.escalateToAdmin && !item.reviewEscalatedAt) {
      await db.$transaction(async (tx) => {
        const admins = await tx.user.findMany({ where: { role: "ADMIN", isActive: true } });
        for (const a of admins) await enqueueEmail(tx, a.email, "review_escalation", payload);
        await tx.contentItem.update({ where: { id: item.id }, data: { reviewEscalatedAt: now } });
      });
      escalated++;
    }
  }
  return { reminded, escalated };
}
