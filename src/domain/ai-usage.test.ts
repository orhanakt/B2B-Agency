import { describe, expect, it } from "vitest";
import { addMonths, formatMonthParam, parseMonthParam, summariseUsage, type UsageRequest } from "./ai-usage";

const req = (over: Partial<UsageRequest>): UsageRequest => ({
  clientId: "a",
  clientName: "Acme",
  status: "SUCCEEDED",
  promptTokens: 100,
  completionTokens: 300,
  costUsd: 0.01,
  ...over,
});

describe("FR-20 AI usage summary", () => {
  it("totals requests, outcomes, tokens and cost per client", () => {
    const { rows, total } = summariseUsage([
      req({}),
      req({ status: "FAILED", promptTokens: null, completionTokens: null, costUsd: null }),
      req({ status: "TIMED_OUT", promptTokens: null, completionTokens: null, costUsd: null }),
      req({ clientId: "b", clientName: "Beta", costUsd: { toString: () => "0.0500" } }),
    ]);
    expect(rows.map((r) => r.clientId)).toEqual(["b", "a"]); // most expensive first
    expect(rows[1]).toMatchObject({ requests: 3, succeeded: 1, failed: 2, tokens: 400 });
    expect(total.requests).toBe(4);
    expect(total.costUsd).toBeCloseTo(0.06);
  });

  it("returns empty totals when there were no requests", () => {
    expect(summariseUsage([]).total).toEqual({ requests: 0, succeeded: 0, failed: 0, pending: 0, tokens: 0, costUsd: 0 });
  });
});

describe("month parameter", () => {
  const fallback = new Date(Date.UTC(2026, 10, 1));
  it("parses YYYY-MM and rejects anything else", () => {
    expect(parseMonthParam("2026-02", fallback).toISOString()).toBe("2026-02-01T00:00:00.000Z");
    expect(parseMonthParam("2026-13", fallback)).toBe(fallback);
    expect(parseMonthParam(undefined, fallback)).toBe(fallback);
  });
  it("moves across year boundaries", () => {
    expect(formatMonthParam(addMonths(new Date(Date.UTC(2026, 11, 1)), 1))).toBe("2027-01");
  });
});
