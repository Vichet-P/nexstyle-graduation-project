
import test from "node:test";
import assert from "node:assert/strict";
import app from "../app.js";

test("Malformed JSON returns safe HTTP 400", async (t) => {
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
    `http://127.0.0.1:${port}/__invalid_json_probe`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: '{"quantity":',
    }
  );

  assert.equal(response.status, 400);

  assert.match(
    response.headers.get("content-type") ?? "",
    /application\/json/i
  );

  const body = await response.json();

  assert.equal(body.success, false);

  // Internal stack traces should not be exposed.
  assert.doesNotMatch(
    JSON.stringify(body),
    /SyntaxError|node_modules|stack trace/i
  );
});
