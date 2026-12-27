# NexStyle isolated commerce regression harness

The reusable harness exercises payment, order, inventory, promotions, rewards, cart preservation and lifecycle behavior on a separately owned MySQL server at 127.0.0.1:34306. Keep run.mjs, cases/ and support/ in their current locations.

## Safety

The harness rejects ambient application database URLs, verifies Prisma schema/client compatibility, and checks server PID/listener/datadir/UUID and scoped credentials. Cases use real transactions and independent Prisma clients. Do not weaken these checks.

Runtime evidence is private and ignored. [BASELINE.md](BASELINE.md) intentionally records the original pre-fix Step 1 results. Later evidence is listed in the [external archive locator](../../docs/development-evidence.md).

## Commands for a separately approved future run

Run from the repository root. Verify that the example identifier has never been used and port 34306 is free. Historical review001–review008 remain reserved even when their directories are archived.

~~~powershell
node backend/commerce-baseline/run.mjs preflight
node backend/commerce-baseline/run.mjs init --run review009 --port 34306
node backend/commerce-baseline/run.mjs verify-isolation --run review009
node backend/commerce-baseline/run.mjs baseline --run review009
node backend/commerce-baseline/run.mjs existing-db-tests --run review009
node backend/commerce-baseline/run.mjs regressions --run review009 --repeat 5
node backend/commerce-baseline/run.mjs payment-consistency --run review009 --repeat 5
node backend/commerce-baseline/run.mjs atomic-commerce --run review009 --repeat 5
node backend/commerce-baseline/run.mjs cart-preservation --run review009 --repeat 5
node backend/commerce-baseline/run.mjs lifecycle --run review009 --repeat 5
node backend/commerce-baseline/run.mjs report --run review009
node backend/commerce-baseline/run.mjs stop --run review009 --retain-data
~~~

Run only suites relevant to an actual change. --only accepts comma-separated three-digit case IDs. Concurrent cases support bounded repetitions. Failing assertions produce nonzero exits; retain evidence rather than changing expectations. Always generate the report and stop only the owned instance afterward. No reset/drop/delete cleanup command is provided.

## Interpretation and policies

PASS, DEFECT, POLICY_GAP, INFRASTRUCTURE_ERROR and DATABASE_EXECUTION_ERROR are distinct. Assertions inspect committed state. Scheduling errors and database aborts are not automatically business defects. Fixtures are synthetic; signed callbacks do not transfer money or contact VNPay.

Current policies reserve VNPay inventory for 15 minutes at checkout, finalize an existing reservation once, release eligible inventory/promotion allocations once, require verified resellable returns after shipment, and leave refunded-point handling manual. Unknown legacy allocations remain conservative.

## Retained runtime dependencies

support/preflight.mjs uses .runtime/tooling/ for temporary files. The running application inherited this configuration. Do not remove it while in use.

.runtime/review006/ and .runtime/visual-search-step6g-20261127/ remain because application logs are open there. Root baseline.json and preflight.json remain.

Historical database ownership files use absolute paths. Restore an archived run to its exact original location and reverify ownership before a separately approved replay. Do not execute old deployment scripts blindly from the archive.
