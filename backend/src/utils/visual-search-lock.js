import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { INDEX_PATH, RUNTIME_DIR } from "../config/visual-search.js";

export const BUILD_LOCK = INDEX_PATH + ".lock";
export const INFERENCE_LOCK = path.join(RUNTIME_DIR, "inference.lock");

// Atomic exclusive creation coordinates the CLI and every local backend process.
// A stale lock fails closed; only an operator may remove it after verifying its owner.
export function acquireVisualLock(file, kind) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let handle;
  try { handle = fs.openSync(file, "wx"); }
  catch (error) { if (error.code === "EEXIST") throw new Error("VISUAL_SEARCH_BUSY"); throw error; }
  const token = randomUUID();
  try { fs.writeFileSync(handle, JSON.stringify({ token, pid: process.pid, kind, startedAt: new Date().toISOString() })); }
  catch (error) { fs.closeSync(handle); fs.unlinkSync(file); throw error; }
  fs.closeSync(handle);
  return () => {
    // Never remove a replacement lock owned by another operation.
    try { if (JSON.parse(fs.readFileSync(file, "utf8")).token === token) fs.unlinkSync(file); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  };
}
export function assertSearchAvailable(file = BUILD_LOCK) {
  if (fs.existsSync(file)) throw new Error("VISUAL_SEARCH_BUSY");
}
export function readVisualLock(file = BUILD_LOCK) {
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    return { pid: data.pid, kind: data.kind, startedAt: data.startedAt };
  } catch (error) { return error.code === "ENOENT" ? null : { kind: "unreadable" }; }
}
