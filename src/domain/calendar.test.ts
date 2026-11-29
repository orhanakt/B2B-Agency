import { describe, expect, it } from "vitest";
import { calendarWeeks, groupByDay } from "./calendar";

describe("FR-13 calendar grid", () => {
  it("starts weeks on Monday and covers the whole month", () => {
    // December 2026 starts on a Tuesday and ends on a Thursday.
    const weeks = calendarWeeks(new Date(Date.UTC(2026, 11, 1)));
    expect(weeks).toHaveLength(5);
    expect(weeks[0][0].key).toBe("2026-11-30");
    expect(weeks[0][0].inMonth).toBe(false);
    expect(weeks[0][1].key).toBe("2026-12-01");
    expect(weeks.at(-1)!.at(-1)!.key).toBe("2027-01-03");
    expect(weeks.flat().filter((d) => d.inMonth)).toHaveLength(31);
  });

  it("handles a month that starts on Monday", () => {
    const weeks = calendarWeeks(new Date(Date.UTC(2027, 1, 1))); // February 2027
    expect(weeks[0][0].key).toBe("2027-02-01");
    expect(weeks).toHaveLength(4);
  });

  it("groups items by planned day and skips unscheduled ones", () => {
    const groups = groupByDay([
      { id: 1, plannedDate: new Date("2026-12-05") },
      { id: 2, plannedDate: new Date("2026-12-05") },
      { id: 3, plannedDate: null },
    ]);
    expect(groups.get("2026-12-05")?.map((i) => i.id)).toEqual([1, 2]);
    expect(groups.size).toBe(1);
  });
});
