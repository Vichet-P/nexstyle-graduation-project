import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import express from "express";

test("inventory capability agrees with the existing stock update guard", async (t) => {
  const actors = new Map();
  let savedStock = 6;
  let stockWrites = 0;
  let grantReads = 0;
  let inventoryReads = 0;
  const size = () => ({ id: 19, productId: 8, size: "M", stock: savedStock, colorId: 1, color: { key: "unspecified" } });

  // Inject every Prisma delegate used by this router before the application imports it.
  globalThis.prisma = {
    $transaction: async (operation) => operation(globalThis.prisma),
    $queryRaw: async () => [{ id: 8 }],
    user: {
      findUnique: async ({ where }) => actors.get(where.id),
    },
    staffPermission: {
      findMany: async ({ where }) => {
        grantReads++;
        return actors.get(where.userId).grants.map((name) => ({ permission: { name } }));
      },
    },
    productSize: {
      findMany: async () => {
        inventoryReads++;
        return [{ ...size(), product: { name: "Fixture jacket" } }];
      },
      findUnique: async () => size(),
      aggregate: async () => ({ _sum: { stock: savedStock } }),
      update: async ({ where, data }) => {
        assert.deepEqual(where, { id: 19 });
        stockWrites++;
        savedStock = data.stock;
        return size();
      },
    },
    product: {
      update: async ({ where, data }) => {
        assert.deepEqual(where, { id: 8 });
        assert.deepEqual(data, { stock: savedStock });
      },
    },
    orderItem: {
      groupBy: async () => [],
    },
  };
  process.env.JWT_SECRET = randomUUID();

  const { default: router } = await import("../routes/productSize.routes.js");
  const { generateAccessToken, passwordVersion } = await import("../utils/jwt.js");
  const app = express();
  app.use(express.json());
  app.use("/product-sizes", router);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, "listening");
  const url = `http://127.0.0.1:${server.address().port}/product-sizes`;

  function addActor(role, grants) {
    const id = actors.size + 1;
    const actor = { id, role, grants, isActive: true, password: "fixture password version" };
    actors.set(id, actor);
    const token = generateAccessToken({ userId: id, sid: randomUUID(), pv: passwordVersion(actor.password) });
    return {
      actor,
      token,
      read: () => fetch(url, { headers: { Authorization: `Bearer ${token}` } }),
      update: (stock) => fetch(`${url}/19`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ stock }),
      }),
    };
  }

  for (const [label, role, grants, expected] of [
    ["VIEW only", "STAFF", ["VIEW_INVENTORY", "MANAGE_ORDERS"], false],
    ["MANAGE only", "STAFF", ["MANAGE_INVENTORY"], true],
    ["both", "STAFF", ["VIEW_INVENTORY", "MANAGE_INVENTORY"], true],
    ["neither", "STAFF", ["MANAGE_ORDERS"], null],
    ["Administrator", "ADMIN", [], true],
    ["Customer", "CUSTOMER", ["MANAGE_INVENTORY"], null],
  ]) {
    await t.test(label, async () => {
      const { read, update, token } = addActor(role, grants);
      const beforeGrants = grantReads;
      const beforeInventory = inventoryReads;
      const beforeWrites = stockWrites;
      const response = await read();
      const body = await response.json();
      assert.equal(response.status, expected === null ? 403 : 200);
      assert.equal(grantReads - beforeGrants, role === "STAFF" ? 1 : 0);
      if (expected === null) {
        assert.deepEqual(Object.keys(body).sort(), ["message", "success"]);
        assert.equal(inventoryReads, beforeInventory);
      } else {
        assert.deepEqual(Object.keys(body).sort(), ["canManageInventory", "inventory", "success"]);
        assert.equal(body.success, true);
        assert.equal(body.canManageInventory, expected);
        assert.equal(body.inventory[0].stock, savedStock);
        assert.equal(body.inventory[0].productName, "Fixture jacket");
        assert.equal(response.headers.get("cache-control"), "private, no-store");
      }

      if (role !== "ADMIN") {
        const tokens = { Authorization: `Bearer ${token}` };
        for (const method of ["POST", "DELETE"]) {
          const response = await fetch(`${url}/19`, { method, headers: tokens });
          assert.equal(response.status, 403);
          await response.json();
        }
      }

      const nextStock = savedStock + 1;
      const mutation = await update(nextStock);
      const result = await mutation.json();
      assert.equal(mutation.status, expected ? 200 : 403);
      assert.equal(stockWrites - beforeWrites, expected ? 1 : 0);
      if (expected) assert.deepEqual(result, { success: true, size: size() });
      else assert.equal(result.success, false);
    });
  }

  await t.test("revoked grants apply to the same authenticated session", async () => {
    const { actor, read, update } = addActor("STAFF", ["VIEW_INVENTORY", "MANAGE_INVENTORY"]);
    assert.equal((await (await read()).json()).canManageInventory, true);
    actor.grants = ["VIEW_INVENTORY"];
    const beforeWrites = stockWrites;
    const rejected = await update(2);
    assert.equal(rejected.status, 403);
    await rejected.json();
    assert.equal(stockWrites, beforeWrites);
    assert.equal((await (await read()).json()).canManageInventory, false);
    actor.grants = [];
    const denied = await read();
    assert.equal(denied.status, 403);
    assert.equal((await denied.json()).inventory, undefined);
  });

  await t.test("anonymous inventory reads have no capability or stock data", async () => {
    const response = await fetch(url);
    assert.equal(response.status, 401);
    const body = await response.json();
    assert.equal(body.canManageInventory, undefined);
    assert.equal(body.inventory, undefined);
  });
});
