# NexStyle — final system testing

> **Historical environment notice (Step 12B).** This guide documents the earlier Step 8/11 final-testing environment. Step 12A verified the current original database at 33 applied migrations, while nexstyle_final_testing and nexstyle_manual_testing remain at 29. The current guard refuses both older schemas. Preserve their data and evidence. Use the [current setup](setup.md) and [graduation runbook](graduation-demo-checklist.md) for the latest baseline.

## Step 8B status

ACTIVE: guarded final-testing backend and frontend are running. Locally supplied passwords initialized the three synthetic accounts; the approved two-product catalog and six copied photographs are verified. Six new normalized 512-dimensional embeddings were generated in the testing-only index. One real image-search API request passed. Manual business workflows remain to be performed.

The original database is ecommerce_recommendation. The testing database is nexstyle_final_testing. Both are on verified local MySQL 8.0.44, 127.0.0.1:3306, server UUID 8ba4b839-19b0-11ef-b036-005056c00001. MYSQL80 must remain running; ngrok must remain disconnected.

The original 918-record backup was restore-verified in Step 8A:

- D:/nexstyle-db-backups/ecommerce_recommendation_pre_step8a_20261202074504239_126c429b.sql
- SHA-256: d13e41424c7fd9589c36b85ecf1fb774edaff93cef72ec4f698d694a328d9b76
- Step 8A evidence: backend/commerce-baseline/.runtime/final-testing-step8a-20261202/
- Step 8B snapshots and checks: backend/commerce-baseline/.runtime/final-testing-step8b-20261202/

All 29 existing migrations already applied to the testing DB. Do not rerun database creation, reset, seed old utilities, or edit historical migrations. The existing rewardoption_code_key / RewardOption_code_key naming-only difference remains intentionally unchanged.

## Guarded initialization

The initializer reads only private backend/.env.final-testing and validates the database UUID/name, scoped account, migration checksums, empty business tables, idle application and selected storage. It ignores inherited database URLs. A repeated initialization refuses existing accounts/catalog; it never resets their passwords. Database changes are transactional. Photo copies use exclusive creation; an interrupted copy is reused only if bytes match. No original photo is removed.

Initialization is COMPLETE. Do not rerun the seed for the active database. The following commands are retained for reproducibility; the initializer refuses a nonempty database and never resets existing passwords:

~~~powershell
Set-Location D:\nexstyle-ecommerce\backend
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts\initialize-final-testing.ps1
node scripts/final-testing.mjs inspect
node scripts/build-visual-index.mjs --environment=final-testing
node scripts/environment.mjs final-testing check
~~~

Passwords must be 12–72 UTF-8 bytes, distinct and newly chosen. Never reuse the former seed password or put credentials into chat, tracked files or command-line arguments. The user supplied the account passwords through the local PowerShell prompt. They were not displayed or recorded in the reports. No account passwords are written to .env.final-testing.

| Account | Role | Permissions |
|---|---|---|
| admin@nexstyle.test | ADMIN | Existing administrator authorization |
| orders@nexstyle.test | STAFF | MANAGE_ORDERS, VIEW_INVENTORY, MANAGE_INVENTORY |
| support@nexstyle.test | STAFF | MANAGE_SUPPORT |

Approved catalog mapping: backend/scripts/final-testing-catalog.proposed.json.

| Product | Category | Brand | Price VND | Sizes and stock | Total | Photos |
|---|---|---|---:|---|---:|---:|
| Graphic Sweater | Sweaters | Unspecified (null) | 350000 | S:4, M:4, L:4 | 12 | 3 |
| Graphic Off-Shoulder T-shirt | T-Shirts | Unspecified (null) | 180000 | S:4, M:4, L:4 | 12 | 3 |

Verified initialized counts: 3 users (1 ADMIN, 2 STAFF, 0 CUSTOMER), 2 categories, 2 products, 6 variants, 6 images, 7 permissions, 4 staff-permission assignments, 1 inactive homepage HERO draft and the 4 migration-provided reward options. No separate Brand or Settings table exists. Orders, receipts, carts, wishlists, reviews, behavior, redemptions, support, notifications, lifecycle events, reset codes and promotions must initially be empty.

## Storage and index boundaries

| Resource | Original | Final testing |
|---|---|---|
| Environment file | backend/.env (unchanged) | backend/.env.final-testing (private, ignored) |
| Uploads | backend/uploads | TEST_ROOT/uploads |
| Index | backend/.visual-search/catalog-index.json | TEST_ROOT/.visual-search/catalog-index.json |
| Build/inference locks | backend/.visual-search | TEST_ROOT/.visual-search |
| Worker temporary files | backend/.visual-search/tmp | TEST_ROOT/tmp |
| Model | backend/.visual-search/model | Same pinned files, local read-only use |

TEST_ROOT is backend/commerce-baseline/.runtime/final-testing-step8a-20261202/resources. Do not archive or remove this directory while final testing is active. Product/profile/category/homepage writes, serving and failure cleanup use this selected root. Link/junction ancestors are rejected. Product-image replacement changes only selected-database image rows; the application has no blanket deletion of historical photo files.

New indexes include database name and server UUID plus the unchanged versioned embedding pipeline. Search, admin refresh and CLI verify the database identity and reject mismatched index metadata. The preserved original legacy index is accepted only at its canonical original path against the verified original DB and matching current image associations. Its bytes are not rewritten. A testing index without catalog identity is rejected.

## Current running session

- Backend PID: 33500; guarded final-testing profile on http://localhost:5000.
- Frontend PID: 32284 on http://localhost:5173; API base http://localhost:5000/api.
- Admin: admin@nexstyle.test. Order staff: orders@nexstyle.test. Support staff: support@nexstyle.test. Use the passwords entered locally.
- Open a private browser window. Register synthetic customer accounts through the UI; none were preloaded.
- Homepage starts with an inactive draft; administrators may publish test content. Email delivery and VNPay initiation remain disabled in this environment.
- Testing index: 2 products, 6 images, 6 generated vectors, 0 reused original vectors, 0 skipped images; 67363 bytes.
- Live API search: Graphic Sweater first (cosine 1.0), Graphic Off-Shoulder T-shirt second (0.7388113268); 4603 ms end to end, including cold load. This is identical-image functional retrieval, not accuracy evaluation.

These instances were started in the background. Close testing browser tabs and allow at least 65 idle seconds after the last visual search, then stop only this recorded session:

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "D:\nexstyle-ecommerce\backend\commerce-baseline\.runtime\final-testing-step8b-20261202\activation-continued-001\stop-owned.ps1"
~~~

The stop helper verifies executable path, command line and process creation time before acting. It refuses reused PIDs or an active inference child/lock. MYSQL80, the testing database and uploaded files are retained. For later foreground starts, use Ctrl+C in the two launch terminals as documented below.

Activation evidence: backend/commerce-baseline/.runtime/final-testing-step8b-20261202/activation-continued-001/. Original preservation confirmed after startup: all918 original records and64 protected configuration/upload/model/index/dependency/migration files match.

## Start and stop

Use separate PowerShell terminals and close competing application processes first. The guarded backend refuses an occupied port, another backend/expiry worker, ngrok, mismatched storage/index or an incomplete migration ledger.

Testing backend:

~~~powershell
Set-Location D:\nexstyle-ecommerce\backend
node scripts/environment.mjs final-testing
~~~

Original backend (only after stopping testing):

~~~powershell
Set-Location D:\nexstyle-ecommerce\backend
node scripts/environment.mjs original
~~~

Frontend for either explicitly selected backend:

~~~powershell
Set-Location D:\nexstyle-ecommerce\frontend
$env:VITE_API_BASE_URL = "http://localhost:5000/api"
node node_modules/vite/bin/vite.js --host localhost --port 5173 --strictPort
~~~

Stop the foreground frontend and backend with Ctrl+C in their respective terminals. The guarded backend stops its inference child and reservation worker. Do not stop MYSQL80, kill unrelated Node processes or delete lock files while owners are alive. Never run both database environments simultaneously on the same ports. Never overwrite the original .env to switch environments.

~~~powershell
Invoke-RestMethod http://localhost:5000/api/health
~~~

Application: http://localhost:5173. Backend: http://localhost:5000. Health: http://localhost:5000/api/health. Open a fresh private browser window to avoid old-environment tokens. Authentication, orders and the expiry worker all use the one explicitly selected Prisma URL. The testing DB account has no original-DB privileges.

## Local external-service restrictions

Testing email uses Nodemailer JSON transport with no network delivery and no message logging. Email delivery and reset-code delivery remain manual setup tasks. VNPay initiation returns TEST_PAYMENT_DISABLED in final testing; existing payment settlement code is unchanged. No sandbox or real provider request is made. COD is available. Ngrok remains off. Do not fabricate callbacks, provider receipts or completed orders for dashboard data.

## Focused verification

~~~powershell
Set-Location D:\nexstyle-ecommerce
$env:NEXSTYLE_ISOLATION_CHECK = "1"
try { node --test backend/tests/final-testing-isolation.test.js }
finally { Remove-Item Env:\NEXSTYLE_ISOLATION_CHECK }
~~~

The opt-in test uses read-only DB identity/grant checks, synthetic vectors and temporary images in testing storage; it makes no application-record writes. Seven checks passed (six subtests plus their parent), plus one existing upload-validation test. This is not a repeat of previous commerce/security/AI suites.

## Structured manual system-testing checklist

The business workflows below remain manual checks; environment preparation is recorded separately. Record date, tester, synthetic record IDs, expected/actual outcome and PASS/FAIL/BLOCKED. Do not substitute previous regression passes for these live workflows.

| ID | Workflow | Actions and expected result | Status |
|---|---|---|---|
| ENV-01 | Environment gate | Verify DB UUID/name, separate uploads/index, migration status, ngrok off and original files unchanged; only then start the selected app and expiry worker | PASS: guarded activation |
| AUTH-01 | Accounts and roles | Use initialized accounts; log in/out as admin and both staff roles; verify protected pages and role denials | NOT RUN |
| AUTH-02 | Customer registration | Register two synthetic customers through UI with distinct credentials; refresh session, log out, check expired/invalid authentication and cross-user order/cart ownership | NOT RUN |
| AUTH-03 | Reset password | Generic request responses, invalid/expired codes; actual email delivery only after explicit SMTP setup | BLOCKED: SMTP |
| CAT-01 | Catalog | Use the approved two-product testing catalog; browse categories, search, sort, filters, details and size availability | READY; browser workflow NOT RUN |
| REC-01 | Recommendations | Observe genuine cold start; use customers' actual view/cart/wishlist activity to form different histories; check active/available results, card links and prices | NOT RUN |
| VIS-01 | Visual search | Refresh the testing-only index; upload approved clothing image; inspect ranked cards, clear/replace/error states; distinguish exact-photo checks from independent-image retrieval | API PASS; browser workflow NOT RUN |
| CART-01 | Wishlist and cart | Add/remove wishlist items; add two variants, adjust quantities, remove items; verify persistence and ownership | NOT RUN |
| PROMO-01 | Promotions | Create a clearly synthetic code via admin UI; verify valid/invalid/minimum/usage-limit behavior; a failed checkout must not consume capacity | NOT RUN |
| COD-01 | COD checkout | Validate required contact/delivery/size fields, create a real test COD order; verify totals, immutable order lines, cart transfer and allocated parent/size stock | NOT RUN |
| PAY-01 | VNPay pending | With approved sandbox configuration, create an unpaid order; verify 15-minute reservation, retry deadline, transferred cart and preserved later additions | BLOCKED: local provider initiation disabled |
| PAY-02 | VNPay provider flow | Sandbox initiation/return/IPN only after merchant approval and separate tunnel authorization; never fabricate successful browser payments or charge real money | BLOCKED: merchant approval |
| EXP-01 | Reservation expiry | Let a genuine test unpaid reservation pass its stored deadline; verify cancellation/release once and promotion release; repeat scan must not change stock again | NOT RUN |
| CAN-01 | Cancellation/returns | Cancel eligible unshipped COD/VNPay orders; verify allocation release once. Shipped cancellation must await authorized resellable return confirmation | NOT RUN |
| STAFF-01 | Fulfillment | Order staff searches/details; COD progresses through valid states to completion; unpaid VNPay fulfillment is rejected; support-only staff cannot alter orders or access admin reconciliation | NOT RUN |
| STOCK-01 | Inventory | After each order/cancel/return, compare each Product.stock with sum(ProductSize.stock); no negatives, no second deduction on VNPay settlement | NOT RUN |
| REVIEW-01 | Reviews | Complete a test purchase normally, submit/edit permitted review; verify eligibility and cross-user restrictions | NOT RUN |
| REWARD-01 | Points | Earn points only through legitimate completed/captured workflows, verify once-only award, redeem an available option, use resulting voucher; no fabricated point grants or automatic refunded-point reversal | NOT RUN |
| ADMIN-01 | Product management | Create/edit/deactivate a synthetic testing product, manage variants/photos; confirm originals cannot be replaced/deleted and unavailable items leave recommendations/search | NOT RUN |
| ADMIN-02 | Orders/reconciliation | Inspect test orders, permissions, verified receipts when available; no fake callbacks, legacy classification or refund automation against real records | NOT RUN |
| INDEX-01 | Index management | Admin status/refresh, single active refresh, new/replaced/removed test images, unchanged-vector reuse and failure preserving testing index; original index hash unchanged | NOT RUN |
| SUPPORT-01 | Notifications/support | Customer opens test ticket; permitted staff replies; verify recipient ownership, unread state and order notifications | NOT RUN |
| HOME-01 | Homepage | Publish the prepared draft only after approving its photos; verify correct links/images on desktop/mobile without invented sales claims | NOT RUN |
| END-01 | Closeout | Capture actual results; stop only owned app processes, retain test evidence, compare original baseline hashes/counts and current model/index/photos | NOT RUN |

## Recovery

Keep both databases and all original uploads/index/model intact. If a guard rejects startup, fix the explicit profile or report the discrepancy; do not bypass it with a raw DATABASE_URL override. If initialization fails, inspect private evidence before retrying; never reset nonempty tables. Do not reuse a testing index in the original environment.

To return to the original environment, stop the testing terminals, keep ngrok disconnected, run the original guard and restart the frontend in a fresh browser context. The original .env, index and photographs were preserved. Source recovery snapshots reside in the Step 8B evidence directory; restore only a deliberately selected affected file, not unrelated earlier work.

Manual verification is still required for customer, staff and administrator workflows. Two products support functional visual-search demonstration, not a broad retrieval-quality claim. No historical customer or transaction data is copied.
