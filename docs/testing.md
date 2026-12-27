# Focused verification and database isolation

## Test locations

- backend/src/tests/ and backend/tests/: intentionally retained; the baseline runner discovers both.
- backend/commerce-baseline/: real MySQL transactions, independent connections and deterministic scheduling.
- frontend/tests/: focused security and recommendation tests.
- tests/e2e/: installed Playwright tooling and 15 unfinished scaffold cases. Skipped scaffolds are not passing workflows.

Historical executed browser journeys are documented separately in [development evidence](development-evidence.md).

## Database-independent tests

Never use an inherited application DATABASE_URL. The harness cleanEnv() blocks ambient database URLs. From the backend directory, a focused upload-test command is:

~~~powershell
$script = @'
import { spawnSync } from "node:child_process";
import { cleanEnv } from "./commerce-baseline/support/preflight.mjs";
const result = spawnSync(process.execPath, ["--test", "--test-name-pattern=^uploads validate", "tests/security.test.js"], { env: cleanEnv(), stdio: "inherit" });
process.exit(result.status ?? 1);
'@
$script | node --input-type=module
~~~

The upload test creates a unique temporary directory, restores its working directory and removes only its own temporary files. It no longer depends on archived Step 3 evidence.

## Real database tests

Use only the harness-owned MySQL instance on 127.0.0.1:34306, a never-used run identifier and fresh scoped databases. Keep process/datadir/UUID and credential verification active. Archiving a run does not make its identifier reusable; review001 through review008 remain reserved historical identifiers.

Read the [harness instructions](../backend/commerce-baseline/README.md) first. Initialization, fixtures and regressions write only explicitly isolated databases. Never point tests at the existing application database, apply application migrations or delete prior evidence.

## Frontend and browser checks

From frontend, run targeted ESLint on changed files and one npm run build when source changes justify it. Existing focused tests run through node --test from that package.

The installed browser tooling is tests/e2e/node_modules/playwright. Use fresh contexts and verified localhost targets. Browsing may create VIEW events, and staff pages may update support state: navigation is not automatically read-only. Intercept application writes or use an explicitly isolated synthetic environment. Do not bypass authorization or extract private account credentials.

## Evidence interpretation

Separate browser interaction, API checks, source inspection, synthetic UI responses and real isolated database verification. Historical passes do not certify every subsequent edit. Neither passing software tests nor cosine similarity measures recommendation accuracy.

Preserve failed attempts and recovery evidence alongside successful results. Private runtime folders and archived database/configuration material must not be published.
