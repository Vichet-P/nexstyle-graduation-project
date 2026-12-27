import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import axios from "axios";
const values = new Map();
globalThis.localStorage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, String(v)), removeItem: k => values.delete(k) };
globalThis.window = new EventTarget();
let handler;
axios.defaults.adapter = config => handler(config);
const { default: client, refreshSession, clearSession } = await import("../src/api/axiosClient.js");
const { csvCell } = await import("../src/utils/csv.js");
const ok = (config, data = {}) => ({ config, status: 200, statusText: "OK", headers: {}, data });
const fail = (config, status, code) => Promise.reject(new axios.AxiosError("Fixture", "ERR_BAD_RESPONSE", config, null, { status, data: { code }, config }));
beforeEach(() => { clearSession(); values.clear(); localStorage.setItem("accessToken", "old"); localStorage.setItem("user", '{"id":1}'); });

test("concurrent expired requests and explicit refresh share one refresh", async () => {
  let refreshes = 0, successes = 0;
  handler = async config => {
    if (config.url === "/auth/refresh") { refreshes++; await new Promise(r => setTimeout(r, 20)); return ok(config, { accessToken: "new" }); }
    if (config.headers.Authorization === "Bearer old") return fail(config, 401, "ACCESS_TOKEN_EXPIRED");
    successes++; return ok(config);
  };
  await Promise.all([client.get("/one"), client.get("/two"), refreshSession()]);
  assert.equal(refreshes, 1); assert.equal(successes, 2);
});
test("retry is bounded even if the renewed access token is rejected", async () => {
  let refreshes = 0;
  handler = config => config.url === "/auth/refresh" ? (refreshes++, Promise.resolve(ok(config, { accessToken: "new" }))) : fail(config, 401, "ACCESS_TOKEN_EXPIRED");
  await assert.rejects(client.get("/never")); assert.equal(refreshes, 1);
});
test("invalid authentication, permission errors, login failures and config-less errors never refresh", async () => {
  let refreshes = 0;
  for (const [status, code, url] of [[401, "INVALID_TOKEN", "/orders"], [403, null, "/staff"], [401, null, "/auth/login"]]) {
    handler = config => { if (config.url === "/auth/refresh") refreshes++; return fail(config, status, code); };
    await assert.rejects(client.get(url));
  }
  handler = () => Promise.reject(new Error("network"));
  await assert.rejects(client.get("/network"));
  assert.equal(refreshes, 0);
});
test("refresh network/server failures retain local session; invalid refresh clears it", async () => {
  handler = config => config.url === "/auth/refresh" ? fail(config, 503) : fail(config, 401, "ACCESS_TOKEN_EXPIRED");
  await assert.rejects(client.get("/one")); assert.equal(localStorage.getItem("accessToken"), "old");
  handler = config => fail(config, 401);
  await assert.rejects(refreshSession()); assert.equal(localStorage.getItem("accessToken"), null); assert.equal(localStorage.getItem("user"), null);
});
test("logout during refresh cannot recreate the local session", async () => {
  let release;
  handler = config => new Promise(resolve => { release = () => resolve(ok(config, { accessToken: "late" })); });
  const pending = refreshSession();
  await new Promise(r => setTimeout(r, 0)); clearSession(); release();
  await assert.rejects(pending, /Session changed/);
  assert.equal(localStorage.getItem("accessToken"), null);
});
test("late expired response reuses the already renewed token without another refresh", async () => {
  let refreshes = 0;
  handler = async config => {
    if (config.url === "/auth/refresh") { refreshes++; return ok(config, { accessToken: "new" }); }
    if (config.headers.Authorization === "Bearer old") {
      localStorage.setItem("accessToken", "new");
      return fail(config, 401, "ACCESS_TOKEN_EXPIRED");
    }
    return ok(config);
  };
  await client.get("/late"); assert.equal(refreshes, 0);
});
test("frontend CSV quoting and formula neutralization preserve cell boundaries", () => {
  assert.equal(csvCell('=SUM(1,2)'), '"' + "'=SUM(1,2)" + '"');
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  assert.equal(csvCell(-12), '"-12"');
  assert.equal(csvCell("\t=1"), '"' + "'\t=1" + '"');
});
