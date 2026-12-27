# Step 1 observed baseline

Generated: 2026-11-17T10:27:39.047Z

Existing database-independent tests: 108 passed, 0 failed; 2 excluded.

Existing database-dependent tests: 2 passed, 0 failed.

Summary: {"INFRASTRUCTURE_ERROR":1,"PASS":8,"DEFECT":43,"POLICY_GAP":2}

Regression-only totals: {"DEFECT":43,"PASS":7,"POLICY_GAP":2}

Executed commands and setup corrections:

    node backend/commerce-baseline/run.mjs preflight
    node backend/commerce-baseline/run.mjs baseline
    node backend/commerce-baseline/run.mjs init --run review001 --port 34306
    node backend/commerce-baseline/run.mjs verify-isolation --run review001
    node backend/commerce-baseline/run.mjs verify-isolation --run review001
    node backend/commerce-baseline/run.mjs existing-db-tests --run review001
    node backend/commerce-baseline/run.mjs regressions --run review001 --repeat 5
    node backend/commerce-baseline/run.mjs report --run review001
    node backend/commerce-baseline/run.mjs stop --run review001 --retain-data
    node backend/commerce-baseline/run.mjs report --run review001

- The initial init command failed closed on PID_FILE_MISMATCH. Windows MySQL launched server child 11184 under owned monitor 31684. Both executable paths, parent relationship, exact private datadir/PID arguments and loopback listener were verified before permitting TCP authentication. Only the new harness was corrected. The same owned instance was retained.
- The first isolation attempt failed before creating a scenario database: the DDL guard incorrectly treated an ON DELETE foreign-key clause as a DELETE command. The allowlist now checks statement starts; the corrected isolation run passed. The earlier infrastructure result is retained in report history.
- The 52 commerce regression executions completed without infrastructure, scheduling, query, or control errors: 43 defect failures, 2 approved-policy gaps and 7 passing controls. There were 15 distinct failing defect scenarios; seven races each reproduced five times. Assertions were not weakened.
- The existing 108 database-independent tests passed unchanged, and both database-dependent permission tests passed using the isolated fixture database. No test assumption correction was needed for business assertions.
- All synthetic callbacks used an independent HMAC signer and a test secret. Payment capture here means authenticated synthetic provider-success input, not a live financial transaction.
- Post-shutdown read-only checks found no listener on port 34306 and neither owned PID (31684 / 11184). MYSQL80 remains Running. All 54 scenario databases plus the private ownership-control database are retained. Runtime files are ignored by Git.
- The pre-implementation snapshot and final hashes match for all 407 pre-existing files, including uncommitted source, test files, patches, archives, schema and generated client. All 14 new JavaScript modules passed node --check.
- Prisma and generated client both use 6.19.3. Current schema, generated schema and embedded client schema are equivalent; offline datamodel diff returned No difference detected. Only annotation order/whitespace differed. No regeneration, application migration, schema push or dependency installation was performed.

Owned MySQL:

~~~json
{
  "uuid": "49bd8ffc-e26b-11f1-8dae-00155d5b9a81",
  "datadir": "D:\\nexstyle-ecommerce\\backend\\commerce-baseline\\.runtime\\review001\\data\\",
  "port": 34306,
  "version": "8.0.44",
  "isolationLevel": "REPEATABLE-READ",
  "pid": 31684,
  "serverPid": 11184,
  "status": "stopped"
}
~~~

Preservation check:

~~~json
{
  "checked": 407,
  "changed": [],
  "added": [],
  "unchanged": true
}
~~~

| Case | Repetition | Result | Assertion |
|---|---:|---|---|
| 000 | 1 | INFRASTRUCTURE_ERROR | Harness isolation and real rollback |
| 000 | 1 | PASS | Harness isolation and real rollback |
| 010 | 1 | DEFECT | F1 VNPay cancellation conserves stock |
| 011 | 1 | DEFECT | F1 staff COD cancellation restores allocation |
| 012 | 1 | PASS | Control repeated customer COD cancellation restores once |
| 013 | 1 | POLICY_GAP | F1 unused promotion slot released on cancellation |
| 014 | 1 | PASS | Control shipped cancellation does not immediately restock |
| 020 | 1 | PASS | Control successful IPN and sequential replays |
| 021 | 1 | DEFECT | F2 simultaneous identical IPNs apply effects once |
| 021 | 2 | DEFECT | F2 simultaneous identical IPNs apply effects once |
| 021 | 3 | DEFECT | F2 simultaneous identical IPNs apply effects once |
| 021 | 4 | DEFECT | F2 simultaneous identical IPNs apply effects once |
| 021 | 5 | DEFECT | F2 simultaneous identical IPNs apply effects once |
| 022 | 1 | DEFECT | F2 stale failure cannot downgrade captured payment |
| 022 | 2 | DEFECT | F2 stale failure cannot downgrade captured payment |
| 022 | 3 | DEFECT | F2 stale failure cannot downgrade captured payment |
| 022 | 4 | DEFECT | F2 stale failure cannot downgrade captured payment |
| 022 | 5 | DEFECT | F2 stale failure cannot downgrade captured payment |
| 023 | 1 | DEFECT | F2 late successful callback preserves cancellation |
| 024 | 1 | DEFECT | F2 IPN and browser return apply effects once |
| 024 | 2 | DEFECT | F2 IPN and browser return apply effects once |
| 024 | 3 | DEFECT | F2 IPN and browser return apply effects once |
| 024 | 4 | DEFECT | F2 IPN and browser return apply effects once |
| 024 | 5 | DEFECT | F2 IPN and browser return apply effects once |
| 025 | 1 | PASS | Control invalid signature and amount have no effects |
| 030 | 1 | DEFECT | F3 final stock unit accepts one order |
| 030 | 2 | DEFECT | F3 final stock unit accepts one order |
| 030 | 3 | DEFECT | F3 final stock unit accepts one order |
| 030 | 4 | DEFECT | F3 final stock unit accepts one order |
| 030 | 5 | DEFECT | F3 final stock unit accepts one order |
| 031 | 1 | DEFECT | F3 final promotion slot cannot be oversubscribed |
| 031 | 2 | DEFECT | F3 final promotion slot cannot be oversubscribed |
| 031 | 3 | DEFECT | F3 final promotion slot cannot be oversubscribed |
| 031 | 4 | DEFECT | F3 final promotion slot cannot be oversubscribed |
| 031 | 5 | DEFECT | F3 final promotion slot cannot be oversubscribed |
| 032 | 1 | DEFECT | F3 simultaneous reward redemptions cannot overspend |
| 032 | 2 | DEFECT | F3 simultaneous reward redemptions cannot overspend |
| 032 | 3 | DEFECT | F3 simultaneous reward redemptions cannot overspend |
| 032 | 4 | DEFECT | F3 simultaneous reward redemptions cannot overspend |
| 032 | 5 | DEFECT | F3 simultaneous reward redemptions cannot overspend |
| 033 | 1 | PASS | Control rejected multi-item checkout leaves no effects |
| 034 | 1 | PASS | Control valid reward redemption creates one voucher |
| 040 | 1 | DEFECT | F4 captured payment persists when stock is unavailable |
| 041 | 1 | DEFECT | F4 successful payment has a durable receipt |
| 042 | 1 | POLICY_GAP | F4 VNPay checkout reserves inventory |
| 043 | 1 | DEFECT | F4 payment preserves later cart additions |
| 050 | 1 | DEFECT | F9 unpaid VNPay cannot enter fulfillment |
| 051 | 1 | PASS | Control normal COD lifecycle awards once |
| 052 | 1 | DEFECT | F9 concurrent COD completion awards once |
| 052 | 2 | DEFECT | F9 concurrent COD completion awards once |
| 052 | 3 | DEFECT | F9 concurrent COD completion awards once |
| 052 | 4 | DEFECT | F9 concurrent COD completion awards once |
| 052 | 5 | DEFECT | F9 concurrent COD completion awards once |
| 053 | 1 | DEFECT | Related staff notification rolls back with failed COD order |

Expected versus actual (first execution per distinct failed case/classification):

| Case | Classification | Expected | Actual | Assertion / setup error |
|---|---|---|---|---|
| 000 | INFRASTRUCTURE_ERROR |  |  | "UNSAFE_SCHEMA_DDL" |
| 010 | DEFECT | {"size":5,"product":5,"status":"CANCELLED"} | {"size":6,"product":6,"status":"CANCELLED"} | "Expected values to be strictly deep-equal:" |
| 011 | DEFECT | [5,5] | [4,4] | "Expected values to be strictly deep-equal:" |
| 013 | POLICY_GAP | 0 | 1 | "Expected values to be strictly equal:" |
| 021 | DEFECT | {"size":4,"product":4,"points":2,"purchases":1,"paidNotifications":2} | {"size":3,"product":3,"points":4,"purchases":2,"paidNotifications":4} | "Expected values to be strictly deep-equal:" |
| 022 | DEFECT | "PAID" | "FAILED" | "Expected values to be strictly equal:" |
| 023 | DEFECT | "CANCELLED" | "PREPARING" | "Expected values to be strictly equal:" |
| 024 | DEFECT | {"size":4,"product":4,"points":2,"purchases":1,"paidNotifications":2} | {"size":3,"product":3,"points":4,"purchases":2,"paidNotifications":4} | "Expected values to be strictly deep-equal:" |
| 030 | DEFECT | {"accepted":1,"orders":1,"size":0,"product":0} | {"accepted":2,"orders":2,"size":-1,"product":-1} | "Expected values to be strictly deep-equal:" |
| 031 | DEFECT | {"orders":1,"used":1} | {"orders":2,"used":2} | "Expected values to be strictly deep-equal:" |
| 032 | DEFECT | {"points":0,"redemptions":1,"vouchers":1} | {"points":-20,"redemptions":2,"vouchers":2} | "Expected values to be strictly deep-equal:" |
| 040 | DEFECT | 1 | 0 | "Expected values to be strictly equal:" |
| 041 | DEFECT | 1 | 0 | "Expected values to be strictly equal:" |
| 042 | POLICY_GAP | [4,4] | [5,5] | "Expected values to be strictly deep-equal:" |
| 043 | DEFECT | 1 | 0 | "Expected values to be strictly equal:" |
| 050 | DEFECT | {"status":"PENDING","payment":"PENDING"} | {"status":"COMPLETED","payment":"PENDING"} | "Expected values to be strictly deep-equal:" |
| 052 | DEFECT | {"points":2,"awards":1} | {"points":4,"awards":2} | "Expected values to be strictly deep-equal:" |
| 053 | DEFECT | {"orders":0,"stock":5,"notifications":0} | {"orders":0,"stock":5,"notifications":1} | "Expected values to be strictly deep-equal:" |

Detailed synthetic committed state, operation errors, independent session IDs and transaction traces: .runtime/review001/results.json.

Not executed: 15 unfinished browser E2E cases; expiry worker and 15-minute boundary/race; physical return receipt; refund/manual reward review; live VNPay processing; deployed database compatibility. No implementation entry points exist for the listed lifecycle capabilities.

Acceptance policies: VNPay reserves at checkout; expires after 15 minutes; releases unused promotion slots; shipped cancellation awaits return receipt; refunded points are handled manually. No automatic reversal/debt is proposed or tested.

Failure interpretation: DEFECT = persisted invariant violation; POLICY_GAP = missing approved behavior; INFRASTRUCTURE_ERROR = setup/scheduling failure; DATABASE_EXECUTION_ERROR = transaction/query abort; CONTROL_FAILURE requires investigation, not reclassification as a pass.

Recommended Step 2 priorities: guard payment/status transitions and persist receipts; condition stock/promotion/point writes; share allocation-aware cancellation; guard COD reward awards; bind notifications to transactions. Recommendations only; no production changes were made.
