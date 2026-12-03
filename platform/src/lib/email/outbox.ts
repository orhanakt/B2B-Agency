import "server-only";
import nodemailer from "nodemailer";
import type { Prisma } from "@/generated/prisma/client";
import { db, type Tx } from "@/lib/db";
import { renderEmail, type EmailTemplate } from "./templates";
import { logError } from "@/lib/error-log";

/**
 * Queue an email inside the caller's transaction (FR-35). If the transaction rolls back,
 * no email goes out; if SMTP is down, the worker retries later (UC-4 4a).
 */
export async function enqueueEmail(
  tx: Tx,
  to: string,
  template: EmailTemplate,
  payload: Prisma.InputJsonObject,
) {
  await tx.emailOutbox.create({ data: { to, template, payload } });
}

const MAX_ATTEMPTS = 8;

/** Sends due emails. Run it from a cron job or `npm run jobs:emails`. */
export async function sendPendingEmails(limit = 50): Promise<{ sent: number; failed: number }> {
  const transport = nodemailer.createTransport(process.env.SMTP_URL ?? "smtp://localhost:1025");
  const due = await db.emailOutbox.findMany({
    where: { status: "PENDING", nextAttemptAt: { lte: new Date() } },
    orderBy: { createdAt: "asc" },
    take: limit,
  });

  let sent = 0;
  let failed = 0;
  for (const email of due) {
    try {
      // NFR-13: the email is written in the recipient's interface language (Turkish if unknown).
      const recipient = await db.user.findUnique({ where: { email: email.to }, select: { locale: true } });
      const { subject, text } = renderEmail(
        email.template as EmailTemplate,
        email.payload as Record<string, string>,
        recipient?.locale ?? "TR",
      );
      await transport.sendMail({ from: process.env.EMAIL_FROM ?? "no-reply@agency.test", to: email.to, subject, text });
      await db.emailOutbox.update({ where: { id: email.id }, data: { status: "SENT", sentAt: new Date() } });
      sent++;
    } catch (error) {
      const attempts = email.attempts + 1;
      // Exponential backoff: 1, 2, 4 ... minutes. Eight attempts cover a bit over an hour (UC-4 4a).
      await db.emailOutbox.update({
        where: { id: email.id },
        data: {
          attempts,
          lastError: String(error).slice(0, 500),
          status: attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING",
          nextAttemptAt: new Date(Date.now() + 2 ** (attempts - 1) * 60_000),
        },
      });
      if (attempts >= MAX_ATTEMPTS) {
        await logError("email:outbox", error, { data: { emailId: email.id, template: email.template, attempts } });
      }
      failed++;
    }
  }
  return { sent, failed };
}
