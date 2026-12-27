# NexStyle E2E scaffold

This directory is a separate npm package using Playwright and TypeScript.
It contains 15 unfinished tests across authentication, cart, COD checkout,
and VNPay checkout. Every case uses `test.fixme`, so reports show **skipped**
tests, not passing checks. No application requests or payments run yet.

## Install and inspect

From the repository root:

```powershell
npm --prefix tests/e2e ci
npm --prefix tests/e2e run test:list
npm --prefix tests/e2e test
```

The current scaffold can be listed and run without starting the application
or downloading a browser because all cases are marked unfinished.
Before implementing and running browser tests, install Chromium:

```powershell
npm --prefix tests/e2e run install:browsers
```

## Start the application when implementing the tests

Run each server in its own terminal from the repository root:

```powershell
npm --prefix backend run dev:reset
```

```powershell
npm --prefix frontend run dev -- --port 5173 --strictPort
```

The frontend defaults to `http://localhost:5173` and calls the backend at
`http://localhost:5000/api`. The backend CORS configuration allows that frontend
origin. `E2E_BASE_URL` can override the browser URL for an environment whose
frontend API URL and backend CORS policy have also been configured.
Playwright does not start servers, regenerate Prisma, or migrate a database.

## Implementing the stubs

- Replace each `test.fixme` with `test` only after adding setup, actions, and
  meaningful assertions. Each test needs its own customer/cart/order state;
  tests must not depend on another test running first.
- Add fixtures for a dedicated test database: an active customer, products with
  known size stock and prices, and an active promotion. Clean up only records
  created by those fixtures. The runner uses one worker and no automatic retries
  while these tests involve shared inventory and order side effects.
- For access-token expiry, mock the first protected response as 401 and allow
  the actual refresh and retry requests through. A browser clock change alone
  does not change the backend JWT clock. This tests the client's refresh flow;
  a separate backend test is needed to validate actual token expiration.
- VNPay tests should emulate signed sandbox callbacks with a test-only secret.
  A browser network stub cannot emulate a server-to-server IPN. Send the signed
  callback to the test API and inspect actual resulting order, stock, and points
  state. These cases do not verify live payment processing.

Run `npm --prefix tests/e2e run test:ui` to use Playwright's interactive runner.
HTML reports are written to `tests/e2e/playwright-report`; failure artifacts go
to `tests/e2e/test-results`. Both are ignored by Git, as is `.auth` storage state.
