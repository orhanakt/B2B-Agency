/**
 * Working-day arithmetic for review reminders (FR-36).
 * Weekends only; add Turkish public holidays to `holidays` when the team needs them.
 */

export function isWorkingDay(date: Date, holidays: ReadonlySet<string> = new Set()): boolean {
  const day = date.getUTCDay();
  return day !== 0 && day !== 6 && !holidays.has(date.toISOString().slice(0, 10));
}

/** Number of full working days between `from` and `to`. */
export function workingDaysBetween(from: Date, to: Date, holidays?: ReadonlySet<string>): number {
  let count = 0;
  const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + 1));
  const end = new Date(Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()));
  while (cursor.getTime() <= end.getTime()) {
    if (isWorkingDay(cursor, holidays)) count++;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return count;
}

export const CLIENT_REMINDER_AFTER_WORKING_DAYS = 3;
export const ADMIN_ESCALATION_AFTER_WORKING_DAYS = 5;

/** Which reminders are due for an item waiting in Client Review. Never approves anything. */
export function remindersDue(submittedAt: Date, now: Date = new Date(), holidays?: ReadonlySet<string>) {
  const days = workingDaysBetween(submittedAt, now, holidays);
  return {
    remindClient: days >= CLIENT_REMINDER_AFTER_WORKING_DAYS,
    escalateToAdmin: days >= ADMIN_ESCALATION_AFTER_WORKING_DAYS,
  };
}
