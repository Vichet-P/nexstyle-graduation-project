import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import dotenv from "dotenv";
import mysql from "mysql2/promise";
import { assertStoragePath } from "../src/config/storage-path.js";
import { MANUAL_PROFILE, MANUAL_DATABASE, MANUAL_STORAGE, MANUAL_ENV_FILE, MANUAL_DB_USER,
  isManualDatabaseUrl } from "../src/config/manual-testing.js";

export const BACKEND = fileURLToPath(new URL("../", import.meta.url));
export const ROOT = path.dirname(BACKEND.replace(/[\\/]$/, ""));
export const UUID = "8ba4b839-19b0-11ef-b036-005056c00001";
export const quoteIdentifier = name => "`" + name + "`";
export function loadProfile(profile) {
  if (!["original","final-testing",MANUAL_PROFILE].includes(profile)) throw new Error("Specify an environment profile explicitly.");
  const manual = profile === MANUAL_PROFILE;
  const filename = path.join(BACKEND, manual ? MANUAL_ENV_FILE : profile === "original" ? ".env" : ".env.final-testing");
  const values = dotenv.parse(fs.readFileSync(manual ? assertStoragePath(filename) : filename));
  const dbName = manual ? MANUAL_DATABASE : profile === "original" ? "ecommerce_recommendation" : "nexstyle_final_testing";
  if (manual && values.NEXSTYLE_STORAGE_ROOT &&
      path.resolve(values.NEXSTYLE_STORAGE_ROOT) !== path.resolve(BACKEND, MANUAL_STORAGE))
    throw new Error("Manual-testing storage target is not approved.");
  const url = new URL(values.DATABASE_URL);
  if (url.protocol !== "mysql:" || !["localhost","127.0.0.1"].includes(url.hostname) ||
      (url.port || "3306") !== "3306" || url.pathname !== "/" + dbName || url.hash ||
      (profile === "final-testing" && decodeURIComponent(url.username) !== "nxs_final_app") ||
      (manual && !isManualDatabaseUrl(url)))
    throw new Error("Profile database target is not approved.");
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    /^(PATH|SystemRoot|WINDIR|USERPROFILE|LOCALAPPDATA|APPDATA|COMSPEC|PATHEXT|PROGRAMFILES|PROGRAMFILES\(X86\)|TEMP|TMP)$/i.test(key)));
  Object.assign(env, values, {
    NEXSTYLE_ENV: profile, DOTENV_CONFIG_PATH: filename, DOTENV_CONFIG_QUIET: "true",
    NEXSTYLE_STORAGE_ROOT: profile === "original" ? path.resolve(BACKEND) :
      path.join(BACKEND, manual ? MANUAL_STORAGE : "commerce-baseline/.runtime/final-testing-step8a-20261202/resources"),
    PORT: "5000", BACKEND_URL: "http://localhost:5000",
  });
  delete env.DIRECT_URL; delete env.SHADOW_DATABASE_URL;
  if (profile !== "original") {
    for (const key of Object.keys(env)) if (/^(EMAIL_|SMTP_|VNP_|ADMIN_SEED_|STAFF_.*_SEED_)/.test(key)) env[key] = "";
    env.VNP_URL = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";
    env.VNP_RETURN_URL = "http://localhost:5173/payment/vnpay-return";
    env.NODE_ENV = "test"; // Quiet development runtime; cookies remain local/non-production.
    env.TEMP = path.join(env.NEXSTYLE_STORAGE_ROOT, "tmp"); env.TMP = env.TEMP;
  }
  return { profile, database: dbName, env, connection: {
    host: "127.0.0.1", port: 3306, database: dbName,
    user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    connectTimeout: 5000, multipleStatements: false,
  } };
}
export function activateProfile(configuration) {
  for (const key of Object.keys(process.env)) delete process.env[key];
  Object.assign(process.env, configuration.env);
  process.chdir(BACKEND);
}
export async function verifyProfile(configuration) {
  const c = await mysql.createConnection(configuration.connection);
  try {
    const [[id]] = await c.query("SELECT DATABASE() db,@@server_uuid uuid,@@port port,@@version version");
    if (id.db !== configuration.database || id.uuid !== UUID || Number(id.port) !== 3306 || id.version !== "8.0.44")
      throw new Error("Database identity mismatch; startup refused.");
    const [ledger] = await c.query("SELECT migration_name,finished_at,rolled_back_at FROM _prisma_migrations ORDER BY migration_name");
    const names = fs.readdirSync(path.join(BACKEND,"prisma/migrations"),{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>e.name).sort();
    if (JSON.stringify(names) !== JSON.stringify(ledger.map(r=>r.migration_name)) || ledger.some(r=>!r.finished_at || r.rolled_back_at))
      throw new Error("Incomplete migration ledger; startup refused.");
    if (configuration.profile === "final-testing") {
      const [grants] = await c.query("SHOW GRANTS FOR CURRENT_USER");
      const text = grants.map(r=>Object.values(r)[0]).join("\n");
      if (/\b(ALL PRIVILEGES|GRANT OPTION)\b/i.test(text) || /ON\s+.(?!nexstyle_final_testing)[^\s]*\.\*/i.test(text.replace(/GRANT USAGE ON \*\.\* .*/g,"")))
        throw new Error("Testing account scope must be reviewed.");
    }
    if (configuration.profile === MANUAL_PROFILE) {
      const [[account]] = await c.query("SELECT CURRENT_USER() account, CURRENT_ROLE() activeRole, @@GLOBAL.partial_revokes partialRevokes");
      const [rows] = await c.query("SHOW GRANTS FOR CURRENT_USER");
      const grants = rows.map(row => Object.values(row)[0]).sort();
      const grantee = " TO " + quoteIdentifier(MANUAL_DB_USER) + "@" + quoteIdentifier("127.0.0.1");
      const schemaGrant = account.partialRevokes ? MANUAL_DATABASE : MANUAL_DATABASE.replaceAll("_", "\\_");
      const expectedGrants = ["GRANT SELECT, INSERT, UPDATE, DELETE ON " + quoteIdentifier(schemaGrant) + ".*" + grantee, "GRANT USAGE ON *.*" + grantee].sort();
      if (account.account !== MANUAL_DB_USER + "@127.0.0.1" || account.activeRole !== "NONE" ||
          JSON.stringify(grants) !== JSON.stringify(expectedGrants))
        throw new Error("Manual-testing database grants are not isolated.");
    }
    return { database: id.db, serverUuid: id.uuid, version: id.version, migrations: ledger.length };
  } finally { await c.end(); }
}
export async function requireFreePort(port) {
  await new Promise((resolve,reject)=>{
    const server=net.createServer();
    server.once("error",()=>reject(new Error("Port "+port+" is occupied; no process was stopped.")));
    server.listen(port,()=>server.close(resolve));
  });
}
export function requireNoTunnel() {
  const count=Number(execFileSync("powershell.exe",["-NoProfile","-Command",
    "(Get-Process ngrok -ErrorAction SilentlyContinue | Measure-Object).Count"],
    {encoding:"utf8",windowsHide:true,timeout:15000}).trim());
  if(count!==0)throw new Error("Disconnect ngrok before local environment startup.");
}

export function requireNoBackend() {
  const command = "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.ProcessId -ne " + process.pid + " -and $_.CommandLine -match 'src[\\\\/]server\\.js|scripts[\\\\/]environment\\.mjs|nodemon|reservation-expiry\\.js' } | Measure-Object | Select-Object -ExpandProperty Count";
  const count=Number(execFileSync("powershell.exe",["-NoProfile","-Command",command],{encoding:"utf8",windowsHide:true,timeout:15000}).trim());
  if(count!==0)throw new Error("Another backend or expiry worker is active; no process was stopped.");
}
