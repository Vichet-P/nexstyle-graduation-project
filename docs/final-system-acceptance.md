# NexStyle final system acceptance

**Step 12A — release baseline, 21 December 2026**

**Decision — ready for the graduation demonstration, subject to the short operator preflight and authorization of any demo writes. Production deployment is not accepted.**

The graduation scope is a local fashion-commerce system with separate customer, administrator and staff workspaces, color/size inventory, product-specific size guides, COD and VNPay payment handling, promotions and rewards, text-only customer support, operational notifications, Vietnam-time reporting, a local CLIP image-search feature and deterministic personalized recommendations. Feature development is frozen for this baseline.

The release is the current working tree on main, based on commit cb2e2d4e41c22be31afe899a2594a30487aca740. It is an uncommitted local baseline. Before the documentation update, Git reported 143 modified tracked paths, 31 deleted tracked paths and 184 untracked status entries (directories may be collapsed). Preserve these changes. The commit alone cannot reproduce the current implementation. No commit, push, reset, migration, dependency installation or service restart was performed in Step 12A.

## 1. Acceptance history and methodology

| Scope | Total | Passed | Failed | Blocked |
| --- | ---: | ---: | ---: | ---: |
| Step 11B integrated functional acceptance, final resume in nexstyle_final_testing | 20 | 20 | 0 | 0 |
| Step 11C original-data read-only compatibility | 12 | 10 | 0 | 2 |

These figures were rechecked against the final machine-readable reports. The original Step 11B run and resume-11b1 reported 7 and 13 passes on the same 20 cases. Resume-11b2 supersedes both. The two Step 11C blocks were authenticated original Admin views and authenticated personalized recommendations. The results predate variant and size-guide deployment, support/RBAC changes, reporting and recommendation improvements. They establish the earlier acceptance baseline. There is no new comprehensive numerical acceptance total for the latest revision.

Evidence: [11A readiness](../backend/commerce-baseline/.runtime/final-testing-step11a-20261207/REPORT.md), [11B original](../backend/commerce-baseline/.runtime/final-integration-step11b-20261207/REPORT.md), [11B.1](../backend/commerce-baseline/.runtime/final-integration-step11b-20261207/resume-11b1/REPORT.md), [11B.2 final](../backend/commerce-baseline/.runtime/final-integration-step11b-20261207/resume-11b2/REPORT.md) and [20-case matrix](../backend/commerce-baseline/.runtime/final-integration-step11b-20261207/resume-11b2/test-results.json), [11C report](../backend/commerce-baseline/.runtime/real-data-validation-step11c-20261207/REPORT.md) and [12-case matrix](../backend/commerce-baseline/.runtime/real-data-validation-step11c-20261207/test-results.json).

| Method | What the evidence establishes |
| --- | --- |
| Unit and mocked route/integration tests | Validation, pricing, scoring, permission denial and asynchronous/error handling on controlled inputs. Storage mocks cannot establish MySQL concurrency guarantees. |
| Disposable MySQL integration and lifecycle tests | Schema migration, atomic stock and reward operations, variant allocations, payment idempotency, rollback, reservation expiry, return and cancellation behavior. Provider callbacks use synthetic, correctly signed payloads. |
| Intercepted Chrome tests | Actual rendered UI, responsive behavior, request contracts and failure handling using synthetic responses. They do not prove persistence. |
| Isolated real API and browser tests | Actual MySQL-backed requests, authentication and role flows using synthetic fixtures. Some benchmark browser runs use a synthetic login adapter with real API authorization. |
| Original environment read-only checks | Real catalog, timestamps, schema, public APIs, photographs and local AI resources. Step 11C used a read-only connection and allowlisted preview routes. Current checks use read-only transaction/query paths. |
| Manual UAT | The user exercised the original environment after the approved reset and successive deployments. Reported user actions are labeled as manual observations. They provide complementary evidence to isolated tests. |

Earlier commerce/payment and authentication materials are indexed in [testing.md](testing.md), [commerce harness](../backend/commerce-baseline/README.md), [development evidence locator](development-evidence.md) and [setup.md](setup.md). Private backups, session artifacts and historical fixtures remain local and must not be bundled for assessment.

## 2. Functional acceptance matrix

Status is scoped to the cited evidence. PASS denotes an executed check in that scope. MANUAL denotes a user-reported observation. PENDING denotes a final operator check still needed on the original environment. No historical result is counted a second time.

| Requirement / feature | Verified result and scope | Latest evidence / remaining action |
| --- | --- | --- |
| Registration, login, profile, authenticated route protection | Earlier integrated PASS. Step 9 auth screens checked in intercepted Chrome. Later permission and token-refresh checks passed in isolated APIs/browser. | [Auth UI](../backend/commerce-baseline/.runtime/auth-step9a8-20261205/verification.json), [RBAC](../backend/commerce-baseline/.runtime/staff-rbac-20261216/results-602.json). Normal local sign-ins PENDING for demo. |
| Storefront, homepage, categories, search, price and availability | Earlier integrated PASS. Manual UAT confirmed original catalog creation and accepted category navigation, homepage maximum six cards and gender inclusion correction. Current four public API GETs and frontend HTTP 200. | [11B matrix](../backend/commerce-baseline/.runtime/final-integration-step11b-20261207/resume-11b2/test-results.json). Men/Women include eligible Unisex products. No current full browser replay. |
| Product creation/edit, image validation and authenticated uploads | Manual original catalog uploads worked. File-specific validation and refresh retry were subsequently refined, with no live upload in Step 12A. | Current catalog has 45 readable image records. JPEG/PNG/WebP, 5 MB per image, at most 10 new images per upload. |
| Colors, sizes, exact variant stock, images and legacy size-only products | Approved disposable migration/lifecycle verification reported 15 MySQL and 25 focused backend passes. Admin/Staff and shopper color selection verified in isolated browser UAT. User accepted the allocation matrix, observing 50 total units distributed by four named colors with zero unassigned stock. | [Admin matrix Chrome](../backend/commerce-baseline/.runtime/uat-03-2g-2026-12-08T15-27-26-762Z/results.json), [customer variants UAT](../backend/commerce-baseline/.runtime/uat-03-2d-2026-12-08T09-42-30-152Z/), [color visibility UAT](../backend/commerce-baseline/.runtime/uat-03-2h-2026-12-08T16-08-18-123Z/). Current DB has variant migration applied. |
| Product-specific size guide | Optional product-level measurements and template/dialog implementation accepted, with disposable verification and subsequent approved migration. No invented measurements for legacy products. | [Size-guide UAT](../backend/commerce-baseline/.runtime/uat-03-3-2026-12-09T08-05-55-894Z/results.json). Current migration ledger confirms deployment. |
| Wishlist and cart, exact color/size lines and checkout | Step 11B PASS on legacy catalog. Later isolated variant tests verified distinct lines, exact stock and explicit reselection of unresolved legacy items. Manual customer created COD Order #32. | [Customer variant UAT](../backend/commerce-baseline/.runtime/uat-03-2d-2026-12-08T09-42-30-152Z/), [11B final](../backend/commerce-baseline/.runtime/final-integration-step11b-20261207/resume-11b2/REPORT.md). |
| COD checkout and fulfillment | Actual integrated acceptance PASS, with inventory committed once, historical prices, payment confirmation, cancellation restoration and eligible reward award. Later Admin/Staff fulfillment and explicit receipt confirmation passed intercepted Chrome and focused lifecycle regressions. | [Admin fulfillment](../backend/commerce-baseline/.runtime/admin-order-uat-2026-12-12T09-05-26-923Z/results.json), [latest commerce regressions](../backend/commerce-baseline/.runtime/recommendation-integrity-uat-mxx4fv4b/REPORT.md). Never confirm receipt without intended synthetic confirmation or actual receipt. |
| VNPay sandbox, pending/verified payment, IPN and return redirect | Implementation and prior synthetic signed callback, replay, expiry, reservation and return-route checks passed in isolated tests. Sandbox endpoints are configured. A current hosted provider round trip is unverified in available evidence. | [Commerce baseline](../backend/commerce-baseline/README.md), [payment notification verification](../backend/commerce-baseline/.runtime/admin-support-notifications-uat-20261215/REPORT.md), [business timing tests](../backend/commerce-baseline/.runtime/business-timezone-step10d-20261206/REPORT.md). COD primary, sandbox optional. |
| Promotions, rewards, voucher ownership | Step 11B integrated PASS for public and personal voucher use, owner-only checkout, points and one-time consumption. Configured enabled tiers authoritative. No fallback. Issued voucher terms preserved after tier changes. | [10C](../backend/commerce-baseline/.runtime/reward-tier-step10c-20261206/resume-audit.md), [10F](../backend/commerce-baseline/.runtime/reward-ownership-step10f-20261207/REPORT.md). |
| Customer/Admin/Staff support and notifications | Two-way text chat manually confirmed. Shared Admin inbox and feed passed API, disposable MySQL and intercepted browser tests, including order/support recipients, reply attribution and navigation. Attachments were subsequently disabled in active application flow, with additive schema retained. Text stabilization verified in disposable MySQL, browser and original read-only inspection. | [Admin support/alerts](../backend/commerce-baseline/.runtime/admin-support-notifications-uat-20261215/REPORT.md), [text-only regression](../backend/commerce-baseline/.runtime/stabilize-support-text-20261215/integration-502.json), [original read-only](../backend/commerce-baseline/.runtime/stabilize-support-text-20261215/original-read-only.json). Opening tickets or alerts can mark records read. |
| Individual/bulk notification read and counts | User observed order/support delivery and synchronized counts. The HTTP 400 mark-read contract was corrected to send JSON body {}, with intercepted Admin, Staff and Customer checks for 200, transient failure, repeated requests, bulk reads, navigation and refresh. | [Notification read regression](../backend/commerce-baseline/.runtime/notification-read-uat-20261216/after.json). Existing original notification reread requires user approval. |
| Staff permissions and schedule | User confirmed account management, permission revocation and schedule creation/update/deletion. Later RBAC verified no grants, each grant, all eight, denied direct routes/API calls, stock vs product boundary, reward admin boundary and auth refresh. | [RBAC cases](../backend/commerce-baseline/.runtime/staff-rbac-20261216/results-602.json), [schedule UI](../backend/commerce-baseline/.runtime/staff-schedule-step9c6-20261206/). |
| Staff Overview and Orders refresh/navigation | Dedicated completion timestamp and summary verified against MySQL including >50 orders, boundary and repeated completion. Subsequent UI regression checks retain successful snapshots on refresh, nonblocking errors and account-scoped navigation cache. User reported refresh fix accepted before raising navigation issue. | [Completion MySQL](../backend/commerce-baseline/.runtime/staff-completed-today-20261218/mysql-results.json), [browser](../backend/commerce-baseline/.runtime/staff-completed-today-20261218/browser-results.json), [overview refresh](../backend/commerce-baseline/.runtime/staff-overview-refresh-20261218/). Route-cache UAT was subsequently reported, no new route-navigation run in 12A. |
| Workspace responsive layout | Step 9 redesigns accepted. Later Staff Reports and Products/Promotions shared styling verified with responsive Chrome and dialogs. | [Reports UI](../backend/commerce-baseline/.runtime/staff-reports-ui-20261216/after.json), [catalog UI](../backend/commerce-baseline/.runtime/staff-catalog-style-20261218-mxt3ya4g/after.json). |
| Daily reporting, CSV/Excel | Actual MySQL + Chrome PASS with 1/7/30-day selection, date change, zero rows, five charts, stale-data handling, role/validation checks and both downloads. Existing Admin report presentation preserved. | [MySQL](../backend/commerce-baseline/.runtime/daily-report-20261218-mxt4s7ab/mysql.json), [browser/export](../backend/commerce-baseline/.runtime/daily-report-20261218-mxt4s7ab/browser-resume-results.json). No subsequent original authenticated report/export run. |
| Visual Search | Actual original rebuild and live Chrome PASS on known indexed and transformed examples. Quality limitations measured separately. Navigation persistence PASS in intercepted Chrome desktop/mobile. Current index and model verified read-only. | Section 6. |
| Personalized recommendations | Actual original public related endpoint measured and isolated authenticated scenarios tested. Signal integrity corrected and repeat-heavy evaluation rerun, with documented quality trade-off. Current original authenticated personalization remains PENDING. | Section 7. |

### Staff authority boundaries

| Permission | Authorized scope |
| --- | --- |
| MANAGE_ORDERS | Orders, valid fulfillment operations and completed-today summary, classified order alerts. |
| VIEW_INVENTORY | Product/variant inventory reads. |
| MANAGE_INVENTORY | Existing authorized inventory edits and applicable classified inventory visibility. |
| MANAGE_SUPPORT | Shared support tickets, text replies, eligible operational support alerts. |
| MANAGE_PRODUCTS | Staff catalog metadata, pricing, colors, photos and size guides. Stock writes require inventory authorization. Category administration remains Admin-only. |
| MANAGE_PROMOTIONS | Authorized public promotion management. Personal issued vouchers and reward tiers remain protected. |
| VIEW_REPORTS | Read-only reports and permitted exports. |
| VIEW_NOTIFICATIONS | Existing catalog entry. Personal notification feed remains scoped to owner and classified event permissions. This grant alone cannot reveal classified order/support/inventory content. |

Admins retain the established permission bypass for authorized management. Customer and Staff route checks are enforced on the backend independently of navigation visibility. Review the eight-grant and revocation tests before describing security coverage.

## 3. Security and integrity stabilization

| Step | Evidence and result |
| --- | --- |
| 10A | Scoped support notifications, list/count/read and recipient filtering passed mocked route tests and subsequent integrated acceptance. [Audit](../backend/commerce-baseline/.runtime/support-notification-security-step10a-20261206/audit.md). |
| 10B | Thirteen actual MySQL cases passed for atomic size/parent stock, rollback and concurrent stock/checkout/expiry locking. [Final run](../backend/commerce-baseline/.runtime/atomic-inventory-step10b-20261206/mysql-verification-final.txt). |
| 10C | Database-authoritative reward tiers and in-transaction tier locking passed the resumed MySQL run. Previous vouchers retain their original rules. [Audit](../backend/commerce-baseline/.runtime/reward-tier-step10c-20261206/resume-audit.md). |
| 10D | UTC+7 boundaries, schedule date semantics, precision, three-timezone browser exercises and reservation timing passed targeted checks. [Report](../backend/commerce-baseline/.runtime/business-timezone-step10d-20261206/REPORT.md). |
| 10E | Stock classification 0 out, 1–5 low, 6+ in, invalid unavailable. Product-level and variant-level scopes remain distinct. Six focused checks passed. [Report](../backend/commerce-baseline/.runtime/low-stock-step10e-20261207/REPORT.md). |
| 10F | Owner-only personal reward vouchers and transactional usage passed isolated backend/MySQL and subsequent live isolated acceptance. [Report](../backend/commerce-baseline/.runtime/reward-ownership-step10f-20261207/REPORT.md). |

Order state and payment state are separate. VNPay signing/provider verification controls payment receipt. COD payment uses explicit confirmation in the valid completion workflow. Fifteen-minute reservation duration remains absolute. Inventory writes target the exact variant, use product-first locking and preserve historical price/size/color snapshots. Unsupported historical allocations require manual review. Existing promotion use and reward deductions remain transactionally protected. Raw recommendation history and existing reporting semantics are preserved by the signal changes.

## 4. Current release environment, migration and configuration

Read-only verification on 21 December 2026 established local MySQL 8.0.44 on 127.0.0.1:3306, server UUID 8ba4b839-19b0-11ef-b036-005056c00001. The profile loader validated the intended host/name before any catalog read. No database mutations were performed by Step 12A.

| Database | Completed migrations | Pending / failed | Guard result |
| --- | ---: | --- | --- |
| ecommerce_recommendation | 33 | None / 0 | PASS |
| nexstyle_final_testing | 29 | Four / 0 | Refuses current startup |
| nexstyle_manual_testing | 29 | Four / 0 | Refuses current startup |

The four later migrations are 20261208000000_add_product_color_variants, 20261209000000_add_product_size_guide, 20261215000000_support_attachments and 20261218000000_add_order_completed_at. All four are applied to the original database. Support is text-only. The retained support attachment schema/table and migration are deliberately unused by the active messaging flow. completedAt is nullable and no historical timestamps were fabricated.

Raw migration-file checksum comparison identified four differences on original. Two match the recorded checksum after line-ending normalization (20260619090000_add_homepage_content and 20260619093000_add_homepage_content_scheduling). The two documented historical substantive checksum differences remain (20260616144032_add_category_image_url and 20260617013000_rename_manage_customers_to_manage_support). No ledger or migration file was changed. A read-only Prisma physical schema diff against the current datamodel returned code 2, identifying two retained historical archive tables (nexstyle_product_price_backup_20261102 and nexstyle_reward_save30k_backup_20261105) and a unique index-name difference on SupportAttachment.storageKey. No column or relation change was reported. Preserve the historical tables and index. Do not execute the suggested schema diff. Review drift before a future production migration.

Prisma validation succeeded. An offline semantic comparison between the current schema and installed generated-client schema returned no difference (formatting and attribute order differ in the text files). The current generated client includes ProductColor, sizeGuide, SupportAttachment and completedAt. No client generation was needed during this step.

### Dependency baseline

Node.js 22.17.0. The following are resolved versions from the current lockfiles. All 20 direct backend and 20 direct frontend installed dependency versions match their respective lockfiles. The production build confirmed Vite 8.0.16, and Prisma validation used the existing installation.

| Backend | Version | Frontend | Version |
| --- | --- | --- | --- |
| Express | 5.2.1 | React / React DOM | 19.2.7 |
| Prisma / @prisma/client | 6.19.3 | React Router / DOM | 7.17.0 |
| MySQL2 | 3.22.4 | Vite | 8.0.16 |
| bcrypt / jsonwebtoken | 6.0.0 / 9.0.3 | Axios | 1.17.0 |
| CORS / cookie-parser | 2.8.6 / 1.4.7 | Tailwind / Vite plugin | 4.3.1 |
| Multer / Sharp | 2.5.0 / 0.35.5 | Recharts | 3.8.1 |
| Transformers.js / ONNX Runtime Node | 4.3.0 / 1.30.0 | lucide-react / React Icons | 1.18.0 / 5.6.0 |
| ExcelJS / PDFKit | 4.4.0 / 0.18.0 | React Toastify | 11.1.0 |
| Nodemailer / Moment | 8.0.10 / 2.30.1 | ESLint / React plugin | 10.5.0 / 6.0.2 |

### Runtime and external integrations

| Component | Current observed state |
| --- | --- |
| MySQL | Listener PID 8128 on 3306. Original guard identity and ledger pass. |
| Backend | PID 34544, parent 30312, direct src/server.js, port 5000 bound to all IPv6 interfaces. Started 17:26:45 local time, after recommendation source changes at 17:18. Health and public reads return 200. Runtime process environment is not independently verified, so use a guarded restart before the demo with operator approval. The reservation worker starts in src/server.js and uses the same Prisma connection. |
| Frontend | Vite PID 24648, parent 36196, localhost:5173 HTTP 200. No duplicate app started. |
| ngrok | No active ngrok process or local 4040 listener observed. Preserve existing configuration/domain. |
| Storage | Configured original root backend, uploads under backend/uploads, index backend/.visual-search/catalog-index.json, pinned models backend/.visual-search/model. All current eligible photos and model hashes verified. |
| Email | Original .env has email credentials present and normal mode constructs Gmail SMTP transport. Guarded original local-integrations mode uses JSON-only transport. Actual SMTP delivery is not established by this acceptance evidence. |
| VNPay | Original .env has merchant/signing settings present, HTTPS sandbox.vnpaytest.vn payment endpoint and configured ngrok return/IPN paths. Local-integrations mode disables payment initiation. No payment requests were made in 12A. |

Required configuration keys (names only): DATABASE_URL, JWT_SECRET, JWT_REFRESH_SECRET, FRONTEND_URL, BACKEND_URL, PORT as applicable, NODE_ENV, NEXSTYLE_ENV and NEXSTYLE_STORAGE_ROOT. Guarded startup supplies the profile and storage path. Local browser API uses VITE_API_BASE_URL. Normal external integrations additionally use EMAIL_USER, EMAIL_PASS, VNP_TMNCODE, VNP_HASHSECRET, VNP_URL, VNP_RETURN_URL and VNP_IPN_URL (configured provider callback). Production CORS requires CORS_ALLOWED_ORIGINS, with explicit origins and credentials. Local dev allows the established localhost ports 5173 and 5174. Keep values in private environment files and local configuration.

### Essential current-revision checks, Step 12A

| Check | Result |
| --- | --- |
| Git branch/status, dependency locks, guard and storage code inspection | PASS, dirty working tree documented |
| Original identity, migration ledger and configured integration targets | PASS, historical checksum exceptions and physical diff recorded above |
| Alternate schema compatibility | BLOCKED by four missing migrations in each alternate DB, both preserved |
| Prisma validate and generated-client semantic schema comparison | PASS |
| GET /api/health, /api/products, /api/categories, /api/homepage-content on current backend | PASS, HTTP 200 each, no response PII retained |
| GET localhost:5173 | PASS, HTTP 200 |
| Original index, readable eligible photo fingerprints, model pins and lock state | PASS, 100% eligible coverage and no lock observed |
| Frontend production build using local Vite | PASS, exit 0, 2,563 modules, 5.29 s bundle phase. Fresh ignored output: backend/commerce-baseline/.runtime/step12a-release-build-20261221-183555 |
| Authenticated live original report/notification/checkout/recommendation replay | NOT TESTED in 12A. Saved isolated/manual evidence retained. |
| Hosted VNPay and actual SMTP round trip | NOT TESTED in 12A. |

The public smoke checked HTTP status, with no account sessions or business mutations. Earlier targeted regressions and build/lint logs were reused. No broad suite was repeated and no browser acceptance is being claimed from these HTTP probes. See [runbook](graduation-demo-checklist.md) for startup and shutdown.

### Repository distribution and exclusion review

Root .gitignore covers node_modules, .env and .env.* (except placeholder examples), build/dist/cache, logs, browser test artifacts, local session exports, backend/.visual-search, backend/.support-files, profile uploads and listed private archive/backup paths. The nested commerce-baseline ignore rules exclude .runtime. The 12A build output is ignored. No tracked non-example environment file was detected.

Existing tracked paths still require review before sharing. git ls-files found 18 tracked upload paths and four other flagged historical paths (a migration-backup SQL file, a review ZIP and two deleted-in-working-tree log paths). Product/category/homepage upload directories are not universally ignored. An ignore rule does not remove already tracked contents. Personal photos, raw DB dumps, tokens, customer exports, private support files, model/index binaries and runtime files must stay outside the graduation distribution unless explicitly reviewed and safe to share. Keep the private archive and backups separate, preserve the current working tree and arrange a separately approved sanitized release snapshot. No files were removed or ignore rules changed here.

## 5. Daily analytics and completion semantics

Staff Overview counts completed orders by recorded completedAt within the Vietnam business day. A SHIPPED → COMPLETED transition records the database clock atomically with status. The current-day paid revenue is the sum of PAID completed orders in that completion interval. Historical null completion dates are intentionally excluded. The dedicated route is GET /api/staff/overview/completion-summary (MANAGE_ORDERS).

Daily Reports uses GET /api/dashboard/daily with endDate, days=1/7/30 and optional format=csv/xlsx, protected by VIEW_REPORTS (Admin bypass). All windows are inclusive calendar dates in Asia/Ho_Chi_Minh, translated to UTC start-inclusive/end-exclusive instants. Revenue and paid order/unit counts use paidAt with current PAID status, created orders and new customers use createdAt, completion uses completedAt, cancellation uses the first recorded CANCELLED/EXPIRED lifecycle event. Fulfillment distribution is the current status of orders created within the selected range. Product performance uses saved item quantities and item prices for paid orders, which may differ from total revenue after discounts/shipping. Seven grouped SQL queries run in one repeatable-read transaction, with bounded daily rows and no paginated order scan. Dates with zero activity remain visible. Historical missing timestamps/events cannot be reconstructed reliably.

Evidence includes actual isolated MySQL, Chrome date selection/period switching, 15 JSON/CSV/XLSX role checks, three HTTP 400 validation checks and export data consistency, including Unicode and numeric VND cells. [Daily report evidence](../backend/commerce-baseline/.runtime/daily-report-20261218-mxt4s7ab/browser-resume-results.json), [CSV example](../backend/commerce-baseline/.runtime/daily-report-20261218-mxt4s7ab/daily-report-2026-12-12-2026-12-18.csv), [Excel example](../backend/commerce-baseline/.runtime/daily-report-20261218-mxt4s7ab/daily-report-2026-12-12-2026-12-18.xlsx).

## 6. Visual Search

### Architecture and algorithm

NexStyle uses a pinned pretrained Xenova/clip-vit-base-patch32 vision encoder at revision 6ef1ebc8b0766a7a8d11b146462c99cdf74dd22d, quantized q8, CLIPVisionModelWithProjection. ViT-B/32 processes 224 × 224 RGB images, 32 × 32 patches, 12 transformer layers, hidden dimension 768 and 12 attention heads. The projection outputs 512 features. Sharp verifies and decodes the actual image, applies EXIF orientation and RGB conversion. The pinned CLIP processor resizes, center-crops, rescales and normalizes channels using pretrained configuration. Transformers.js executes local ONNX Runtime Node on CPU in a separate worker. No remote model fetch, model training or fine-tuning is implemented.

~~~mermaid
flowchart LR
  A[Image upload] --> B[Signature and size checks]
  B --> C[Local CLIP image encoder]
  C --> D[512-dimensional normalized query]
  E[Catalog photos] --> F[Explicit index build]
  F --> G[JSON image embeddings]
  G --> H[Current stock and fingerprint filter]
  D --> I[Cosine comparison]
  H --> I
  I --> J[Maximum score per product]
  J --> K[Ranked storefront results]
~~~

Cosine(q, v) = (q · v) / (||q||₂ ||v||₂). Both embeddings are L2 normalized. Similarity is clamped to [-1, 1]. Each product receives the maximum matching-image score, with lower image ID on equal score. Products sort by decreasing similarity and then ascending ID. Default Top-K is 8, API permits 1–24. Scores are similarity values rather than calibrated probabilities. There is no minimum relevance threshold. Products must be active with positive parent and size stock and a current matching photo fingerprint. Rank complexity is O(Nd + P log P), where N is the eligible image count, d=512 and P is the distinct product count. Memory is O(Nd + P) plus model/image buffers. Current local-photo verification also reads/hashes B bytes, O(B). No ANN/vector DB is used. Added or changed images require explicit index refresh, and inactive/replaced photos are filtered against current records during search.

Source anchors: [VisualSearch.jsx](../frontend/src/pages/customer/VisualSearch.jsx), [visual-search.service.js](../backend/src/services/visual-search.service.js), [worker](../backend/src/utils/visual-embedding-worker.js), [cosine/rank](../backend/src/utils/visual-vectors.js), [index](../backend/src/services/catalog-index.service.js), [model config](../backend/src/config/visual-search.js).

### Coverage and original environment

The historical Step 11C low coverage and stale inference lock are superseded. The approved 21 December rebuild generated 44 embeddings, reused one identical fingerprint, indexed 45 photographs belonging to 12 products (zero skipped), took 8.326 s and preserved all 30 table digests, original photo fingerprints and model hashes. The original index is now populated. Current read-only reinspection showed a later build timestamp than that benchmark, with the same coverage.

| Current 12A observation | Value |
| --- | --- |
| Catalog products / eligible products | 13 / 11 |
| Total photographs / readable eligible photographs | 45 / 41 |
| Eligible indexed products / photos | 11 / 41 |
| Eligible product and photograph coverage | 100% / 100% |
| Total stored index products / images | 12 / 45 |
| Missing eligible entries, skipped records | 0 / 0 |
| Index bytes, build timestamp | 499,481 / 2026-12-21T09:34:47.669Z |
| Current index SHA-256 | 42e1d2fe56f889f5e839b29c01f12e7a249a046823439b2ea4e99aafc37fa3cb |
| Model vision ONNX | 89,117,001 bytes (84.99 MiB), SHA-256 583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299 |
| Integrity / locks | All three model pins match, catalog identity matches original, no build or inference lock observed |

The rebuilt-index live evidence used the then-current index and must retain its own recorded timestamp/hash. [Rebuild report](../backend/commerce-baseline/.runtime/visual-rebuild-uat-mxx2490l/REPORT.md), [live results](../backend/commerce-baseline/.runtime/visual-rebuild-uat-mxx2490l/live-rebuild-results.json), [prior backup and preservation evidence](../backend/commerce-baseline/.runtime/visual-rebuild-uat-mxx2490l/).

### Retrieval-quality measurements

| Query cohort | N | Top-1 | Top-5 | MRR |
| --- | ---: | ---: | ---: | ---: |
| Isolated populated-index exact photos | 11 | 100% | 100% | 1.0000 |
| Isolated transformed photos (crop, resize, compression) | 18 | 94.44% | 100% | 0.9722 |
| Different catalog photograph held out, identical SHA-256 removed | 11 | 27.27% | 45.45% | 0.4426 |
| Controlled different color, designated alternate only | 5 | 0% | 0% | 0.1112 |
| Controlled presentation changes | 3 | 0% | 0% | 0.0970 |
| Live original exact photos after rebuild | 3 | 100% | 100% | 1.0000 |
| Live original transformed photos | 3 | 66.67% | 100% | 0.8333 |
| Live alternate catalog photos (also indexed) | 2 | 100% | 100% | 1.0000 |

The live 28-crop query ranked a similar jeans product 29 first at 0.949303, with the expected product second. Two unrelated inputs still returned ranked products. The held-out tests are different catalog images, and no independent real-world accuracy dataset is available. Exact-photo results establish retrieval of known assets only. Unsupported AVIF, spoofed JPEG, oversized files and invalid limits were rejected in the prior audit. [Original architecture and benchmark](../backend/commerce-baseline/.runtime/visual-audit-uat-mxx1oxqw/REPORT.md).

### Runtime measurements (ms)

Hardware: AMD Ryzen 7 4800H, 8 cores / 16 threads, 7.42 GiB usable RAM. NVIDIA GTX 1650 Ti present, CPU provider used. Isolated 20-request populated-index measurements employed a verified catalog snapshot in place of live SQL. Live original search used the actual storefront and backend with the rebuilt index. All 11 live requests returned 200 (one cold, ten warm). First direct cold HTTP was 1883.66 ms, isolated cold model init 1553.76 ms.

| Measurement | N | Min | Mean | Median | Max | p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Isolated warm HTTP | 20 | 291.18 | 369.38 | 351.45 | 502.66 | 495.13 |
| Isolated preprocess | 20 | 24.62 | 31.53 | 27.47 | 58.90 | 49.04 |
| Isolated model inference | 20 | 48.18 | 57.71 | 55.41 | 93.54 | 67.69 |
| Isolated index load | 20 | 6.76 | 10.99 | 8.28 | 26.21 | 20.96 |
| Isolated ranking | 20 | 2.31 | 3.92 | 3.65 | 7.61 | 7.26 |
| Isolated catalog IO/hash | 20 | 180.06 | 232.49 | 217.90 | 359.35 | 323.70 |
| Live warm HTTP | 10 | 281.87 | 467.12 | 435.97 | 758.05 | 758.05 |
| Live warm browser | 10 | 355.46 | 574.66 | 533.14 | 891.89 | 891.89 |

Cold worker peak RSS 267.37 MiB, warm maximum 199.17 MiB in isolated measurement. These timings are device- and workload-specific. They are not load/capacity guarantees. [Stage times and retrieval tests](../backend/commerce-baseline/.runtime/visual-audit-uat-mxx1oxqw/REPORT.md), [live timings](../backend/commerce-baseline/.runtime/visual-rebuild-uat-mxx2490l/REPORT.md).

Visual Search navigation persistence was subsequently verified in intercepted Chrome on desktop (1440 px) and mobile (390 px). Selected photograph, eight results, scores/order and scroll position survived navigation/Back/Forward, with one original inference request. Replacement/removal, late response, account switch/logout and stale product availability were exercised. Tab memory is cleared at full reload. [Persistence results](../backend/commerce-baseline/.runtime/visual-search-persistence-mxx370hb/results.json).

## 7. Personalized Recommendation System

### Architecture and score formulas

A deterministic hybrid of weighted behavioral preferences and product-content/global-popularity signals. A related-product ranker uses source-product attributes, and cold start uses global popularity, rating, freshness and featured status. There is no collaborative filtering, trained recommender, user-neighbor model or use of CLIP embeddings.

~~~mermaid
flowchart LR
  A[Customer views, wishlist, cart] --> B[Raw behavior history]
  C[Eligible paid orders and saved items] --> D[Customer-only signal aggregation]
  B --> D
  D --> E[Daily deduplication and latest 150]
  E --> F[Weighted category, brand, gender, price profile]
  F --> G[Eligible available candidates]
  D --> H[Popularity and rating]
  H --> I[Deterministic scoring]
  G --> I
  I --> J[Rank and Top-K]
  E --> K[Cold start if fewer than 3 signals]
  K --> J
~~~

| Action | Base weight | Effective signal |
| --- | ---: | --- |
| VIEW | 1 | Latest event per customer/product/action/Vietnam day |
| CLICK | 2 | Accepted API event, no current storefront emitter found |
| CART | 4 | Successful cart addition, bounded by the daily grouping |
| WISHLIST | 5 | Successful wishlist addition, bounded by the daily grouping |
| PURCHASE | 10 | Once per eligible order/product from authoritative saved items |

Recency multiplier r(ageDays) = 1.5 for ≤7, 1.25 for ≤30, 1 for ≤90, 0.75 for ≤180 and 0.5 otherwise. Effective weight w_i = baseWeight × r. C, B and G are weighted sums for category, normalized brand and gender. Weighted mean base price μ = sum(w_i × price_i) / sum(w_i), rounded to two decimals. Price score Q = 8, 5 or 2 for relative distance |price − μ|/μ ≤15%, ≤30% or ≤50%, otherwise 0. Nonpositive prices/means score zero.

After the signal correction, global P = min(20, 2.5 × eligible order-product pairs + 1.5 × customer wishlist rows + 1.2 × customer cart rows + 0.8 × customer review rows + 0.2 × effective nonpurchase daily behavior groups). Rating R is 1.2 × average rating (average rounded to one decimal). Newness N = 4 (≤14 days), 3 (≤30), 1.5 (≤90) or 0. F = 1 for featured products, otherwise 0.

- Personalized S = C + 0.7B + 0.7G + Q + P + R + N + 3F.
- Cold start S₀ = P + R + N + 4F.
- Related Sᵣ = 16 × same-category indicator + 7 × same nonempty brand indicator + 6 × same nonempty gender indicator + Q(price, source price) + P + R + N + 2F.

The existing formulas and recency weights are preserved. Latest 150 effective signals determine preferences. At least three signals are needed for the primary personalized path. Candidates must be active, with parent and size stock >0. Personalized candidates exclude interacted IDs, select top three interests per attribute from newest bounded pools (up to 8K, backfill 4K), then score and sort descending. Cold start uses newest 4K, related uses bounded attribute/price matches. K is clamped to 1–24, personalized default 8, home 4, picks page 12 and related 4. Stable sort preserves candidate order for equal rounded scores, without an explicit ID tie-break. Profile construction O(H), ranking O(C log C + R) for H effective history rows ≤150, C candidate rows and R review rows. Database grouping and aggregate cost grows with raw customer history, order items and candidates. Batched queries avoid observed per-candidate N+1.

Sources: [recommendation.service.js](../backend/src/services/recommendation.service.js), [recommendation-signals.js](../backend/src/services/recommendation-signals.js), [behavior service](../backend/src/services/behavior.service.js), [recommendation routes](../backend/src/routes/recommendation.routes.js), [original design and verification](recommendation-system.md).

### Signal integrity correction and results

Original audit identified unpaid COD PURCHASE events, historical purchase duplication and unrestricted popularity counts. The revised predicate requires CUSTOMER role and PAID order, current PREPARING/SHIPPED/COMPLETED state (COD must be COMPLETED), inventory COMMITTED or LEGACY_UNKNOWN, no cancellation reason and no CANCELLED/EXPIRED/RETURN_CONFIRMED lifecycle event. One purchase per order/product, using paidAt or existing createdAt when historical paidAt is absent. Raw PURCHASE behavior is retained for reporting but excluded from recommendation scoring. Other events are grouped by customer, product, action and Vietnam calendar day before limiting history. Rating, review, cart and wishlist popularity are customer-only. Off-system refunds with no persisted event cannot be identified.

Actual disposable MySQL checks verified unpaid/failed/ineligible orders excluded, duplicate order lines and historical purchase events unable to multiply signals, cancellation removal, distinct-day preference and recent shifts, 600 repeated daily records unable to inflate the score and staff/admin activity excluded. Chrome exercised isolated authenticated personal recommendations, cold start, availability and account switch. 61 focused tests passed (including relevant payment/reporting), four real commerce regressions passed (152 expiry, 158 return, 020 replay, 051 COD reward). No migration or original DB write. [Integrity report](../backend/commerce-baseline/.runtime/recommendation-integrity-uat-mxx4fv4b/REPORT.md).

### Quality and measured accuracy trade-off

The original audit found **one independent active customer**, 13 products and 87 raw behavior rows (55 customer, 32 administrator, aggregate VIEW 56, WISHLIST 3, CART 16, PURCHASE 12). The real customer dataset is insufficient for representative recommendation accuracy measurement. No real-world accuracy percentage is available. Synthetic evaluation used five controlled profiles, two hypothetical unseen held-out labels per profile and 21 eligible products. All training inputs preceded the cutoff. Held-out labels were never inserted. The popularity baseline used the same training snapshot and excluded seen products. Metrics are truncated at K, MRR is reciprocal first-hit rank, NDCG uses binary relevance and coverage is the distinct recommended share of the 21-item pool.

| Method / version | Precision@K | Recall@K | Hit rate | MRR | NDCG@K | Coverage |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original hybrid @5 | 0.3600 | 0.9000 | 1.0000 | 0.5167 | 0.6304 | 0.4762 |
| Original popularity baseline @5 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.3333 |
| Post-integrity hybrid @5 | 0.0800 | 0.2000 | 0.2000 | 0.0667 | 0.1141 | 0.4762 |
| Original hybrid @10 | 0.2000 | 1.0000 | 1.0000 | 0.5167 | 0.6741 | 0.8571 |
| Original popularity baseline @10 | 0.1200 | 0.6000 | 0.8000 | 0.1152 | 0.2393 | 0.5714 |
| Post-integrity hybrid @10 | 0.1400 | 0.7000 | 0.8000 | 0.1452 | 0.3047 | 0.7619 |

The exact same repeat-heavy fixture was reused before and after. Four of five profiles fell below the three-effective-signal threshold when same-day repeats were collapsed. Their cold-start behavior reduced precision, recall and hit rate. The originally stronger scores were influenced by repeated same-day interactions. The integrity correction deliberately bounds those signals, at the cost of lower measured quality on this fixture. Separate distinct-day synthetic checks established meaningful personalization and adaptation. The original popularity baseline was measured before the change. There is no separately rerun post-integrity popularity baseline in the saved results.

### Runtime (ms)

| Measurement | N | Min | Mean | Median | Max | p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original public related warm HTTP | 20 | 8.334 | 9.994 | 9.414 | 14.456 | 12.730 |
| Isolated authenticated warm HTTP, pre-integrity | 20 | 11.408 | 19.744 | 18.511 | 30.689 | 29.810 |
| Same isolated fixture direct service before correction | 20 | 7.811 | 12.959 | 12.407 | 21.658 | 19.844 |
| Same isolated fixture direct service after correction | 20 | 12.088 | 14.937 | 14.709 | 18.746 | 18.744 |

The paired direct-service run used seven SQL queries per request in both versions, mean SQL time increased from 2.8 to 5.2 ms. Earlier authenticated API benchmark included authentication (eight selects, mean SQL 3.000 ms, p95 6.000 ms). The stage probe measured profile≈0.062 ms, candidate retrieval≈6.929 ms and ranking≈0.190 ms. First observed original related HTTP 115.80 ms, live browser page-to-related cards 1467.48 ms. Earlier isolated Chrome cold page-to-results 4526.88 ms includes Vite/page loading. There is no current original authenticated personalized timing. Same-fixture service measurements can be compared directly. HTTP and page latency include additional overhead.

Evidence: [original audit and baseline](../backend/commerce-baseline/.runtime/recommendation-audit-uat-mxx3o3iv/REPORT.md), [post-integrity paired benchmark](../backend/commerce-baseline/.runtime/recommendation-integrity-uat-mxx4fv4b/REPORT.md).

## 8. Limitations, risks and release decision

| Finding | Classification | Impact / response |
| --- | --- | --- |
| Current original app started directly, current full process environment unverified | Demo preflight gate | Use guarded startup with approval before any transactional rehearsal. No latest authenticated live acceptance claimed. |
| Both isolated test DBs four migrations behind | Demo environment constraint | Use the original catalog under the runbook safeguards. A fresh isolated copy requires separate approval, restoration/migration and resource verification. Do not start current writers against old schemas. |
| Hosted VNPay round trip and actual SMTP | Production gate, optional demo dependency | Local sandbox settings and synthetic callbacks exist. Use COD as primary. Validate hosted sandbox separately, mail disabled for COD demo. |
| Historical dependency audit | Production deployment blocker | Last Step 6G audit recorded zero critical and seven high-severity package entries, including request-facing body-parser 2.2.2 and Nodemailer 8.0.10, brace-expansion transitive export packages, deepmerge-ts/effect and Prisma configuration tooling metavulnerabilities. Dated audit; no fresh online audit or upgrade. Review exposure and remediate before public deployment. [Security audit](../backend/commerce-baseline/.runtime/visual-search-step6g-20261127/REPORT.md). |
| Historic seed credential risk, process-local session revocation | Production deployment blocker | Confirm rotation of any valid historical credential and durable revocation for multi-instance deployment. |
| Database history exceptions and distribution artifacts | Production deployment gate | Preserve migration checksum exceptions and archive tables. Review schema drift, private files and reproducibility before distribution/deployment. |
| Historical voucher ownership, unclassified historical GENERAL support alerts | Known limitation | Trust persisted mappings/structured metadata, preserve uncertain legacy records. Missing or ambiguous historical linkage cannot be guessed. |
| Historical parent/size discrepancies, products without size records | Known limitation | Step 11C findings are historical, prior to reset/migration. Do not carry their counts forward. No reconciliation or historical record cleanup in 12A. |
| Multi-request product editor save / stale absolute edits | Known limitation | Batch allocation uses atomic product-first lock and stale baseline checks. Product metadata/media/inventory remain separate requests, so confirm saved outcomes. Other absolute edits can still be stale. |
| Unused uploads, historical work-date/completion/cancellation ambiguity | Known limitation | Retain files and dates, no inferred historical measurements/timestamps. Report missing events accurately. |
| Support delivery reliability | Known limitation | Current support ticket and reply writers persist their corresponding in-app notifications in the same transaction (source rechecked in Step 12B). Text submissions do not use an idempotency key or durable outbox. Check conversation before retrying an uncertain send. Support attachments intentionally inactive. |
| Visual Search retrieval quality and maintenance | Known limitation / future improvement | Full current eligible coverage, but held-out/color metrics are limited and unrelated inputs still rank. Explicit index refresh for changed media. Scale IO/embedding search only after further evaluation. |
| Recommendation sparse history and measured trade-off | Known limitation / future improvement | Honest cold start and bounded signals. Collect opt-in independent chronological histories, reevaluate threshold and dedup calibration, study unseen item coverage and larger query load. Preserve current algorithm for graduation. |

There is no demonstrated critical graduation blocker in the verified public and AI resources. The remaining operator gates are normal sign-in and protected workspace smoke checks, a guarded startup, user approval before any original-data mutation and optional sandbox connectivity. The historical 20/20 and 10/12 results, later focused suites, actual live index measurements and current build/health checks support a **conditional local graduation-demo release**. Production requires a separate security/deployment assessment, sanitized reproducible package and external integration verification. Follow the [graduation demo runbook](graduation-demo-checklist.md).
