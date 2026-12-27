
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";

import app from "../app.js"

test("GET /api/health returns 200", async () => {
  const server = createServer(app);

  await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  try {
    const { port } = server.address();

    const response = await fetch(
      `http://127.0.0.1:${port}/api/health`
    );

    assert.equal(response.status, 200);

    const body = await response.json();

    assert.deepEqual(body, {
      success: true,
      service: "nexstyle-backend",
      status: "ok",
    });
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }
});