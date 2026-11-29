import { describe, expect, it } from "vitest";
import { buildMonthlySummary, isMonthEnded, lastEndedMonth, summaryFileName, type SummaryInputItem } from "./monthly-summary";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const november = d("2026-11-01");

let n = 0;
function item(over: Partial<SummaryInputItem>): SummaryInputItem {
  return {
    id: `i${++n}`,
    type: "LINKEDIN_POST",
    topic: `Topic ${n}`,
    status: "PLANNED",
    plannedDate: d("2026-11-10"),
    deliveredAt: null,
    editorName: "Editor",
    ...over,
  };
}

describe("FR-34 monthly summary", () => {
  it("splits delivered, undelivered and cancelled items and counts them", () => {
    const items = [
      item({ status: "DELIVERED", plannedDate: d("2026-11-20"), deliveredAt: new Date("2026-11-19T15:00:00Z") }),
      item({ status: "DELIVERED", plannedDate: d("2026-11-05"), deliveredAt: new Date("2026-11-05T09:00:00Z") }),
      item({ type: "BLOG_ARTICLE", status: "CLIENT_REVIEW", plannedDate: d("2026-11-25") }),
      item({ status: "PLANNED", plannedDate: null }),
      item({ status: "CANCELLED" }),
    ];
    const s = buildMonthlySummary(items, november, new Date("2026-12-01T08:00:00Z"));

    expect(s.ended).toBe(true);
    expect(s.delivered.map((i) => i.plannedDate?.toISOString().slice(0, 10))).toEqual(["2026-11-05", "2026-11-20"]);
    expect(s.undelivered).toHaveLength(2);
    // Items without a planned date come last.
    expect(s.undelivered.at(-1)!.plannedDate).toBeNull();
    expect(s.cancelled).toHaveLength(1);
    expect(s.totals).toEqual({ total: 4, delivered: 2, undelivered: 2, overdue: 1, cancelled: 1 });
    expect(s.byType).toEqual({ LINKEDIN_POST: { delivered: 2, total: 3 }, BLOG_ARTICLE: { delivered: 0, total: 1 } });
  });

  it("flags overdue undelivered items and late deliveries", () => {
    const items = [
      item({ status: "APPROVED", plannedDate: d("2026-11-28") }),
      item({ status: "DELIVERED", plannedDate: d("2026-11-28"), deliveredAt: new Date("2026-12-02T10:00:00Z") }),
      item({ status: "DELIVERED", plannedDate: d("2026-11-28"), deliveredAt: new Date("2026-11-28T23:00:00Z") }),
    ];
    const s = buildMonthlySummary(items, november, new Date("2026-12-03T08:00:00Z"));
    expect(s.undelivered[0].overdue).toBe(true);
    expect(s.delivered.map((i) => i.late).sort()).toEqual([false, true]);
  });

  it("still counts an item delivered after the month for its own month (FR-31)", () => {
    const late = item({ status: "DELIVERED", plannedDate: d("2026-11-30"), deliveredAt: new Date("2026-12-04T10:00:00Z") });
    const s = buildMonthlySummary([late], november, new Date("2026-12-05T00:00:00Z"));
    expect(s.totals.delivered).toBe(1);
    expect(s.month.toISOString().slice(0, 10)).toBe("2026-11-01");
  });

  it("marks a running month as interim", () => {
    expect(isMonthEnded(november, new Date("2026-11-30T23:59:00Z"))).toBe(false);
    expect(isMonthEnded(november, new Date("2026-12-01T00:00:00Z"))).toBe(true);
    expect(buildMonthlySummary([], november, new Date("2026-11-15T00:00:00Z")).ended).toBe(false);
  });

  it("knows the month to summarise and names the file", () => {
    expect(lastEndedMonth(new Date("2027-01-01T00:05:00Z")).toISOString().slice(0, 10)).toBe("2026-12-01");
    expect(summaryFileName("Örnek Yazılım A.Ş.", november)).toBe("summary-Örnek-Yazılım-A-Ş-2026-11.pdf");
    expect(summaryFileName("***", november)).toBe("summary-client-2026-11.pdf");
  });
});
