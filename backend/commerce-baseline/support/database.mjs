import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { adminConnection, ownerFor, assertOwnedListener } from './mysql-instance.mjs';
import { schemaSql, readJson, writeJson, prismaCommand, HARNESS, BACKEND } from './preflight.mjs';

let ddlCache;
export function validateTarget(owner, target) {
  if (!owner.databases.includes(target.database) || !/^nxs1review[0-9]{3}c[0-9]{3}r[0-9]{2}$/.test(target.database) ||
      !target.database.startsWith('nxs1' + owner.run) || target.host !== '127.0.0.1' || target.port !== 34306)
    throw new Error('UNOWNED_DATABASE_TARGET');
  if (!/^[a-z0-9]+$/.test(target.user) || !/^[a-f0-9]{64}$/.test(target.password))
    throw new Error('INVALID_TEST_CREDENTIALS');
}
export function targetFor(run, database) {
  const owner = ownerFor(run);
  const target = readJson(path.join(owner.folder, 'secrets.json')).scenarios[database];
  if (!target) throw new Error('UNKNOWN_SCENARIO_DATABASE');
  validateTarget(owner, target);
  return target;
}
export function urlFor(target) {
  return 'mysql://' + target.user + ':' + target.password + '@127.0.0.1:34306/' + target.database +
    '?connection_limit=4&pool_timeout=5&connect_timeout=5';
}
export async function connectScenario(run, database) {
  const owner = ownerFor(run);
  assertOwnedListener(owner);
  const target = targetFor(run, database);
  const db = new PrismaClient({ datasources: { db: { url: urlFor(target) } }, log: [] });
  try {
    const [row] = await db.$queryRawUnsafe('SELECT DATABASE() db, @@server_uuid uuid, CONNECTION_ID() connectionId, @@transaction_isolation isolationLevel');
    if (row.db !== database || row.uuid !== owner.uuid) throw new Error('SCENARIO_CONNECTION_IDENTITY_MISMATCH');
    return { db, identity: row };
  } catch (e) { await db.$disconnect(); throw e; }
}
export async function createScenario(run, id, repetition = 1, migrationMode = null) {
  if(migrationMode && (run!=="review005" || !["150","151"].includes(id)))throw new Error("UNAPPROVED_MIGRATION_TARGET");
  if (!/^[0-9]{3}$/.test(id) || !Number.isInteger(repetition) || repetition < 1 || repetition > 99)
    throw new Error('INVALID_SCENARIO_ID');
  const { c, owner } = await adminConnection(run);
  const database = 'nxs1' + run + 'c' + id + 'r' + String(repetition).padStart(2, '0');
  try {
    const [existing] = await c.execute('SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?', [database]);
    if (existing.length || owner.databases.includes(database)) throw new Error('SCENARIO_DATABASE_ALREADY_EXISTS');
    const statements = migrationMode ? await migrationStatements(migrationMode) : (ddlCache ||= schemaSql());
    await c.query('CREATE DATABASE ' + database + ' CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    owner.databases.push(database);
    writeJson(path.join(owner.folder, 'owner.json'), owner);
    await c.changeUser({ database });
    for (const statement of statements) await c.query(statement);
    if(migrationMode)await rehearseMigration(c,owner,database,migrationMode);
    const target = { database, host: '127.0.0.1', port: 34306, user: 'u' + id + 'r' + repetition,
      password: crypto.randomBytes(32).toString('hex') };
    await c.query("CREATE USER '" + target.user + "'@'127.0.0.1' IDENTIFIED BY '" + target.password + "'");
    await c.query("GRANT SELECT, INSERT, UPDATE, DELETE ON " + database + ".* TO '" + target.user + "'@'127.0.0.1'");
    const secrets = readJson(path.join(owner.folder, 'secrets.json'));
    secrets.scenarios[database] = target;
    writeJson(path.join(owner.folder, 'secrets.json'), secrets);
    return { database, ...await connectScenario(run, database) };
  } finally { await c.end(); }
}
export async function committedState(db) {
  const [orders, sizes, products, users, promos, receipts, redemptions, notifications, behaviors, cartItems, lifecycleEvents] = await Promise.all([
    db.order.findMany({ orderBy: { id: 'asc' } }), db.productSize.findMany({ orderBy: { id: 'asc' } }),
    db.product.findMany({ orderBy: { id: 'asc' } }), db.user.findMany({ orderBy: { id: 'asc' }, select: { id: true, role: true, points: true } }),
    db.promoCode.findMany({ orderBy: { id: 'asc' } }), db.paymentTransaction.findMany(),
    db.rewardRedemption.findMany(), db.notification.findMany({ orderBy: { id: 'asc' } }),
    db.userBehavior.findMany(), db.cartItem.findMany(), db.orderLifecycleEvent.findMany({orderBy:{id:"asc"}})
  ]);
  return JSON.parse(JSON.stringify({ orders, sizes, products, users, promos, receipts, redemptions, notifications, behaviors, cartItems, lifecycleEvents }));
}

async function migrationStatements(mode) {
  if (!["current","historical"].includes(mode)) throw new Error("INVALID_MIGRATION_REHEARSAL");
  const split = sql => sql.replace(/^\s*--.*$/gm,"").split(";").map(s=>s.trim()).filter(Boolean);
  if(mode==="current"){
    const schema=path.join(HARNESS,".runtime/step2d-before-20261124/schema.prisma");
    const r=prismaCommand(["migrate","diff","--from-empty","--to-schema-datamodel",schema,"--script"]);
    if(r.status!==0)throw new Error("LEGACY_DDL_GENERATION_FAILED");
    return split(r.stdout);
  }
  const folder=path.join(BACKEND,"prisma/migrations");
  return fs.readdirSync(folder,{withFileTypes:true}).filter(e=>e.isDirectory()&&e.name<"20261124000100_add_commerce_lifecycle")
    .sort((a,b)=>a.name.localeCompare(b.name)).flatMap(e=>split(fs.readFileSync(path.join(folder,e.name,"migration.sql"),"utf8")));
}
async function rehearseMigration(c,owner,database,mode) {
  // Called only in a just-created, owner-registered database before scoped users.
  const [[identity]]=await c.query("SELECT DATABASE() db, @@server_uuid uuid, @@lower_case_table_names tableCase");
  if(identity.db!==database||identity.uuid!==owner.uuid)throw new Error("MIGRATION_TARGET_MISMATCH");
  await c.query("INSERT INTO Category(id,name,createdAt,updatedAt) VALUES (9001,'Synthetic legacy',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))");
  await c.query("INSERT INTO User(id,name,email,role,createdAt,updatedAt) VALUES (9001,'Legacy fixture','legacy@example.test','CUSTOMER',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))");
  await c.query("INSERT INTO Product(id,name,description,price,stock,categoryId,createdAt,updatedAt) VALUES (9001,'Legacy fixture','Synthetic only',250000,9,9001,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))");
  await c.query("INSERT INTO ProductSize(productId,size,stock) VALUES (9001,'M',9)");
  await c.query("INSERT INTO \`Order\`(id,userId,totalAmount,paymentMethod,status,createdAt,updatedAt) VALUES (9001,9001,250000,'VNPAY','PENDING',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))");
  await c.query("INSERT INTO PaymentTransaction(orderId,transactionNo,amount,responseCode,paymentMethod,createdAt) VALUES (9001,'900000001',250000,'00','VNPAY',UTC_TIMESTAMP(3))");
  const [before]=await c.query("SELECT * FROM \`Order\` WHERE id=9001");
  const [moneyBefore]=await c.query("SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND DATA_TYPE IN ('double','decimal') ORDER BY TABLE_NAME,COLUMN_NAME",[database]);
  const [receiptBefore]=await c.query("SELECT * FROM PaymentTransaction WHERE orderId=9001");
  const sql=fs.readFileSync(path.join(BACKEND,"prisma/migrations/20261124000100_add_commerce_lifecycle/migration.sql"),"utf8");
  for(const statement of sql.replace(/^\s*--.*$/gm,"").split(";").map(s=>s.trim()).filter(Boolean))await c.query(statement);
  const [after]=await c.query("SELECT * FROM \`Order\` WHERE id=9001");
  const [moneyAfter]=await c.query("SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND DATA_TYPE IN ('double','decimal') ORDER BY TABLE_NAME,COLUMN_NAME",[database]);
  const [receiptAfter]=await c.query("SELECT * FROM PaymentTransaction WHERE orderId=9001");
  const unchanged=JSON.stringify(before[0])===JSON.stringify(Object.fromEntries(Object.keys(before[0]).map(k=>[k,after[0][k]])))&&
    JSON.stringify(moneyBefore)===JSON.stringify(moneyAfter)&&JSON.stringify(receiptBefore)===JSON.stringify(receiptAfter);
  if(!unchanged)throw new Error("MIGRATION_CHANGED_EXISTING_DATA_OR_MONEY_TYPES");
  writeJson(path.join(owner.folder,"migration-"+mode+".json"),{mode,database,identity,unchanged,before,after,moneyBefore,moneyAfter,receiptBefore,receiptAfter},true);
  const variants = fs.readFileSync(path.join(BACKEND,"prisma/migrations/20261208000000_add_product_color_variants/migration.sql"),"utf8");
  for (const statement of variants.replace(/^\s*--.*$/gm,"").split(";").map(s=>s.trim()).filter(Boolean)) await c.query(statement);
}
