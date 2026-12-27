import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { deflateSync } from "node:zlib";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";

process.env.JWT_SECRET = "security-test-access-key-never-use-in-application";
process.env.JWT_REFRESH_SECRET = "security-test-refresh-key-never-use-in-application";
process.env.VNP_HASHSECRET = "synthetic-vnp-secret";
process.env.VNP_TMNCODE = "FIXTURE";
assert.match(process.env.DATABASE_URL || "", /^disabled:/, "Security unit tests require blocked database URL");
globalThis.prisma = {
  user: { findUnique: async () => { throw new Error("Unexpected database lookup"); } },
  $transaction: async () => { throw new Error("Unexpected transaction"); },
  $disconnect: async () => {},
};
const { default: app } = await import("../src/app.js");
const { default: prisma } = await import("../src/config/prisma.js");
const tokens = await import("../src/utils/jwt.js");
const password = await import("../src/services/password.service.js");
const { refreshTokens } = await import("../src/services/auth.service.js");
const { transporter } = await import("../src/utils/email.js");
const { createRateLimit } = await import("../src/middlewares/security-limits.js");
const { validateImageContent } = await import("../src/utils/image-content.js");
const { csvSafeValue } = await import("../src/utils/csv.js");
const { refreshCookieOptions, clearRefreshCookieOptions } = await import("../src/config/cookie.js");
let server, base;
const user = { id: 777, email: "security@example.test", role: "CUSTOMER", isActive: true, name: "Fixture", password: "stored-password-hash" };
const pair = (extra = {}) => tokens.generateTokenPair({ userId: user.id, role: user.role, pv: tokens.passwordVersion(user.password), ...extra });
before(async () => { server = app.listen(0, "127.0.0.1"); await new Promise(r => server.once("listening", r)); base = "http://127.0.0.1:" + server.address().port; });
after(async () => { await new Promise(r => server.close(r)); await prisma.$disconnect(); });
const request = (url, options = {}) => fetch(base + url, options);
const auth = token => ({ Authorization: "Bearer " + token });
const json = value => ({ "Content-Type": "application/json", ...value });

test("reset requests have identical generic responses for known and unknown accounts; email/code never returned", async t => {
  const sent = [];
  t.mock.method(prisma.user, "findUnique", async ({ where }) => where.email === "known@example.test" ? { ...user, email: where.email } : null);
  const tx = { $queryRawUnsafe: async () => [{ id: user.id }], passwordResetCode: { deleteMany: async () => ({ count: 0 }), create: async ({ data }) => { assert.match(data.code, /^[a-f0-9]{64}$/); } } };
  t.mock.method(prisma, "$transaction", async cb => cb(tx));
  t.mock.method(transporter, "sendMail", async mail => { sent.push(mail); });
  const bodies = [];
  for (const email of ["Known@Example.test", "unknown@example.test"]) {
    const res = await request("/api/password/request-reset", { method: "POST", headers: json(), body: JSON.stringify({ email }) });
    assert.equal(res.status, 200); bodies.push(await res.json());
  }
  await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(bodies[0], bodies[1]);
  assert.match(bodies[0].message, /^If an account exists/);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "known@example.test");
});

test("reset request email budget is normalized and enforced before account lookup", async t => {
  let reads = 0;
  t.mock.method(prisma.user, "findUnique", async () => { reads++; return null; });
  for (let i = 0; i < 4; i++) {
    const res = await request("/api/password/request-reset", { method: "POST", headers: json(), body: JSON.stringify({ email: i % 2 ? "LIMIT@example.test" : "limit@example.test" }) });
    assert.equal(res.status, i === 3 ? 429 : 200);
    if (i === 3) assert.ok(Number(res.headers.get("retry-after")) > 0);
  }
  await new Promise(r => setTimeout(r, 10)); assert.equal(reads, 3);
});

test("verification and reset share a five-attempt email budget", async t => {
  t.mock.method(prisma.user, "findUnique", async () => null);
  for (let i = 0; i < 6; i++) {
    const res = await request(i % 2 ? "/api/password/reset-password" : "/api/password/verify-code", {
      method: i % 2 ? "PUT" : "POST", headers: json(), body: JSON.stringify({ email: "attempt@example.test", code: "123456", newPassword: "ValidPass99!", confirmNewPassword: "ValidPass99!" }),
    });
    assert.equal(res.status, i === 5 ? 429 : 400);
  }
});

test("rate limits expire and fail closed when bounded storage is full", () => {
  let now = 0, passed = 0, status = 0;
  const limiter = createRateLimit({ limit: 1, windowMs: 1000, maxKeys: 1, now: () => now });
  const res = { setHeader() {}, status(code) { status = code; return this; }, json() {} };
  limiter({ ip: "one" }, res, () => passed++);
  limiter({ ip: "two" }, res, () => passed++);
  assert.equal(status, 429); assert.equal(passed, 1);
  now = 1001; limiter({ ip: "two" }, res, () => passed++); assert.equal(passed, 2);
});

test("expired/missing reset codes reject with the same result; digest lookup and expiry predicate required", async () => {
  const db = { user: { findUnique: async () => user }, passwordResetCode: { findFirst: async ({ where }) => {
    assert.equal(where.code, password.resetCodeDigest("123456")); assert.ok(where.expiresAt.gt instanceof Date); return null;
  } } };
  await assert.rejects(password.verifyResetCodeService(user.email, "123456", db), { message: "INVALID_CODE" });
  db.user.findUnique = async () => null;
  await assert.rejects(password.verifyResetCodeService(user.email, "123456", db), { message: "INVALID_CODE" });
});

test("JWT rejects wrong use, algorithm, missing expiry, malformed identity, and expiration", () => {
  const valid = pair();
  assert.equal(tokens.verifyAccessToken(valid.accessToken).userId, user.id);
  assert.throws(() => tokens.verifyAccessToken(valid.refreshToken));
  const claims = { userId: user.id, sid: "fixture", tokenUse: "access", pv: tokens.passwordVersion(user.password) };
  for (const token of [
    jwt.sign(claims, process.env.JWT_SECRET),
    jwt.sign(claims, process.env.JWT_SECRET, { algorithm: "HS384", expiresIn: "1m" }),
    jwt.sign({ ...claims, userId: "777" }, process.env.JWT_SECRET, { expiresIn: "1m" }),
    jwt.sign(claims, process.env.JWT_SECRET, { expiresIn: -1 }),
  ]) assert.throws(() => tokens.verifyAccessToken(token));
});

test("refresh is single use under concurrent requests and never returns the password hash", async t => {
  t.mock.method(prisma.user, "findUnique", async () => ({ ...user }));
  const original = pair();
  const results = await Promise.allSettled([refreshTokens(original.refreshToken), refreshTokens(original.refreshToken)]);
  assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
  const winner = results.find(r => r.status === "fulfilled").value;
  assert.equal(winner.user.password, undefined);
  assert.notEqual(winner.tokens.refreshToken, original.refreshToken);
});

test("password changes reject both existing access and refresh tokens", async t => {
  const original = pair();
  t.mock.method(prisma.user, "findUnique", async () => ({ ...user, password: "changed-hash" }));
  const res = await request("/api/auth/me", { headers: auth(original.accessToken) });
  assert.equal(res.status, 401); assert.equal((await res.json()).code, "SESSION_INVALID");
  await assert.rejects(refreshTokens(original.refreshToken), { message: "SESSION_INVALID" });
});

test("logout revokes the session in this process and clears cookie with matching attributes", async t => {
  t.mock.method(prisma.user, "findUnique", async () => ({ ...user }));
  const original = pair();
  const response = await request("/api/auth/logout", { method: "POST", headers: { Cookie: "refreshToken=" + original.refreshToken } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie"), /HttpOnly/i);
  assert.equal(refreshCookieOptions.path, clearRefreshCookieOptions.path);
  assert.equal(clearRefreshCookieOptions.maxAge, undefined);
  assert.equal((await request("/api/auth/me", { headers: auth(original.accessToken) })).status, 401);
  await assert.rejects(refreshTokens(original.refreshToken), { message: "SESSION_INVALID" });
});

test("database outages produce 503 rather than invalid-session 401", async t => {
  t.mock.method(prisma.user, "findUnique", async () => { throw new Error("synthetic database outage"); });
  const original = pair();
  assert.equal((await request("/api/auth/me", { headers: auth(original.accessToken) })).status, 503);
  assert.equal((await request("/api/auth/refresh", { method: "POST", headers: { Cookie: "refreshToken=" + original.refreshToken } })).status, 503);
});

test("disabled accounts and non-admin lifecycle callers are rejected before business operations", async t => {
  t.mock.method(prisma.user, "findUnique", async () => ({ ...user }));
  const original = pair();
  for (const [url, method] of [
    ["/api/staff/commerce-review", "GET"], ["/api/staff/orders/1/classify", "POST"],
    ["/api/staff/orders/1/retry-settlement", "POST"], ["/api/staff/orders/1/cancel-captured", "POST"],
    ["/api/staff/orders/1/return", "POST"],
  ]) assert.equal((await request(url, { method, headers: { ...auth(original.accessToken), ...json() }, ...(method === "POST" ? { body: "{}" } : {}) })).status, 403);
  t.mock.method(prisma.user, "findUnique", async () => ({ ...user, isActive: false }));
  assert.equal((await request("/api/auth/me", { headers: auth(original.accessToken) })).status, 403);
});

test("JSON, URL-encoded, and fallback bodies are bounded; malformed JSON returns safe errors", async () => {
  for (const contentType of ["application/json", "application/x-www-form-urlencoded", "text/plain"]) {
    const res = await request("/api/auth/login", { method: "POST", headers: { "Content-Type": contentType }, body: "x".repeat(1024 * 1024 + 1) });
    assert.equal(res.status, 413);
    assert.equal((await res.json()).success, false);
  }
  for (const contentType of ["application/json", "text/plain"]) {
    const res = await request("/api/auth/login", { method: "POST", headers: { "Content-Type": contentType }, body: "{invalid" });
    assert.equal(res.status, 400);
  }
  const callback = await request("/api/payments/vnpay/ipn?vnp_SecureHash=invalid");
  assert.equal(callback.status, 200);
  assert.equal((await callback.json()).RspCode, "97");
});

const png = () => {
  const crc = b => { let c = 0xffffffff; for (const n of b) { c ^= n; for (let i = 0; i < 8; i++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, bytes) => { const content = Buffer.concat([Buffer.from(type), bytes]), out = Buffer.alloc(bytes.length + 12); out.writeUInt32BE(bytes.length); content.copy(out, 4); out.writeUInt32BE(crc(content), out.length - 4); return out; };
  const header = Buffer.alloc(13); header.writeUInt32BE(1); header.writeUInt32BE(1, 4); header[8] = 8; header[9] = 6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk("IHDR", header), chunk("IDAT", deflateSync(Buffer.from([0,0,0,0,255]))), chunk("IEND", Buffer.alloc(0))]);
};

test("image validation accepts PNG and rejects spoofed MIME content, truncated data, trailing active content", () => {
  assert.equal(validateImageContent(png()).extension, ".png");
  for (const bytes of [Buffer.from('<svg onload="alert(1)"></svg>'), Buffer.from("<html>not-an-image</html>"), png().subarray(0, 30), Buffer.concat([png(), Buffer.from("<script>bad</script>")])])
    assert.throws(() => validateImageContent(bytes), { message: "INVALID_IMAGE_TYPE" });
});

test("uploads validate the complete batch before writing, bound size/count, generate safe paths, and enforce homepage role", async t => {
  t.mock.method(prisma.user, "findUnique", async () => ({ ...user, role: "ADMIN" }));
  const cwd = process.cwd();
  const temporaryRoot = path.resolve(tmpdir());
  const directory = await fs.mkdtemp(path.join(temporaryRoot, "nexstyle-upload-security-"));
  process.chdir(directory);
  t.mock.method(app.locals, "uploadDirectory", folder => path.join(directory, "uploads", folder));
  t.after(async () => {
    process.chdir(cwd);
    assert.equal(path.dirname(path.resolve(directory)), temporaryRoot);
    await fs.rm(directory, { recursive: true, force: true });
  });
  const token = pair().accessToken;
  const upload = async (files, folder = "products", multiple = true) => {
    const form = new FormData();
    for (const [filename, bytes] of files) form.append(multiple ? "images" : "image", new Blob([bytes], { type: "image/png" }), filename);
    return request("/api/uploads/" + (multiple ? "multiple/" : "single/") + folder, { method: "POST", headers: auth(token), body: form });
  };
  const res = await upload([["../safe.png", png()]], "products", false);
  assert.equal(res.status, 201); const body = await res.json();
  assert.match(body.imageUrl, /\/products\/[a-f0-9-]{36}\.png$/);
  const folder = path.join(directory, "uploads/products");
  assert.equal((await fs.readdir(folder)).length, 1);
  for (const files of [
    [["valid.png", png()], ["invalid.png", Buffer.from("<svg>unsafe</svg>")]],
    [["image.html", png()]], [["wrong.jpg", png()]], [["oversize.png", Buffer.alloc(5 * 1024 * 1024 + 1)]],
    Array.from({ length: 11 }, () => ["image.png", png()]),
  ]) assert.equal((await upload(files)).status, 400);
  assert.equal((await fs.readdir(folder)).length, 1);
  t.mock.method(prisma.user, "findUnique", async () => ({ ...user, role: "STAFF" }));
  assert.equal((await upload([["safe.png", png()]], "homepage", false)).status, 403);
});

test("CSV neutralizes formula prefixes and retains numeric values and ordinary text", () => {
  for (const value of ["=1+1", "+SUM(A1)", "-cmd", "@SUM(A1)", "  =1", "\ttext", "\r=cmd"])
    assert.equal(csvSafeValue(value), "'" + value);
  for (const value of ["ordinary text", "a,b", 'quote"value', 123, -12, null]) assert.equal(csvSafeValue(value), value);
});

test("successful verification leaves budget for the final reset", async () => {
  const { EventEmitter } = await import("node:events");
  const limiter = createRateLimit({ limit: 5, windowMs: 60000, skipSuccessful: true });
  let passed = 0;
  const response = status => {
    const res = new EventEmitter(); res.statusCode = status; res.setHeader = () => {};
    res.status = code => { res.statusCode = code; return res; }; res.json = () => res;
    return res;
  };
  for (let i = 0; i < 4; i++) { const res = response(400); limiter({ ip: "budget" }, res, () => passed++); res.emit("finish"); }
  for (let i = 0; i < 2; i++) { const res = response(200); limiter({ ip: "budget" }, res, () => passed++); res.emit("finish"); }
  assert.equal(passed, 6);
});

test("valid WEBP content is accepted independently of client MIME", () => {
  const webp = Buffer.from("UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA", "base64");
  assert.equal(validateImageContent(webp).extension, ".webp");
});

test("existing login roles receive usable password-bound tokens without password disclosure", async t => {
  const stored = await bcrypt.hash("LoginPass99!", 10);
  for (const role of ["CUSTOMER", "STAFF", "ADMIN"]) {
    t.mock.method(prisma.user, "findUnique", async () => ({ ...user, role, password: stored }));
    const response = await request("/api/auth/login", { method: "POST", headers: json(), body: JSON.stringify({ email: user.email, password: "LoginPass99!" }) });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.user.role, role); assert.equal(body.user.password, undefined);
    const decoded = tokens.verifyAccessToken(body.accessToken);
    assert.equal(decoded.role, role); assert.equal(tokens.passwordVersionMatches(decoded.pv, stored), true);
    assert.match(response.headers.get("set-cookie"), /HttpOnly/i);
    assert.match(response.headers.get("set-cookie"), /SameSite=Strict/i);
  }
});
test("registration returns password-bound tokens and keeps the customer role", async t => {
  let stored;
  t.mock.method(prisma.user, "findUnique", async () => null);
  prisma.user.create = async ({ data }) => { stored = data.password; assert.equal(data.role, "CUSTOMER"); return { id: user.id, name: data.name, email: data.email, role: data.role }; };
  t.after(() => { delete prisma.user.create; });
  const response = await request("/api/auth/register", { method: "POST", headers: json(), body: JSON.stringify({ name: "Fixture", email: "register@example.test", password: "RegisterPass99!", confirmPassword: "RegisterPass99!", role: "ADMIN" }) });
  assert.equal(response.status, 201);
  const body = await response.json();
  assert.equal(body.user.role, "CUSTOMER"); assert.equal(body.user.password, undefined);
  assert.equal(tokens.passwordVersionMatches(tokens.verifyAccessToken(body.accessToken).pv, stored), true);
});
