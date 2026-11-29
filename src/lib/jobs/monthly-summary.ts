import "server-only";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { enqueueEmail } from "@/lib/email/outbox";
import { formatMonthParam } from "@/domain/ai-usage";
import { lastEndedMonth } from "@/domain/monthly-summary";
import { formatMonth } from "@/i18n/translate";

const SETTING_KEY = "monthly_summary.announced";

/**
 * FR-34 job: once a package month has ended, tell the Administrators that the summaries
 * of that month are ready. Runs with the daily `monthly` job; announces each month once.
 * The PDF itself is built on download, so late deliveries are always included (FR-31).
 */
export async function announceMonthlySummaries(now: Date = new Date()): Promise<{ announced: string | null }> {
  const month = lastEndedMonth(now);
  const key = formatMonthParam(month);

  return db.$transaction(async (tx) => {
    const done = await tx.setting.findUnique({ where: { key: SETTING_KEY } });
    if (done?.value === key) return { announced: null };

    const clients = await tx.contentItem.groupBy({ by: ["clientId"], where: { periodMonth: month } });
    if (clients.length > 0) {
      const appUrl = process.env.APP_URL ?? "http://localhost:3000";
      const admins = await tx.user.findMany({ where: { role: "ADMIN", isActive: true }, select: { email: true } });
      const payload = { month: formatMonth("EN", month), clients: String(clients.length), link: `${appUrl}/admin/summaries?month=${key}` };
      for (const a of admins) await enqueueEmail(tx, a.email, "monthly_summary_ready", payload);
      await audit(tx, { actorId: null, action: "summary.month_announced", entityType: "Setting", entityId: SETTING_KEY, data: { month: key } });
    }
    await tx.setting.upsert({ where: { key: SETTING_KEY }, create: { key: SETTING_KEY, value: key }, update: { value: key } });
    return { announced: clients.length > 0 ? key : null };
  });
}
