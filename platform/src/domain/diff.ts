/**
 * Word-level difference between two texts (FR-22), using a longest-common-subsequence table.
 * Whitespace is kept as its own token so the result can be rendered exactly.
 */

export type DiffPart = { type: "same" | "added" | "removed"; text: string };

/** Above this table size (≈ two 2000-word texts) compare line by line instead, to stay fast. */
const MAX_CELLS = 4_000_000;

function tokenize(text: string, byLine: boolean): string[] {
  return byLine ? text.split(/(\n)/).filter(Boolean) : text.match(/\s+|[^\s]+/g) ?? [];
}

export function diffWords(before: string, after: string): DiffPart[] {
  let a = tokenize(before, false);
  let b = tokenize(after, false);
  if ((a.length + 1) * (b.length + 1) > MAX_CELLS) {
    a = tokenize(before, true);
    b = tokenize(after, true);
  }

  // lcs[i][j] = LCS length of a[i..] and b[j..], stored in one flat array.
  const w = b.length + 1;
  const lcs = new Uint32Array((a.length + 1) * w);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i * w + j] = a[i] === b[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
    }
  }

  const parts: DiffPart[] = [];
  const push = (type: DiffPart["type"], text: string) => {
    const last = parts.at(-1);
    if (last && last.type === type) last.text += text;
    else parts.push({ type, text });
  };

  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      push("same", a[i]);
      i++;
      j++;
    } else if (lcs[(i + 1) * w + j] >= lcs[i * w + j + 1]) {
      push("removed", a[i++]);
    } else {
      push("added", b[j++]);
    }
  }
  while (i < a.length) push("removed", a[i++]);
  while (j < b.length) push("added", b[j++]);
  return parts;
}

export function diffStats(parts: DiffPart[]): { added: number; removed: number } {
  const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
  return parts.reduce(
    (acc, p) => ({
      added: acc.added + (p.type === "added" ? words(p.text) : 0),
      removed: acc.removed + (p.type === "removed" ? words(p.text) : 0),
    }),
    { added: 0, removed: 0 },
  );
}
