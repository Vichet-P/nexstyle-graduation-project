import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import { registerHooks } from "node:module";
import { adminConnection } from "./support/mysql-instance.mjs";
import { BACKEND, BLOCKED_URL, MYSQL, cleanEnv, hash, writeJson } from "./support/preflight.mjs";

const migration = "20261208000000_add_product_color_variants";
const run = process.argv[2];
const { c, owner, identity } = await adminConnection(run);
assert.equal(Number(identity.port), 34306);
assert.equal(identity.version, "8.0.44");
const suffix = process.argv[3] ?? "01";
assert.match(suffix, /^[0-9]{2}$/);
const database = "nxs1" + run + "c801r" + suffix;
const restored = "nxs1" + run + "c802r" + suffix;
const work = path.join(owner.folder, "color-variants-" + suffix);
const migrationDir = path.join(BACKEND, "prisma", "migrations");
const localMigrations = path.join(work, "migrations");
const schema = path.join(work, "schema.prisma");
const report = { run, database, restored, mysql: identity.version, port: Number(identity.port), cases: [] };
const owned = [];
let db;
let createdWork = false;
const stage = async (name, action) => {
  try {
    const result = await action();
    report.cases.push({ name, status: "PASS", ...(result ? { result } : {}) });
    console.log("PASS " + name);
  } catch (error) {
    report.cases.push({ name, status: "FAIL", code: error.code, message: error.message });
    console.error("FAIL " + name + " " + (error.code || error.name));
    throw error;
  }
};
const compareRows = async (tables, schemaName) => {
  const state = {};
  for (const table of tables) {
    const order = table === "_prisma_migrations" ? "migration_name" : "id";
    const [rows] = await c.query("SELECT * FROM " + c.escapeId(schemaName) + "." + c.escapeId(table) + " ORDER BY " + order);
    state[table.toLowerCase()] = rows;
  }
  return state;
};
function prisma(args, url = BLOCKED_URL) {
  execFileSync(process.execPath, [path.join(BACKEND, "node_modules/prisma/build/index.js"), ...args, "--schema", schema],
    { cwd: work, windowsHide: true, timeout: 90000, env: cleanEnv({ DATABASE_URL: url, PRISMA_GENERATE_SKIP_AUTOINSTALL: "1" }), stdio: "ignore" });
}
async function provision(name, account) {
  assert.match(name, /^nxs1review[0-9]{3}c80[12]r[0-9]{2}$/);
  const [rows] = await c.query("SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?", [name]);
  assert.equal(rows.length, 0);
  await c.query("CREATE DATABASE " + name + " CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
  owner.databases.push(name);
  writeJson(path.join(owner.folder, "owner.json"), owner);
  const password = randomBytes(32).toString("hex");
  await c.query("CREATE USER " + account + "@'127.0.0.1' IDENTIFIED BY ?", [password]);
  await c.query("GRANT ALL PRIVILEGES ON " + name + ".* TO " + account + "@'127.0.0.1'");
  return { name, account, password, url: "mysql://" + account + ":" + password + "@127.0.0.1:34306/" + name + "?connection_limit=6" };
}
function mysqlTool(tool, target, args, options = {}) {
  return execFileSync(path.join(path.dirname(MYSQL), tool + ".exe"), [
    "--no-defaults", "--protocol=tcp", "--host=127.0.0.1", "--port=34306", "--user=" + target.account,
    "--default-character-set=utf8mb4", ...args,
  ], { cwd: work, windowsHide: true, timeout: 60000,
    env: cleanEnv({ MYSQL_PWD: target.password }), stdio: "ignore", ...options });
}

try {
  fs.mkdirSync(work);
  createdWork = true;
  fs.mkdirSync(localMigrations);
  const target = await provision(database, "variant801" + suffix);
  const recovery = await provision(restored, "variant802" + suffix);
  for (const entry of fs.readdirSync(migrationDir)) {
    if (entry === migration) continue;
    fs.cpSync(path.join(migrationDir, entry), path.join(localMigrations, entry), { recursive: true });
  }
  const applicationSchema = fs.readFileSync(path.join(BACKEND, "prisma", "schema.prisma"), "utf8");
  fs.writeFileSync(schema, applicationSchema.replace('provider = "prisma-client-js"', 'provider = "prisma-client-js"\n  output = "./client"'));
  let legacy;
  let tables;
  await stage("Prisma deploy of all 29 historical migrations and legacy fixtures", async () => {
    prisma(["migrate", "deploy"], target.url);
    await c.query("USE " + database);
    const [[connection]] = await c.query("SELECT DATABASE() db, @@server_uuid uuid");
    assert.deepEqual(connection, { db: database, uuid: identity.uuid });
    const sql = [
      "INSERT INTO User(id,name,email,role,createdAt,updatedAt) VALUES (81,'Legacy buyer','variant-legacy@example.test','CUSTOMER','2021-01-01','2021-01-01')",
      "INSERT INTO Category(id,name,createdAt,updatedAt) VALUES (71,'Fixture shirts','2020-01-01','2020-01-01')",
      "INSERT INTO Product(id,name,description,price,discountPrice,stock,categoryId,createdAt,updatedAt) VALUES (61,'Legacy shirt','Legacy test',180000,150000,11,71,'2020-01-01','2020-01-01'),(62,'Unrelated shirt','Fixture',70000,NULL,2,71,'2020-01-01','2020-01-01')",
      "INSERT INTO ProductSize(id,productId,size,stock,createdAt) VALUES (51,61,'M',8,'2020-01-01'),(52,62,'M',2,'2024-01-01')",
      "INSERT INTO ProductImage(id,productId,imageUrl) VALUES (41,61,'/uploads/products/synthetic.png')",
      "INSERT INTO Cart(id,userId,updatedAt) VALUES (31,81,'2021-01-01')",
      "INSERT INTO CartItem(id,cartId,productId,quantity,size,createdAt) VALUES (21,31,61,1,'M','2021-01-01'),(22,31,61,1,'XL','2021-01-01'),(23,31,62,1,'M','2021-01-01')",
      "INSERT INTO \x60Order\x60(id,userId,totalAmount,paymentMethod,status,inventoryAllocationState,promotionAllocationState,createdAt,updatedAt) VALUES (11,81,150000,'COD','COMPLETED','COMMITTED','NONE','2021-01-01','2021-01-01'),(12,81,150000,'COD','PENDING','LEGACY_UNKNOWN','NONE','2021-01-01','2021-01-01'),(13,81,70000,'COD','PENDING','COMMITTED','NONE','2021-01-01','2021-01-01')",
      "INSERT INTO OrderItem(id,orderId,productId,quantity,price,size) VALUES (1,11,61,2,150000,'M'),(2,12,61,1,150000,'M'),(3,13,62,1,70000,'M')",
    ];
    for (const statement of sql) await c.query(statement);
    const [found] = await c.query("SELECT TABLE_NAME name FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME", [database]);
    tables = found.map(row => row.name.toLowerCase());
    legacy = await compareRows(tables, database);
    assert.equal(legacy._prisma_migrations.length, 29);
    return { migrations: 29 };
  });
  const backup = path.join(work, "verified-pre-variant.sql");
  await stage("Backup restore to a second guarded schema before variant migration", async () => {
    const dumpArgs = ["--single-transaction", "--skip-lock-tables", "--no-tablespaces", "--set-gtid-purged=OFF", "--skip-add-drop-table"];
    mysqlTool("mysqldump", target, [...dumpArgs, "--result-file=" + backup, database]);
    const dump = fs.openSync(backup, "r");
    try { mysqlTool("mysql", recovery, ["--binary-mode", "--database=" + restored], { stdio: [dump, "ignore", "ignore"] }); }
    finally { fs.closeSync(dump); }
    assert.deepEqual(await compareRows(tables, restored), legacy);
    const schemaMetadata = async name => {
      const [columns] = await c.query("SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, COLLATION_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME, ORDINAL_POSITION", [name]);
      const [keys] = await c.query("SELECT TABLE_NAME, CONSTRAINT_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA = ? ORDER BY TABLE_NAME, CONSTRAINT_NAME, ORDINAL_POSITION", [name]);
      return { columns, keys };
    };
    assert.deepEqual(await schemaMetadata(restored), await schemaMetadata(database));
    return { backupSha256: hash(fs.readFileSync(backup)), repeatedTables: tables.length };
  });
  await stage("New migration, IDs, quantities, prices, images and historic allocation preservation", async () => {
    fs.cpSync(path.join(migrationDir, migration), path.join(localMigrations, migration), { recursive: true });
    prisma(["migrate", "deploy"], target.url);
    prisma(["migrate", "status"], target.url);
    prisma(["generate"]);
    const state = await compareRows(tables, database);
    assert.equal(state._prisma_migrations.length, 30);
    for (const table of tables.filter(name => name !== "_prisma_migrations")) {
      assert.deepEqual(state[table].map((row,i)=>Object.fromEntries(Object.keys(legacy[table][i]).map(key=>[key,row[key]]))), legacy[table]);
    }
    assert.deepEqual(state.cartitem.map(row => row.productSizeId), [51, null, null]);
    assert.deepEqual(state.orderitem.map(row => row.productSizeId), [51, null, null]);
    assert.ok(state.orderitem.every(row => row.colorName === null));
    assert.equal(state.productimage[0].colorId, null);
    const [colors] = await c.query("SELECT * FROM ProductColor ORDER BY productId");
    assert.deepEqual(colors.map(color => [color.productId, color.key, color.name, color.hex]),
      [[61, "unspecified", null, null], [62, "unspecified", null, null]]);
    assert.deepEqual(state.productsize.map(row=>row.colorId),colors.map(color=>color.id));
    const [[negative]] = await c.query("SELECT COUNT(*) count FROM information_schema.SCHEMATA WHERE SCHEMA_NAME IN ('ecommerce_recommendation','nexstyle_final_testing','nexstyle_manual_testing')");
    assert.equal(negative.count, 0);
    return { migrations: 30 };
  });
  const clientUrl = pathToFileURL(path.join(work, "client", "index.js")).href;
  // Test the application against the disposable client without replacing the workspace client.
  registerHooks({ resolve(specifier, context, next) {
    return next(specifier === "@prisma/client" ? clientUrl : specifier, context);
  } });
  const { PrismaClient } = await import(clientUrl);
  for (const scenario of [target, recovery]) {
    const ab = new PrismaClient({ datasources: { db: { url: scenario.url } } });
    owned.push(ab);
    const [verified] = await ab.$queryRawUnsafe("SELECT DATABASE() db, @@server_uuid uuid");
    assert.deepEqual(verified, { db: scenario.name, uuid: identity.uuid });
  }
  db = owned[0];
  const concurrent = new PrismaClient({ datasources: { db: { url: target.url } } });
  owned.push(concurrent);
  process.env.DATABASE_URL = BLOCKED_URL;
  process.env.NODE_ENV = "test";
  globalThis.prisma = db;
  const { exerciseVariants } = await import("./support/variant-cases.mjs");
  await exerciseVariants({ db, concurrent, stage });
} catch (error) {
  report.failure = { code: error.code || error.name };
  console.error("Rehearsal stopped: " + report.failure.code + " " + String(error.message).replace(/mysql:\/\/[^\s'"]+/g, "[database URL]"));
  process.exitCode = 1;
} finally {
  for (const client of owned) await client.$disconnect();
  await c.end();
  if (createdWork) writeJson(path.join(work, "results.json"), report, true);
}
