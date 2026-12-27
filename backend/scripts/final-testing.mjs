// Final-testing maintenance only. No ambient DATABASE_URL or automatic seed execution.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import dotenv from "dotenv";
import mysql from "mysql2/promise";
import bcrypt from "bcrypt";
import { PrismaClient } from "@prisma/client";
import { loadProfile, activateProfile, verifyProfile, requireFreePort, requireNoTunnel, requireNoBackend } from "./environment-profile.mjs";

const backend = fileURLToPath(new URL("../", import.meta.url));
const database = "nexstyle_final_testing";
const serverUuid = "8ba4b839-19b0-11ef-b036-005056c00001";
const permissions = [
  ["MANAGE_ORDERS", "Manage customer orders"],
  ["MANAGE_PRODUCTS", "Manage products"],
  ["MANAGE_SUPPORT", "View and reply to customer support conversations"],
  ["VIEW_INVENTORY", "View stock levels and inventory health"],
  ["MANAGE_INVENTORY", "Update product stock counts"],
  ["VIEW_REPORTS", "View reports"],
  ["MANAGE_PROMOTIONS", "Manage promotions"],
];
const accounts = [
  { name: "Demo Administrator", email: "admin@nexstyle.test", role: "ADMIN", passwordKey: "ADMIN_SEED_PASSWORD", permissions: [] },
  { name: "Demo Order Staff", email: "orders@nexstyle.test", role: "STAFF", passwordKey: "STAFF_ORDERS_SEED_PASSWORD", permissions: ["MANAGE_ORDERS", "VIEW_INVENTORY", "MANAGE_INVENTORY"] },
  { name: "Demo Support Staff", email: "support@nexstyle.test", role: "STAFF", passwordKey: "STAFF_SUPPORT_SEED_PASSWORD", permissions: ["MANAGE_SUPPORT"] },
];
function failure(message) {
  const error = new Error(message);
  error.safeMessage = message;
  return error;
}
function password(key) {
  const value = process.env[key];
  if (typeof value !== "string" || !value.trim()) throw failure(key + " must be supplied explicitly.");
  const bytes = Buffer.byteLength(value, "utf8");
  if (bytes < 12 || bytes > 72) throw failure(key + " must contain 12 to 72 UTF-8 bytes.");
  return value;
}
function configuration() {
  const values = dotenv.parse(fs.readFileSync(path.join(backend, ".env.final-testing")));
  const url = new URL(values.DATABASE_URL);
  if (url.protocol !== "mysql:" || url.hostname !== "127.0.0.1" || url.port !== "3306" ||
      url.pathname !== "/" + database || url.search || url.hash || decodeURIComponent(url.username) !== "nxs_final_app") {
    throw failure("The private final-testing configuration has an unapproved database target.");
  }
  return { url: values.DATABASE_URL, connection: {
    host: "127.0.0.1", port: 3306, database,
    user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    multipleStatements: false, connectTimeout: 5000,
  } };
}
async function verifyDatabase(connection) {
  const [[identity]] = await connection.query("SELECT DATABASE() db,@@server_uuid uuid,@@port port,@@version version");
  if (identity.db !== database || identity.uuid !== serverUuid || Number(identity.port) !== 3306 || identity.version !== "8.0.44")
    throw failure("Final-testing database identity verification failed.");
  const folder = path.join(backend, "prisma/migrations");
  const names = fs.readdirSync(folder, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort();
  const [ledger] = await connection.query("SELECT migration_name,checksum,finished_at,rolled_back_at FROM _prisma_migrations ORDER BY migration_name");
  if (JSON.stringify(names) !== JSON.stringify(ledger.map(l => l.migration_name))) throw failure("Final-testing migration list differs.");
  for (const row of ledger) {
    const hash = createHash("sha256").update(fs.readFileSync(path.join(folder, row.migration_name, "migration.sql"))).digest("hex");
    if (!row.finished_at || row.rolled_back_at || hash !== row.checksum) throw failure("Final-testing migration verification failed.");
  }
  return { database: identity.db, serverUuid: identity.uuid, migrations: ledger.length };
}
function noApplicationWriters() {
  const command = "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'ngrok.exe' -or ($_.Name -eq 'node.exe' -and $_.CommandLine -match 'nodemon|src[\\\\/]server\\.js|reservation-expiry\\.js') } | Measure-Object | Select-Object -ExpandProperty Count";
  const count = Number(execFileSync("powershell.exe", ["-NoProfile", "-Command", command], { encoding: "utf8", windowsHide: true, timeout: 15000 }).trim());
  if (count !== 0) throw failure("Stop application writers and disconnect ngrok before foundation initialization.");
}
async function main() {
  const args = process.argv.slice(2);
  const inspect = args.length === 1 && args[0] === "inspect";
  const apply = args.length === 2 && args[0] === "seed-foundation" && args[1] === "--apply=nexstyle_final_testing";
  if (!inspect && !apply) throw failure("Use inspect, or seed-foundation --apply=nexstyle_final_testing after reviewing the proposal.");
  const cfg = configuration();
  const supplied = apply ? accounts.map(a => password(a.passwordKey)) : [];
  if (apply && new Set(supplied).size !== supplied.length) throw failure("Supply a different password for each demonstration account.");
  if (apply) {
    noApplicationWriters(); requireNoTunnel(); requireNoBackend(); await requireFreePort(5000);
    const selected = loadProfile("final-testing");
    await verifyProfile(selected); activateProfile(selected);
  }
  const c = await mysql.createConnection(cfg.connection);
  let prisma, locked = false;
  try {
    const identity = await verifyDatabase(c);
    prisma = new PrismaClient({ datasources: { db: { url: cfg.url } }, log: [] });
    if (inspect) {
      const models = ["user", "category", "product", "productImage", "productSize", "order", "orderItem",
        "paymentTransaction", "cart", "cartItem", "wishlist", "review", "userBehavior", "rewardRedemption",
        "supportMessage", "supportReply", "notification", "orderLifecycleEvent", "permission", "rewardOption", "homepageContent"];
      const counts = {};
      for (const model of models) counts[model] = await prisma[model].count();
      console.log(JSON.stringify({ ...identity, counts, writes: false }));
      return;
    }
    const [[lock]] = await c.query("SELECT GET_LOCK('nexstyle_final_testing_foundation',0) acquired");
    if (Number(lock.acquired) !== 1) throw failure("Another foundation initializer is active.");
    locked = true;
    const hashes = await Promise.all(supplied.map(value => bcrypt.hash(value, 12)));
    const { verifyStorage, uploadDirectory } = await import("../src/config/storage.js");
    const storage = verifyStorage({ create: true });
    if (storage.profile !== "final-testing") throw failure("Testing storage profile required.");
    const catalog = JSON.parse(fs.readFileSync(path.join(backend, "scripts/final-testing-catalog.proposed.json")));
    if (catalog.status !== "APPROVED_STEP_8B" || catalog.database !== database || catalog.products.length !== 2)
      throw failure("Approved catalog mapping required.");
    const prepared = [];
    for (const p of catalog.products) {
      if (p.stock !== p.variants.reduce((n,v)=>n+v.stock,0) || p.variants.some(v=>v.stock!==4) || p.images.length!==3)
        throw failure("Approved inventory/image mapping differs.");
      const images=[];
      for (const image of p.images) {
        const name = path.basename(image.source);
        if (image.source !== "backend/uploads/products/" + name || !/^[0-9-]+\.jpg$/.test(name)) throw failure("Unapproved photo path.");
        const source = path.join(backend,"uploads/products",name);
        if (fs.lstatSync(source).isSymbolicLink()) throw failure("Photo source must not be a link.");
        const bytes = fs.readFileSync(source);
        const digest = createHash("sha256").update(bytes).digest("hex");
        const target = path.join(uploadDirectory("products"),name);
        images.push({ source, target, digest, imageUrl: "http://localhost:5000/uploads/products/" + name });
      }
      prepared.push({ ...p, preparedImages: images });
    }
    await verifyDatabase(c);
    await prisma.$transaction(async tx => {
      for (const model of ["user", "category", "product", "productImage", "productSize", "order", "orderItem",
        "paymentTransaction", "cart", "cartItem", "wishlist", "review", "userBehavior", "rewardRedemption",
        "supportMessage", "supportReply", "notification", "orderLifecycleEvent", "homepageContent", "staffPermission", "staffSchedule"]) {
        if (await tx[model].count()) throw failure("Foundation requires an unused testing database; existing records were preserved.");
      }
      // Exclusive copies retain originals; retry accepts only identical previously copied bytes.
      for (const p of prepared) for (const image of p.preparedImages) {
        if (!fs.existsSync(image.target)) fs.copyFileSync(image.source,image.target,fs.constants.COPYFILE_EXCL);
        if (fs.lstatSync(image.target).isSymbolicLink() ||
            createHash("sha256").update(fs.readFileSync(image.target)).digest("hex") !== image.digest)
          throw failure("Testing photograph copy verification failed.");
      }
      const categories = {};
      for (const category of catalog.categories) categories[category.key] = await tx.category.create({
        data: { name: category.name, description: "Synthetic final-testing category." }
      });
      for (const p of prepared) await tx.product.create({ data: {
        name:p.name, description:p.name + " — synthetic demonstration catalog.",
        brand:p.brand, gender:p.gender, price:p.price, discountPrice:null,
        isActive:p.isActive, isFeatured:p.isFeatured, stock:p.stock, categoryId:categories[p.category].id,
        sizes:{create:p.variants.map(v=>({size:v.size,stock:v.stock}))},
        images:{create:p.preparedImages.map(i=>({imageUrl:i.imageUrl}))}
      } });
      const byName = {};
      for (const [name, description] of permissions) {
        byName[name] = await tx.permission.upsert({ where: { name }, update: {}, create: { name, description } });
      }
      for (const [i, account] of accounts.entries()) {
        const user = await tx.user.create({ data: { name: account.name, email: account.email, role: account.role, password: hashes[i], isActive: true, points: 0 } });
        for (const name of account.permissions) {
          await tx.staffPermission.create({ data: { userId: user.id, permissionId: byName[name].id } });
        }
      }
      await tx.homepageContent.create({ data: {
        section: "HERO", status: "DRAFT", isActive: false, title: "NexStyle",
        description: "Explore the demonstration catalog.", ctaLabel: "Browse products", ctaLink: "/products", displayOrder: 0,
      } });
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 15000 });
    console.log("Approved foundation initialized: 3 synthetic accounts, 2 products, 6 variants, 6 copied photographs. No customers or transactions were seeded.");
  } finally {
    if (locked) await c.query("SELECT RELEASE_LOCK('nexstyle_final_testing_foundation')").catch(() => {});
    await prisma?.$disconnect();
    await c.end();
  }
}
main().catch(error => {
  console.error(error.safeMessage || "Final-testing operation failed. Check private configuration, permissions and migration evidence; no credential details are logged.");
  process.exitCode = 1;
});
