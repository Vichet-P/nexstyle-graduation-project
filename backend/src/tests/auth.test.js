import test from "node:test";
import assert from "node:assert/strict";
import app from "../app.js";

test("GET /api/orders/my-orders requires authentication", async (t) => {
  const server = app.listen(0);

  t.after(() => new Promise((resolve, reject) => {
    server.close((error) =>
      error ? reject(error) : resolve()
    );
  }));

  await new Promise((resolve) => {
    server.once("listening", resolve);
  });

  const { port } = server.address();

  const response = await fetch(
    `http://127.0.0.1:${port}/api/orders/my-orders`
  );

  assert.equal(response.status, 401);
});


test("GET /api/staff/orders requires authentication", async (t) => {
  const server = app.listen(0);

  t.after(() => new Promise((resolve, reject) => {
    server.close((error) =>
      error ? reject(error) : resolve()
    );
  }));

  await new Promise((resolve) => {
    server.once("listening", resolve);
  });

  const { port } = server.address();

  const response = await fetch(
    `http://127.0.0.1:${port}/api/staff/orders`
  );

  assert.equal(response.status, 401);

  const body = await response.json();
  assert.equal(body.success, false);
});
