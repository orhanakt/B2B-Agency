import { describe, expect, it } from "vitest";
import { diffStats, diffWords } from "./diff";

const render = (parts: ReturnType<typeof diffWords>) =>
  parts.map((p) => (p.type === "same" ? p.text : p.type === "added" ? `[+${p.text}]` : `[-${p.text}]`)).join("");

describe("FR-22 word diff", () => {
  it("marks added and removed words", () => {
    expect(render(diffWords("Stok sayımı kolaydır", "Stok sayımı çok kolaydır"))).toBe("Stok sayımı [+çok ]kolaydır");
    expect(render(diffWords("Bir iki üç", "Bir üç"))).toBe("Bir [-iki ]üç");
  });

  it("shows a replacement as removed then added", () => {
    expect(render(diffWords("kısa metin", "uzun metin"))).toBe("[-kısa][+uzun] metin");
  });

  it("returns a single same part for identical texts", () => {
    expect(diffWords("aynı metin", "aynı metin")).toEqual([{ type: "same", text: "aynı metin" }]);
  });

  it("handles empty sides", () => {
    expect(diffWords("", "yeni")).toEqual([{ type: "added", text: "yeni" }]);
    expect(diffWords("eski", "")).toEqual([{ type: "removed", text: "eski" }]);
  });

  it("counts changed words", () => {
    expect(diffStats(diffWords("a b c", "a x y c"))).toEqual({ added: 2, removed: 1 });
  });

  it("falls back to lines for very long texts and stays correct", () => {
    const long = Array.from({ length: 2500 }, (_, i) => `w${i}`).join(" ");
    const before = `${long}\nson satır`;
    const after = `${long}\nyeni son satır`;
    const parts = diffWords(before, after);
    expect(parts.filter((p) => p.type !== "same").map((p) => p.text)).toEqual(["son satır", "yeni son satır"]);
  });
});
