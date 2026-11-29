import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

/**
 * Server file storage for brief reference files (SRS 6.3). Files are stored under random
 * names outside `public/`, so they are only reachable through the access-checked download route.
 */
// turbopackIgnore: the folder is chosen at runtime, so the build must not trace it.
const root = () => path.resolve(/*turbopackIgnore: true*/ process.env.STORAGE_DIR ?? "storage");

export async function saveFile(folder: string, extension: string, data: Uint8Array): Promise<string> {
  const relative = path.posix.join(folder, `${randomUUID()}.${extension}`);
  const full = resolveSafe(relative);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data, { flag: "wx" });
  return relative;
}

export async function readStoredFile(relative: string): Promise<Buffer> {
  return readFile(/*turbopackIgnore: true*/ resolveSafe(relative));
}

export async function deleteStoredFile(relative: string): Promise<void> {
  await rm(resolveSafe(relative), { force: true });
}

/** Rejects paths that would escape the storage folder. */
function resolveSafe(relative: string): string {
  const base = root();
  const full = path.resolve(base, relative);
  if (!full.startsWith(base + path.sep)) throw new Error("Invalid storage path");
  return full;
}
