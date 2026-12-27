import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import bcrypt from "bcrypt";
import mysql from "mysql2/promise";
import { Prisma, PrismaClient } from "@prisma/client";
import { BACKEND, UUID, loadProfile, activateProfile, verifyProfile, quoteIdentifier,
  requireNoBackend, requireNoTunnel } from "./environment-profile.mjs";
import { MANUAL_DATABASE, MANUAL_DB_USER, MANUAL_DIRECTORY, MANUAL_ENV_FILE,
  MANUAL_PROFILE, MANUAL_STORAGE } from "../src/config/manual-testing.js";
import { isValidPassword } from "../src/utils/validation.js";
import { assertStoragePath } from "../src/config/storage-path.js";

const adminEmail = "admin@nexstyle-manual.test";
const rewardDefaults = ["FREESHIP", "SAVE100K", "SAVE200K", "SAVE50K"];
const permissions = [
  ["MANAGE_ORDERS", "Manage customer orders"],
  ["MANAGE_PRODUCTS", "Manage products"],
  ["MANAGE_SUPPORT", "View and reply to customer support conversations"],
  ["VIEW_INVENTORY", "View stock levels and inventory health"],
  ["MANAGE_INVENTORY", "Update product stock counts"],
  ["VIEW_REPORTS", "View reports"],
  ["MANAGE_PROMOTIONS", "Manage promotions"],
];
const privilege = "SELECT, INSERT, UPDATE, DELETE";
const grantee = "'" + MANUAL_DB_USER + "'@'127.0.0.1'";
const runtime = path.join(BACKEND, MANUAL_DIRECTORY);
const envFile = path.join(BACKEND, MANUAL_ENV_FILE);
let stage = "preflight";

class SetupStop extends Error {}

function run(file, args, options = {}) {
  return execFileSync(file, args, { cwd: BACKEND, windowsHide: true, stdio: "ignore", ...options });
}

async function createSchema() {
  const { database: excluded, ...connection } = loadProfile("original").connection;
  const server = await mysql.createConnection(connection);
  try {
    const [[identity]] = await server.query("SELECT DATABASE() db,@@server_uuid uuid,@@port port,@@version version,@@GLOBAL.partial_revokes partialRevokes");
    if (identity.db !== null || identity.uuid !== UUID || Number(identity.port) !== 3306 || identity.version !== "8.0.44")
      throw new SetupStop("Unexpected MySQL server. No database was selected or changed.");
    const [schemas] = await server.query("SELECT SCHEMA_NAME name FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME IN (?)",
      [["ecommerce_recommendation", "nexstyle_final_testing", MANUAL_DATABASE]]);
    const known = new Set(schemas.map(row => row.name));
    if (known.has(MANUAL_DATABASE)) throw new SetupStop(MANUAL_DATABASE + " already exists on the verified server. No changes made.");
    if (!known.has("ecommerce_recommendation") || !known.has("nexstyle_final_testing"))
      throw new SetupStop("Both existing database names must be visible to the provisioning account.");
    const [[account]] = await server.query("SELECT COUNT(*) count FROM mysql.user WHERE User = ?", [MANUAL_DB_USER]);
    const storage = path.join(BACKEND, MANUAL_STORAGE);
    if (Number(account.count) || fs.existsSync(envFile) || fs.existsSync(storage))
      throw new SetupStop("A manual-testing account, configuration or storage directory already exists. Review it before provisioning.");

    stage = "private configuration";
    // Reject reparse points before writing the profile or creating resources.
    assertStoragePath(envFile);
    const privateDir = path.dirname(envFile);
    fs.mkdirSync(privateDir, { recursive: true });
    const owner = run("whoami.exe", [], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    run("icacls.exe", [privateDir, "/inheritance:r", "/grant:r", owner + ":(OI)(CI)F"]);
    const dbPassword = randomBytes(33).toString("base64url") + "Aa1!";
    const databaseUrl = "mysql://" + MANUAL_DB_USER + ":" + encodeURIComponent(dbPassword) + "@127.0.0.1:3306/" + MANUAL_DATABASE;
    fs.writeFileSync(envFile, [
      "DATABASE_URL=" + databaseUrl,
      "JWT_SECRET=" + randomBytes(48).toString("hex"),
      "JWT_REFRESH_SECRET=" + randomBytes(48).toString("hex"),
      "",
    ].join("\n"), { flag: "wx", mode: 0o600 });

    stage = "isolated database and MySQL account creation";
    await server.query("CREATE DATABASE " + quoteIdentifier(MANUAL_DATABASE) + " CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    await server.query("CREATE USER " + grantee + " IDENTIFIED BY ?", [dbPassword]);
    const scope = quoteIdentifier(identity.partialRevokes ? MANUAL_DATABASE : MANUAL_DATABASE.replaceAll("_", "\\_")) + ".*";
    try {
      await server.query("GRANT ALL PRIVILEGES ON " + scope + " TO " + grantee);
      stage = "migration deployment";
      const { env } = loadProfile(MANUAL_PROFILE);
      fs.mkdirSync(env.TEMP, { recursive: true });
      run(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy", "--schema", "prisma/schema.prisma"],
        { env, timeout: 180000 });
    } finally {
      await server.query("REVOKE ALL PRIVILEGES, GRANT OPTION FROM " + grantee);
      await server.query("GRANT " + privilege + " ON " + scope + " TO " + grantee);
    }
  } finally {
    await server.end();
  }
}

async function counts(prisma) {
  return Object.fromEntries(await Promise.all(Prisma.dmmf.datamodel.models.map(async ({ name }) => [
    name, await prisma[name[0].toLowerCase() + name.slice(1)].count(),
  ])));
}

async function clearDefaults(prisma) {
  await prisma.$transaction(async tx => {
    const rows = await tx.rewardOption.findMany({ orderBy: { code: "asc" }, select: { code: true } });
    if (JSON.stringify(rows.map(row => row.code)) !== JSON.stringify(rewardDefaults) ||
        await tx.rewardRedemption.count() || await tx.promoCode.count() || await tx.order.count())
      throw new SetupStop("The reward catalog differs from the four migration defaults, or linked business records exist. No reward rows were removed.");
    const deleted = await tx.rewardOption.deleteMany({ where: { code: { in: rewardDefaults } } });
    if (deleted.count !== rewardDefaults.length) throw new SetupStop("Migration reward defaults could not be removed exactly.");
  });
}

async function initialize(prisma, password, identity) {
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.$transaction(async tx => {
    if (await tx.user.count()) throw new SetupStop("The new database already contains a user. No administrator was overwritten.");
    for (const [name, description] of permissions)
      await tx.permission.upsert({ where: { name }, update: {}, create: { name, description } });
    const account = await tx.user.create({
      data: { name: "Manual Testing Administrator", email: adminEmail, password: passwordHash, role: "ADMIN" },
      select: { password: true },
    });
    if (!await bcrypt.compare(password, account.password)) throw new SetupStop("Local password verification failed.");
  });

  const { verifyStorage } = await import("../src/config/storage.js");
  const storage = verifyStorage({ create: true });
  const { INDEX_PATH, MODEL, MODEL_KEY } = await import("../src/config/visual-search.js");
  const { writeIndex } = await import("../src/services/catalog-index.service.js");
  if (fs.existsSync(INDEX_PATH)) throw new SetupStop("The manual-testing visual index already exists. No index overwritten.");
  await writeIndex({
    format: 1, model: MODEL, modelKey: MODEL_KEY,
    catalogIdentity: { database: identity.database, serverUuid: identity.serverUuid },
    builtAt: new Date().toISOString(), images: [],
    summary: { generated: 0, reused: 0, indexed: 0, skipped: [] },
  });
  if (storage.profile !== MANUAL_PROFILE) throw new SetupStop("The selected storage does not belong to manual testing.");
}

async function main() {
  const [action, approval] = process.argv.slice(2);
  const provision = action === "provision" && approval === undefined;
  const clear = action === "clear-migration-rewards" && approval === "--approved-manual-only";
  if (!provision && !clear && !(action === "inspect" && approval === undefined))
    throw new SetupStop("Use initialize-manual-testing.ps1 for provisioning, or run this script with inspect.");
  let password;
  if (provision) {
    password = JSON.parse(fs.readFileSync(0, "utf8")).administratorPassword;
    if (!isValidPassword(password) || Buffer.byteLength(password) < 12 || Buffer.byteLength(password) > 72)
      throw new SetupStop("Choose a password with the existing complexity rules and 12-72 UTF-8 bytes.");
  }
  if (provision || clear) {
    requireNoTunnel();
    requireNoBackend();
  }
  if (provision) await createSchema();

  stage = "manual database identity, grants and migration verification";
  const config = loadProfile(MANUAL_PROFILE);
  const identity = await verifyProfile(config);
  activateProfile(config);
  const prisma = new PrismaClient();
  try {
    if (provision) {
      stage = "administrator, permissions and empty index initialization";
      await initialize(prisma, password, identity);
      password = undefined;
    }
    if (clear) {
      stage = "approved removal of four migration-inserted reward defaults";
      await clearDefaults(prisma);
    }
    stage = "initial state verification";
    const tables = await counts(prisma);
    const administrator = await prisma.user.findUnique({
      where: { email: adminEmail }, select: { email: true, role: true, isActive: true },
    });
    const permissionNames = (await prisma.permission.findMany({ select: { name: true } })).map(row => row.name).sort();
    const { verifyStorage } = await import("../src/config/storage.js");
    const storage = verifyStorage();
    const { loadIndex } = await import("../src/services/catalog-index.service.js");
    const { verifyIndexCatalog } = await import("../src/utils/catalog-identity.js");
    const index = await loadIndex();
    await verifyIndexCatalog(index, prisma, identity);
    const rewards = (await prisma.rewardOption.findMany({ select: { code: true }, orderBy: { code: "asc" } })).map(row => row.code);
    const report = { identity, administrator, permissionNames, tables, rewards, storage, indexedImages: index.images.length };
    const filename = provision ? "provisioned-state.json" : clear ? "verified-empty-state.json" : null;
    if (filename) {
      if (!administrator?.isActive || administrator.role !== "ADMIN" ||
          JSON.stringify(permissionNames) !== JSON.stringify(permissions.map(([name]) => name).sort()) ||
          Object.entries(tables).some(([name, count]) => count !== (
            name === "User" ? 1 : name === "Permission" ? permissions.length : name === "RewardOption" && provision ? rewardDefaults.length : 0
          )) || index.images.length ||
          JSON.stringify(rewards) !== JSON.stringify(provision ? rewardDefaults : []))
        throw new SetupStop("The manual-testing initial state is unexpected. Inspect it before starting the workspace.");
      fs.writeFileSync(path.join(runtime, filename), JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
    }
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(error => {
  console.error(error instanceof SetupStop ? error.message :
    "Manual-testing setup stopped during " + stage + ". Review the verified target before retrying. No credential details are logged.");
  process.exitCode = 1;
});
