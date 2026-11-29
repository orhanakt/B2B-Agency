import path from "node:path";
import { describe, expect, it } from "vitest";
import { collectKeys } from "./keys";
import { tr } from "./tr";
import { formatMonth, makeT, translate } from "./translate";

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("NFR-13 Turkish dictionary", () => {
  const keys = collectKeys(path.resolve(__dirname, ".."));

  it("finds the keys used in the source", () => {
    expect(keys.size).toBeGreaterThan(300);
  });

  it("has a Turkish text for every key used in the source", () => {
    const missing = [...keys].filter(([key]) => !(key in tr)).map(([key, file]) => `${file}: ${key}`);
    expect(missing).toEqual([]);
  });

  it("keeps every {placeholder} of the English key", () => {
    const broken = Object.entries(tr)
      .filter(([key, value]) => placeholders(key).join() !== placeholders(value).join())
      .map(([key]) => key);
    expect(broken).toEqual([]);
  });
});

describe("translate", () => {
  it("translates into Turkish and fills placeholders", () => {
    expect(translate("TR", "{delivered} of {total} delivered", { delivered: 9, total: 14 })).toBe(
      "14 içerikten 9 tanesi teslim edildi",
    );
  });

  it("returns English unchanged and falls back to English for unknown keys", () => {
    expect(makeT("EN")("Sign in")).toBe("Sign in");
    expect(makeT("TR")("Some new text")).toBe("Some new text");
  });

  it("formats months in the user's language", () => {
    const december = new Date(Date.UTC(2026, 11, 1));
    expect(formatMonth("TR", december)).toBe("Aralık 2026");
    expect(formatMonth("EN", december)).toBe("December 2026");
  });
});
