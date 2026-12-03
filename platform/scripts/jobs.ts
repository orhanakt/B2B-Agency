/**
 * Scheduled jobs. Run from cron (or a scheduler such as n8n's Cron node) on the server:
 *
 *   npm run jobs -- monthly     # daily at 00:05 — creates the month's items on day 1 (FR-12),
 *                               #   announces the summaries of the month that ended (FR-34)
 *                               #   and removes error logs older than 90 days (NFR-19)
 *   npm run jobs -- reminders   # hourly on working days (FR-36)
 *   npm run jobs -- emails      # every minute — sends queued emails (FR-35)
 */
import "dotenv/config";
import { generateMonthlyItems } from "@/lib/jobs/monthly-plan";
import { announceMonthlySummaries } from "@/lib/jobs/monthly-summary";
import { sendReviewReminders } from "@/lib/jobs/review-reminders";
import { sendPendingEmails } from "@/lib/email/outbox";
import { db } from "@/lib/db";
import { logError, pruneErrorLogs } from "@/lib/error-log";

const jobs: Record<string, () => Promise<unknown>> = {
  monthly: async () => ({
    ...(await generateMonthlyItems()),
    ...(await announceMonthlySummaries()),
    ...(await pruneErrorLogs()),
  }),
  reminders: () => sendReviewReminders(),
  emails: () => sendPendingEmails(),
};

async function main() {
  const name = process.argv[2];
  const job = name ? jobs[name] : undefined;
  if (!job) {
    console.error(`Usage: npm run jobs -- <${Object.keys(jobs).join("|")}>`);
    process.exit(1);
  }
  console.log(`[jobs] ${name}`, await job());
}

main()
  .catch(async (e) => {
    await logError(`jobs:${process.argv[2] ?? "unknown"}`, e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
