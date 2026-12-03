/**
 * Finds every translation key used in the source (NFR-13): t("…"), tk("…") and the
 * label="…" / hint="…" props of <Field>, which translates them itself.
 * Used by tr.test.ts; runs in Node only.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const PATTERNS = [
  /\bt\(\s*"((?:[^"\\]|\\.)*)"/g,
  /\btk\(\s*"((?:[^"\\]|\\.)*)"/g,
  /<Field[^>]*?\blabel="([^"]+)"/g,
  /\bhint="([^"]+)"/g,
];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name !== "generated") walk(full, out);
    } else if (/\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

export function collectKeys(srcDir: string): Map<string, string> {
  const keys = new Map<string, string>();
  for (const file of walk(srcDir)) {
    if (file.includes(`${path.sep}i18n${path.sep}`)) continue;
    const text = readFileSync(file, "utf8");
    for (const re of PATTERNS) {
      for (const m of text.matchAll(re)) {
        const key = JSON.parse(`"${m[1]}"`) as string;
        if (!keys.has(key)) keys.set(key, path.relative(srcDir, file));
      }
    }
  }
  return keys;
}
