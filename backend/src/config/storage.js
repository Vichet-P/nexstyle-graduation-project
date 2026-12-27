import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MANUAL_PROFILE, MANUAL_STORAGE, isManualDatabaseUrl } from "./manual-testing.js";
import { assertStoragePath } from "./storage-path.js";
export { assertStoragePath } from "./storage-path.js";

export const BACKEND_ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const PROFILE = process.env.NEXSTYLE_ENV || "original";
if (!["original", "final-testing", MANUAL_PROFILE].includes(PROFILE)) throw new Error("UNKNOWN_NEXSTYLE_ENVIRONMENT");
export const TEST_RESOURCE_ROOT = path.join(BACKEND_ROOT, "commerce-baseline/.runtime/final-testing-step8a-20261202/resources");
const selected = PROFILE === MANUAL_PROFILE ? path.join(BACKEND_ROOT, MANUAL_STORAGE) :
  PROFILE === "final-testing" ? TEST_RESOURCE_ROOT : BACKEND_ROOT;
if (PROFILE === MANUAL_PROFILE && !isManualDatabaseUrl(new URL(process.env.DATABASE_URL || "mysql://invalid")))
  throw new Error("MANUAL_STORAGE_DATABASE_MISMATCH");
export const STORAGE_ROOT = path.resolve(process.env.NEXSTYLE_STORAGE_ROOT || selected);
if (STORAGE_ROOT !== path.resolve(selected)) throw new Error("UNVERIFIED_STORAGE_ROOT");
export const UPLOAD_ROOT = path.join(STORAGE_ROOT, "uploads");
export const VISUAL_RUNTIME = path.join(STORAGE_ROOT, ".visual-search");
export const TEMP_ROOT = path.join(STORAGE_ROOT, PROFILE === "original" ? ".visual-search/tmp" : "tmp");

export function uploadDirectory(folder) {
  if (!["products", "profiles", "categories", "homepage"].includes(folder)) throw new Error("INVALID_UPLOAD_FOLDER");
  return assertStoragePath(path.join(UPLOAD_ROOT, folder));
}
export function verifyStorage({ create = false } = {}) {
  const directories = [UPLOAD_ROOT, VISUAL_RUNTIME, TEMP_ROOT, ...["products","profiles","categories","homepage"].map(uploadDirectory)];
  for (const directory of directories) {
    assertStoragePath(directory);
    if (create) fs.mkdirSync(directory, { recursive: true });
  }
  if (PROFILE === "final-testing") {
    const expected = new URL(process.env.DATABASE_URL || "mysql://invalid");
    if (expected.hostname !== "127.0.0.1" || expected.port !== "3306" || expected.pathname !== "/nexstyle_final_testing")
      throw new Error("TEST_STORAGE_DATABASE_MISMATCH");
  }
  const index = path.join(VISUAL_RUNTIME, "catalog-index.json");
  if (PROFILE === MANUAL_PROFILE) assertStoragePath(index);
  return { profile: PROFILE, uploads: UPLOAD_ROOT, index, temporary: TEMP_ROOT };
}
