import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import net from 'node:net';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import mysql from 'mysql2/promise';
import { MYSQL, RUNTIME, cleanEnv, runPath, readJson, writeJson, protectedHashes, preflight } from './preflight.mjs';

export function ownerFor(run) {
  const folder = runPath(run);
  const owner = readJson(path.join(folder, 'owner.json'));
  if (owner.run !== run || owner.port !== 34306 || owner.folder !== folder ||
      owner.datadir !== path.join(folder, 'data') || owner.binary !== MYSQL)
    throw new Error('OWNER_MANIFEST_MISMATCH');
  if (fs.realpathSync(folder).toLowerCase() !== folder.toLowerCase()) throw new Error('RUNTIME_REPARSE_POINT');
  return owner;
}
function protectDirectory(folder) {
  const identity = execFileSync('whoami', [], { encoding: 'utf8', windowsHide: true }).trim();
  const r = spawnSync('icacls.exe', [folder, '/inheritance:r', '/grant:r', identity + ':(OI)(CI)F'],
    { encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) throw new Error('RUNTIME_ACL_FAILED: ' + r.stderr);
}
export function assertOwnedListener(owner) {
  if (owner.status === 'stopped' || !Number.isInteger(owner.pid)) throw new Error('INSTANCE_NOT_RUNNING');
  try { process.kill(owner.pid, 0); } catch { throw new Error('OWNED_PROCESS_NOT_RUNNING'); }
  const pidFile = path.join(owner.folder, 'mysqld.pid');
  if (!fs.existsSync(pidFile)) throw new Error('PID_FILE_MISSING');
  const serverPid = Number(fs.readFileSync(pidFile, 'utf8').trim());
  if (!Number.isInteger(serverPid) || serverPid < 1) throw new Error('PID_FILE_INVALID');
  // MySQL on Windows launches a monitored child; prove both identities before TCP access.
  const query = 'Get-CimInstance Win32_Process -Filter "ProcessId = ' + owner.pid +
    ' OR ProcessId = ' + serverPid + '" | Select-Object ProcessId,ParentProcessId,ExecutablePath,CommandLine | ConvertTo-Json -Compress';
  const raw = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-Command', query],
    { encoding: 'utf8', windowsHide: true, timeout: 10000 }));
  const processes = Array.isArray(raw) ? raw : [raw];
  for (const pid of new Set([owner.pid, serverPid])) {
    const item = processes.find(p => p.ProcessId === pid);
    const args = (item?.CommandLine?.match(/"[^"]*"|\S+/g) || []).map(a => a.replace(/^"|"$/g, '').toLowerCase());
    if (!item || item.ExecutablePath?.toLowerCase() !== MYSQL.toLowerCase() ||
        !args.includes('--no-defaults') || !args.includes('--port=34306') ||
        !args.includes('--bind-address=127.0.0.1') ||
        !args.includes(('--datadir=' + owner.datadir).toLowerCase()) ||
        !args.includes(('--pid-file=' + pidFile).toLowerCase())) throw new Error('PROCESS_IDENTITY_MISMATCH');
    if (pid === serverPid && serverPid !== owner.pid && item.ParentProcessId !== owner.pid)
      throw new Error('SERVER_PROCESS_NOT_OWNED_CHILD');
  }
  if (owner.serverPid && owner.serverPid !== serverPid) throw new Error('SERVER_PID_CHANGED');
  const output = execFileSync('netstat.exe', ['-ano', '-p', 'tcp'], { encoding: 'utf8', windowsHide: true });
  const listeners = output.split(/\r?\n/).map(l => l.trim().split(/\s+/))
    .filter(c => c[0] === 'TCP' && c[1] === '127.0.0.1:34306' && c[3] === 'LISTENING');
  if (listeners.length !== 1 || Number(listeners[0][4]) !== serverPid) throw new Error('LISTENER_NOT_OWNED');
  return serverPid;
}
async function assertPortFree() {
  await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen({ host: '127.0.0.1', port: 34306, exclusive: true }, () => server.close(resolve));
  });
}
export async function adminConnection(run) {
  const owner = ownerFor(run);
  const serverPid = assertOwnedListener(owner); // No database handshake before OS ownership proof.
  const secrets = readJson(path.join(owner.folder, 'secrets.json'));
  const c = await mysql.createConnection({ host: '127.0.0.1', port: 34306,
    user: 'step1admin', password: secrets.adminPassword, connectTimeout: 5000, multipleStatements: false });
  try {
    const [[row]] = await c.query('SELECT @@server_uuid uuid, @@datadir datadir, @@port port, @@version version, @@transaction_isolation isolationLevel');
    const normalize = p => path.resolve(p).toLowerCase();
    if (normalize(row.datadir) !== normalize(owner.datadir) || Number(row.port) !== 34306 ||
        (owner.uuid && row.uuid !== owner.uuid)) throw new Error('SERVER_IDENTITY_MISMATCH');
    const [[marker]] = await c.query('SELECT token FROM nxs1control.owner LIMIT 1');
    if (marker.token !== secrets.marker) throw new Error('OWNERSHIP_MARKER_MISMATCH');
    if (owner.status === 'starting') {
      owner.uuid = row.uuid; owner.identity = row; owner.serverPid = serverPid; owner.status = 'running';
      writeJson(path.join(owner.folder, 'owner.json'), owner);
    }
    return { c, owner, identity: row };
  } catch (e) { await c.end(); throw e; }
}
export async function initInstance(run, port = 34306, mysqld = MYSQL) {
  if (Number(port) !== 34306) throw new Error('UNAPPROVED_PORT');
  const checks = preflight(mysqld);
  await assertPortFree();
  const folder = runPath(run);
  if (fs.existsSync(folder)) throw new Error('RUN_DIRECTORY_ALREADY_EXISTS');
  fs.mkdirSync(folder);
  protectDirectory(folder);
  fs.mkdirSync(path.join(folder, 'tmp'));
  const secrets = { adminPassword: crypto.randomBytes(32).toString('hex'), marker: crypto.randomBytes(32).toString('hex'), scenarios: {} };
  writeJson(path.join(folder, 'secrets.json'), secrets, true);
  const owner = { run, folder, datadir: path.join(folder, 'data'), binary: MYSQL, port: 34306,
    status: 'initializing', createdAt: new Date().toISOString(), checks, integrity: protectedHashes(),
    databases: [], pid: null, uuid: null };
  writeJson(path.join(folder, 'owner.json'), owner, true);
  const initialization = spawnSync(MYSQL, ['--no-defaults', '--initialize-insecure',
    '--basedir=' + path.dirname(path.dirname(MYSQL)), '--datadir=' + owner.datadir],
    { cwd: folder, env: cleanEnv(), windowsHide: true, encoding: 'utf8', timeout: 60000 });
  fs.writeFileSync(path.join(folder, 'initialize.log'), (initialization.stdout || '') + (initialization.stderr || ''));
  if (initialization.status !== 0) throw new Error('MYSQL_INITIALIZATION_FAILED; inspect initialize.log');
  const bootstrap = [
    "ALTER USER 'root'@'localhost' IDENTIFIED BY '" + secrets.adminPassword + "';",
    "CREATE USER 'step1admin'@'127.0.0.1' IDENTIFIED BY '" + secrets.adminPassword + "';",
    "GRANT ALL PRIVILEGES ON *.* TO 'step1admin'@'127.0.0.1' WITH GRANT OPTION;",
    'CREATE DATABASE nxs1control;',
    'CREATE TABLE nxs1control.owner (token VARCHAR(64) NOT NULL);',
    "INSERT INTO nxs1control.owner VALUES ('" + secrets.marker + "');"
  ].join('\n') + '\n';
  fs.writeFileSync(path.join(folder, 'bootstrap.sql'), bootstrap, { flag: 'wx' });
  const log = fs.openSync(path.join(folder, 'process.log'), 'wx');
  const child = spawn(MYSQL, ['--no-defaults', '--basedir=' + path.dirname(path.dirname(MYSQL)),
    '--datadir=' + owner.datadir, '--port=34306', '--bind-address=127.0.0.1',
    '--mysqlx=OFF', '--skip-log-bin', '--skip-name-resolve', '--shared-memory=OFF', '--named-pipe=OFF',
    '--transaction-isolation=REPEATABLE-READ', '--innodb-buffer-pool-size=67108864',
    '--pid-file=' + path.join(folder, 'mysqld.pid'), '--log-error=' + path.join(folder, 'mysql-error.log'),
    '--tmpdir=' + path.join(folder, 'tmp'), '--init-file=' + path.join(folder, 'bootstrap.sql')],
    { cwd: folder, env: cleanEnv(), windowsHide: true, detached: true, stdio: ['ignore', log, log] });
  child.on('error', e => fs.appendFileSync(path.join(folder, 'process.log'), '\nSPAWN_ERROR: ' + e.message));
  owner.pid = child.pid;
  owner.status = 'starting';
  writeJson(path.join(folder, 'owner.json'), owner);
  child.unref();
  fs.closeSync(log);
  let last;
  for (let i = 0; i < 80; i++) {
    try {
      const { c, identity, owner: verifiedOwner } = await adminConnection(run);
      owner.serverPid = verifiedOwner.serverPid;
      await c.end();
      owner.uuid = identity.uuid;
      owner.status = 'running';
      owner.identity = identity;
      writeJson(path.join(folder, 'owner.json'), owner);
      return { run, pid: owner.pid, ...identity };
    } catch (e) { last = e; await new Promise(r => setTimeout(r, 250)); }
  }
  throw new Error('OWNED_SERVER_START_FAILED: ' + last?.message + '; retained logs and PID for diagnosis');
}
export async function stopInstance(run) {
  const { c, owner } = await adminConnection(run);
  try { await c.query('SHUTDOWN'); }
  catch (e) { if (!['PROTOCOL_CONNECTION_LOST', 'ECONNRESET'].includes(e.code)) throw e; }
  finally { try { await c.end(); } catch {} }
  for (let i = 0; i < 80; i++) {
    let alive = true;
    try { process.kill(owner.pid, 0); } catch { alive = false; }
    if (!alive) {
      owner.status = 'stopped'; owner.stoppedAt = new Date().toISOString();
      writeJson(path.join(owner.folder, 'owner.json'), owner);
      return { pid: owner.pid, stopped: true, retained: owner.folder };
    }
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('SHUTDOWN_NOT_CONFIRMED; no forced process termination attempted');
}
