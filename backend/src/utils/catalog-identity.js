import path from "node:path";
import { PROFILE, BACKEND_ROOT } from "../config/storage.js";
import { INDEX_PATH } from "../config/visual-search.js";
import { MANUAL_DATABASE, MANUAL_PROFILE, isManualDatabaseUrl } from "../config/manual-testing.js";

export const SERVER_UUID = "8ba4b839-19b0-11ef-b036-005056c00001";
export function expectedCatalogIdentity() {
  const database = PROFILE === MANUAL_PROFILE ? MANUAL_DATABASE :
    PROFILE === "final-testing" ? "nexstyle_final_testing" : "ecommerce_recommendation";
  const url = new URL(process.env.DATABASE_URL || "mysql://invalid");
  if (url.protocol !== "mysql:" || !["localhost","127.0.0.1"].includes(url.hostname) ||
      (url.port || "3306") !== "3306" || url.pathname !== "/" + database || url.hash)
    throw new Error("UNVERIFIED_CATALOG_DATABASE");
  if ((PROFILE === "final-testing" && decodeURIComponent(url.username) !== "nxs_final_app") ||
      (PROFILE === MANUAL_PROFILE && !isManualDatabaseUrl(url)))
    throw new Error("UNVERIFIED_TEST_DATABASE_USER");
  return { database, serverUuid: SERVER_UUID };
}
export async function verifyCatalogDatabase(db) {
  const expected = expectedCatalogIdentity();
  const [actual] = await db.$queryRawUnsafe("SELECT DATABASE() db,@@server_uuid uuid,@@port port,@@version version");
  if (actual.db !== expected.database || actual.uuid !== expected.serverUuid ||
      Number(actual.port) !== 3306 || actual.version !== "8.0.44") throw new Error("CATALOG_DATABASE_IDENTITY_MISMATCH");
  return expected;
}
export function sameCatalog(a, b) {
  return Boolean(a && b && a.database === b.database && a.serverUuid === b.serverUuid);
}
export async function verifyIndexCatalog(index, db, identity, file = INDEX_PATH) {
  if (index.catalogIdentity) {
    if (!sameCatalog(index.catalogIdentity, identity)) throw new Error("INDEX_CATALOG_MISMATCH");
    return;
  }
  // Preserve the original pre-isolation index byte-for-byte. It is accepted only
  // at its original path against the verified original DB and exact current rows.
  if (PROFILE !== "original" || identity.database !== "ecommerce_recommendation" ||
      identity.serverUuid !== SERVER_UUID ||
      path.resolve(file) !== path.join(BACKEND_ROOT, ".visual-search/catalog-index.json"))
    throw new Error("INDEX_CATALOG_IDENTITY_REQUIRED");
  const rows = await db.productImage.findMany({ where: { id: { in: index.images.map(i => i.imageId) } },
    select: { id: true, productId: true, imageUrl: true } });
  if (index.images.some(i => !rows.some(r => r.id === i.imageId && r.productId === i.productId && r.imageUrl === i.imageUrl)))
    throw new Error("LEGACY_INDEX_CATALOG_MISMATCH");
}
