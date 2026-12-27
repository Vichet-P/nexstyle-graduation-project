import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync, execFileSync } from 'node:child_process';

export const HARNESS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BACKEND = path.resolve(HARNESS, '..');
export const ROOT = path.resolve(BACKEND, '..');
export const RUNTIME = path.join(HARNESS, '.runtime');
export const MYSQL = 'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysqld.exe';
export const BLOCKED_URL = 'disabled://ambient-database-access-forbidden';
export const hash = data => crypto.createHash('sha256').update(data).digest('hex');
export const json = value => JSON.stringify(value, (_, v) => typeof v === 'bigint' ? v.toString() : v, 2);
export function cleanEnv(extra = {}) {
  const out = {};
  for (const key of ['SystemRoot', 'WINDIR', 'COMSPEC', 'PATH', 'PATHEXT', 'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE'])
    if (process.env[key]) out[key] = process.env[key];
  const tmp = path.join(RUNTIME, 'tooling');
  fs.mkdirSync(tmp, { recursive: true });
  return { ...out, TEMP: tmp, TMP: tmp, NODE_ENV: 'test',
    DATABASE_URL: BLOCKED_URL, DIRECT_URL: BLOCKED_URL, SHADOW_DATABASE_URL: BLOCKED_URL,
    CHECKPOINT_DISABLE: '1', PRISMA_HIDE_UPDATE_MESSAGE: '1', ...extra };
}
export function runPath(run) {
  if (!/^review[0-9]{3}$/.test(run)) throw new Error('INVALID_RUN_ID');
  return path.join(RUNTIME, run);
}
export function readJson(p) { return JSON.parse(fs.readFileSync(p, 'utf8')); }
export function writeJson(p, value, exclusive = false) {
  fs.writeFileSync(p, json(value) + '\n', { flag: exclusive ? 'wx' : 'w' });
}
export function protectedHashes() {
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: ROOT, encoding: 'utf8', windowsHide: true }).split('\0').filter(Boolean);
  files.push('backend/.env', 'backend/.env.test', 'backend/node_modules/.prisma/client/schema.prisma',
    'backend/node_modules/.prisma/client/index.js');
  const result = {};
  for (const name of files) {
    if (name.startsWith('backend/commerce-baseline/')) continue;
    const p = path.join(ROOT, name);
    if (fs.existsSync(p) && fs.statSync(p).isFile()) result[name] = hash(fs.readFileSync(p));
  }
  return result;
}
export function verifyIntegrity(before) {
  const after = protectedHashes();
  const changed = Object.keys(before).filter(p => after[p] !== before[p]);
  const added = Object.keys(after).filter(p => !(p in before));
  return { checked: Object.keys(before).length, changed, added, unchanged: changed.length === 0 && added.length === 0 };
}
export function prismaCommand(args) {
  const result = spawnSync(process.execPath, [path.join(BACKEND, 'node_modules/prisma/build/index.js'), ...args],
    { cwd: HARNESS, env: cleanEnv(), encoding: 'utf8', timeout: 45000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
  if (result.error) throw result.error;
  return result;
}
export function schemaSql() {
  const r = prismaCommand(['migrate', 'diff', '--from-empty', '--to-schema-datamodel',
    path.join(BACKEND, 'prisma/schema.prisma'), '--script']);
  if (r.status !== 0) throw new Error('SCHEMA_SQL_FAILED: ' + r.stderr);
  const sql = r.stdout.replace(/^\s*--.*$/gm, '').trim();
  const statements = sql.split(';').map(x => x.trim()).filter(Boolean);
  if (!statements.length || statements.some(s => !/^(CREATE TABLE|CREATE (UNIQUE )?INDEX|ALTER TABLE .* ADD CONSTRAINT)\b/is.test(s)))
    throw new Error('UNEXPECTED_SCHEMA_DDL');
  if (statements.some(s => /^(DROP|TRUNCATE|DELETE|USE|GRANT)\b/i.test(s))) throw new Error('UNSAFE_SCHEMA_DDL');
  return statements;
}
export function preflight(mysqld = MYSQL) {
  if (path.resolve(mysqld).toLowerCase() !== MYSQL.toLowerCase() || !fs.existsSync(mysqld))
    throw new Error('UNAPPROVED_OR_MISSING_MYSQL_BINARY');
  const versions = {};
  for (const name of ['@prisma/client', 'prisma', 'mysql2'])
    versions[name] = readJson(path.join(BACKEND, 'node_modules', name, 'package.json')).version;
  if (versions.prisma !== versions['@prisma/client']) throw new Error('PRISMA_VERSION_MISMATCH');
  const current = path.join(BACKEND, 'prisma/schema.prisma');
  const generated = path.join(BACKEND, 'node_modules/.prisma/client/schema.prisma');
  const norm = s => s.replace(/\s+/g, ' ').replace(/@default\(0\) @db\.Decimal\((\d+), (\d+)\)/g,
    '@db.Decimal($1, $2) @default(0)').trim();
  const generatedText = fs.readFileSync(generated, 'utf8');
  if (norm(fs.readFileSync(current, 'utf8')) !== norm(generatedText)) throw new Error('CLIENT_DECLARATION_MISMATCH');
  const embedded = fs.readFileSync(path.join(BACKEND, 'node_modules/.prisma/client/index.js'), 'utf8')
    .match(/"inlineSchema":\s*("(?:[^"\\]|\\.)*")/);
  if (!embedded || norm(JSON.parse(embedded[1])) !== norm(generatedText))
    throw new Error('GENERATED_EMBEDDED_SCHEMA_MISMATCH');
  const diff = prismaCommand(['migrate', 'diff', '--from-schema-datamodel', generated,
    '--to-schema-datamodel', current, '--exit-code']);
  if (diff.status !== 0) throw new Error('PRISMA_DATAMODEL_DIFF_' + diff.status + ': ' + diff.stdout + diff.stderr);
  return { node: process.version, versions, schemaHash: hash(fs.readFileSync(current)),
    generatedSchemaEquivalent: true, offlineDiff: diff.stdout.trim(), mysqlBinary: mysqld };
}
