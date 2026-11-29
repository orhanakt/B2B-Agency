/**
 * Month grid for the content calendar (FR-13). Weeks start on Monday, as in Türkiye.
 * All dates are UTC days, matching the DATE columns in the database.
 */

export type CalendarDay = { date: Date; key: string; inMonth: boolean };

export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function calendarWeeks(month: Date): CalendarDay[][] {
  const first = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1));
  const offset = (first.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(first.getTime() - offset * 86_400_000);
  const nextMonth = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1));

  const weeks: CalendarDay[][] = [];
  for (let cursor = start; cursor < nextMonth || weeks.length === 0; ) {
    const week: CalendarDay[] = [];
    for (let d = 0; d < 7; d++) {
      week.push({ date: cursor, key: dayKey(cursor), inMonth: cursor.getUTCMonth() === first.getUTCMonth() });
      cursor = new Date(cursor.getTime() + 86_400_000);
    }
    weeks.push(week);
  }
  return weeks;
}

/** Groups items by their planned day. */
export function groupByDay<T extends { plannedDate: Date | null }>(items: T[]): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    if (!item.plannedDate) continue;
    const key = dayKey(item.plannedDate);
    map.set(key, [...(map.get(key) ?? []), item]);
  }
  return map;
}
