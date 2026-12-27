import fs from "node:fs";
import path from "node:path";

// Reject junctions and symlinks in every existing ancestor.
export function assertStoragePath(target) {
  const absolute = path.resolve(target);
  let cursor = absolute;
  while (true) {
    try { if (fs.lstatSync(cursor).isSymbolicLink()) throw new Error("UNSAFE_STORAGE_LINK"); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  return absolute;
}
