# NexStyle graduation demonstration checklist

**Step 12A — 21 December 2026 | 10–15 minute presentation**

The current local original catalog is the recommended demo source. Step 12A verified its 33-migration ledger, generated Prisma schema compatibility, public APIs, model checksums and populated image index. The previous Step 11B 20/20 acceptance used an older schema in nexstyle_final_testing. Both nexstyle_final_testing and nexstyle_manual_testing currently have 29 migrations and the latest guard refuses them. Preserve both. Do not use them to start the current application, copy credentials, reset, migrate or seed without separate approval.

Read the [final acceptance report](final-system-acceptance.md) for testing scope, current checks, benchmark values, security and historical limitations.

## Before presentation

- [ ] Arrange explicit operator approval for any original-data demonstration writes, including account login/token persistence, behavior tracking, carts, orders, fulfillment, reward redemption, ticket opening/replies and notification read actions. Use a designated synthetic customer and contact/delivery information. Never show real customer contact data. No actual delivery or financial receipt is intended.
- [ ] If writes are not approved, present anonymous storefront and Visual Search, read-only evidence and screenshots for protected/mutating workflows. For strict original-database read-only protection, retain the Step 11C separate read-only-preview approach with a database-enforced read-only session, allowlisted endpoints and no workers. The normal application starts a reservation worker. Anonymous GETs avoid customer behavior writes, but ordinary application startup and authenticated navigation are not a read-only enforcement mechanism.
- [ ] Confirm legitimate Admin and staff credentials are available locally. Do not paste credentials into source, commands, slides or evidence. Sign in privately. Use separate browser profiles or incognito windows for Customer/Admin/Staff, keeping the same customer session for checkout/payment return.
- [ ] Select one available product with a configured color/size and, if available, a saved size guide. The original catalog has 13 products, 11 eligible, 45 photo records. Verify stock before ordering. Existing Flannel Shirt (#33) is a useful color-variant example, with current choices to be checked by the operator.
- [ ] Prepare a known indexed photograph and an independent garment photo (your own photo, consented and free of personal details, JPG/PNG/WebP under 5 MB). The independent photo is an exploratory example. It may return visually similar clothing rather than the exact product.
- [ ] Choose one payment workflow: COD primary or approved VNPay sandbox alternative. Do not create an additional order merely to show both. Pre-stage a suitable existing synthetic order or screenshot as the fallback.
- [ ] Keep the [saved report CSV](../backend/commerce-baseline/.runtime/daily-report-20261218-mxt4s7ab/daily-report-2026-12-12-2026-12-18.csv) and [Excel workbook](../backend/commerce-baseline/.runtime/daily-report-20261218-mxt4s7ab/daily-report-2026-12-12-2026-12-18.xlsx) ready in a local folder, along with the image-search and recommendation screenshots linked below.

## Startup and shutdown

Current inspection found MySQL PID 8128 on 3306, direct backend PID 34544 on 5000 and Vite PID 24648 on 5173. These are observations, not persistent identifiers. No ngrok listener/process was observed. Step 12A left all services running. Use the following guarded sequence for the presentation only after the user agrees to restart and, where appropriate, activate the original write-capable runtime.

1. Keep the existing MYSQL80 service and all databases running. Check local listeners with the commands below. Stop only known app/tunnel terminals you own, using their normal Ctrl+C. If a process belongs to a different environment or its ownership is uncertain, leave it running and resolve the conflict with its owner. Do not launch duplicates.
2. Keep ngrok disconnected for guard startup. The guard refuses an occupied port, other backend/expiry worker, active ngrok, incorrect DB identity, mismatched migrations/storage or incompatible index.
3. Start the backend in one PowerShell terminal using the selected integration mode, then the frontend in another. Use port 5173 for successful VNPay return redirects. Local CORS also supports 5174, but the known return route redirects to 5173.
4. Check health and catalog, then do the short authenticated smoke (only with approval). Sign in again after local-integration startup because it generates fresh local session secrets.

~~~powershell
# Check listeners, without stopping anything.
Get-NetTCPConnection -State Listen |
  Where-Object LocalPort -In 3306,5000,5173,5174,4040 |
  Select-Object LocalAddress,LocalPort,OwningProcess
Get-Service MYSQL80
Get-Process ngrok -ErrorAction SilentlyContinue
~~~

### Recommended COD-only, local integration mode

Use this for the original catalog and authorized synthetic COD rehearsal. This mode disables real mail and external VNPay initiation, binds the backend to 127.0.0.1 and enables ordinary local commerce writes. The reservation worker uses the verified original database. JSON-only mail transport cannot deliver a real reset email. Sign-ins must already be available.

**Backend terminal**

~~~powershell
Set-Location D:\nexstyle-ecommerce\backend
node scripts/environment.mjs original check --local-integrations
if ($LASTEXITCODE -eq 0) {
    node scripts/environment.mjs original --local-integrations
}
~~~

The guard should report original/ecommerce_recommendation, 33 migrations, original uploads/index and workerDatabase=ecommerce_recommendation, externalMailAndPayments disabled. A guard failure is a stop condition. Do not bypass the guard by running the server directly or apply migrations to fix an alternate-profile conflict.

**Frontend terminal**

~~~powershell
Set-Location D:\nexstyle-ecommerce\frontend
$env:VITE_API_BASE_URL = 'http://localhost:5000/api'
node node_modules/vite/bin/vite.js --host localhost --port 5173 --strictPort
~~~

**Public health checks**

~~~powershell
(Invoke-WebRequest http://localhost:5000/api/health).StatusCode
(Invoke-WebRequest http://localhost:5000/api/products).StatusCode
(Invoke-WebRequest http://localhost:5000/api/categories).StatusCode
(Invoke-WebRequest http://localhost:5000/api/homepage-content).StatusCode
(Invoke-WebRequest http://localhost:5173).StatusCode
~~~

All should report 200. These read-only checks passed in Step 12A on the previously running services. For protected routes, sign in normally and verify Admin Products, Inventory, Orders, Support listing, Notifications and Staff Overview/Orders/Reports. Check that the daily report downloads for the selected range and the recommendation page renders its honest cold-start or personalized mode. Viewing authenticated customer product details can record VIEW, opening a support conversation can mark it read or change its status, and opening alerts can persist reads. Obtain approval before doing those actions in original.

### Optional VNPay sandbox mode

Use this alternative only after approval for an original synthetic order, sandbox provider traffic and a temporary public tunnel. Confirm the existing VNP_URL is the HTTPS sandbox endpoint and the merchant setup is sandbox-only. Normal original startup uses the configured SMTP transport too. Keep password reset/email workflows out of this demonstration. There is no independently verified switch here that disables SMTP alone while preserving sandbox payment initiation. If strict email isolation is required, retain COD mode.

With ngrok disconnected, stop only your own local-integration backend. Start the original guard without the local-integrations flag, then start the frontend on 5173 as above.

~~~powershell
Set-Location D:\nexstyle-ecommerce\backend
node scripts/environment.mjs original check
if ($LASTEXITCODE -eq 0) {
    node scripts/environment.mjs original
}
~~~

After health passes, start ngrok in its own PowerShell terminal with the existing domain and configuration, as verified during the original Visual Search rebuild.

~~~powershell
ngrok http 5000 --url https://greedless-erasable-runaround.ngrok-free.dev --config "$env:LOCALAPPDATA/ngrok/ngrok.yml"
~~~

Check the local health response and tunnel health before using sandbox credentials. The configured return and IPN endpoints are respectively:

- https://greedless-erasable-runaround.ngrok-free.dev/api/payments/vnpay/return
- https://greedless-erasable-runaround.ngrok-free.dev/api/payments/vnpay/ipn

The configured payment host is https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html. Preserve the existing merchant configuration and signing secret. Never enter real bank credentials, fabricate provider callbacks or confirm a pending VNPay order manually. A verified settled browser return redirects with HTTP 303 to localhost:5173/orders/ORDER_ID. Failed or review-required returns show the existing payment-result page. If the provider result is uncertain, check the order before retrying. The 15-minute reservation, expiry, late-payment reconciliation and callback idempotency are preserved. A current hosted round trip was not established in Step 12A. Demonstrate only with the approved sandbox account and stop the tunnel promptly afterward.

### Visual Search readiness

The original index is at backend/.visual-search/catalog-index.json. Models are pinned in backend/.visual-search/model and images are in backend/uploads/products. At Step 12A, all three model checksums matched, the index contained 45 images for 12 products, and all 11 eligible products and all 41 readable eligible photos were covered. Build and inference locks were absent. The former Step 11C stale lock is no longer an observed blocker.

Use one of these catalog photographs verified in the actual live search after the approved rebuild. Choose the file from the existing original uploads folder or a temporary copy outside it. All three were rank 1 in the exact-photo probe, cosine 1.000000.

| Product | Product ID / photo ID | Filename under backend/uploads/products |
| --- | --- | --- |
| Essential Cotton T-Shirt | 21 / 49 | 4c702547-31c4-4860-922a-211d6258a9bb.webp |
| Barrel Jeans | 28 / 70 | 9cec3ea5-425c-44c9-8c10-21921d9fc8e3.png |
| Flannel Shirt | 33 / 90 | 3f54607c-6230-4935-b64e-eb3866e4d474.png |

Use the shirt image as the first demo. In an anonymous storefront session, upload it and wait for results. The cold request previously took about 1.88 s; warm browser mean 575 ms in ten live requests. Open one result and go Back to show that the image, ranked scores and scroll restore without rerunning inference. Search using the independent garment photo next. Explain relative similarity and potential different product/color matches. The prior held-out alternate-catalog-photo Top-1 was 27.27% and Top-5 45.45%, so an exact-photo result is a known-photo validation. Never promise independent-photo accuracy.

A newly uploaded or replaced image requires an explicit supported index refresh. If the index appears stale or a lock/busy error occurs, check current process ownership and index build date in the Admin Visual Search view. For any index refresh or lock recovery obtain separate approval, preserve the old index and use the existing supported procedure. Do not rebuild automatically, remove a live lock, edit product photos or replace model files during the presentation.

### Shutdown

Close demo tabs and stop only owned application terminals with Ctrl+C, ngrok first if used, then frontend, then backend. This permits the backend to stop its reservation worker and guarded embedding worker. Keep MYSQL80 and all existing database records/resources running. Preserve synthetic demo records and evidence. If an operation was interrupted, check the authoritative order or conversation state before retrying. Do not cancel/restore/mark-read as cleanup automatically.

## 10–15 minute walkthrough

R = anonymous/public read or appropriately authorized read-only view under the agreed safeguards. W = operation may persist data in the original database, requires explicit approval. An authenticated sign-in/refresh may persist session records. Use recorded evidence for any W that is not approved.

| Time | Demonstration | Mode and narrative |
| --- | --- | --- |
| 0:00–1:00 | Storefront and discovery | R. Homepage, categories dropdown, search, category/gender filter and product cards. Show that Men and Women include eligible Unisex products. |
| 1:00–2:00 | Product Details | R as guest, W if authenticated due to behavior tracking. Show price/discount, selected color-specific/shared photos, exact available size and variant stock. Open configured size guide if present. Use the isolated saved screenshot if no guide is configured on the chosen product. |
| 2:00–3:30 | Visual Search | R against original catalog, ephemeral query processing. Upload known indexed photo, show rank/scores and Back persistence. Test independent garment photo, explain similarity and limitations. |
| 3:30–4:30 | Personalized recommendations | W for a signed-in session/qualifying interactions. Show cold start with a legitimate existing sparse account, then saved isolated genuine distinct-day profile screenshot or a legitimately personalized customer. Do not manufacture repetitive views to force personalization. State why a sparse profile may remain cold start. |
| 4:30–6:15 | Wishlist → cart → checkout | W. Use one designated synthetic customer. Select named color and exact size, add a single line, show quantity/stock and promotion eligibility if available. Submit one preapproved COD order, or use the optional sandbox flow in place of COD. No real shipment. Keep the resulting order ID. |
| 6:15–7:15 | Customer order history | R after approved login, show purchased color/size snapshots and saved price, fulfillment and payment statuses. For COD, initial Pending payment is expected. |
| 7:15–8:45 | Admin workbench | R for product/order/inventory inspection, W for notification read or inventory changes. Show dashboard metrics, catalog matrix and exact order drawer. Notification count and link to the specific order/support ticket. Do not edit stock for illustration. |
| 8:45–10:15 | Staff operations and permissions | R for permitted views, W for fulfillment. Show staff's granted modules and operations overview. For the approved COD order progress PENDING → PREPARING → SHIPPED → COMPLETED, explicitly confirm synthetic COD receipt only when authorized. Show paid/completed states, one-time reward and no duplicate stock deduction. If time/approval prevents live transitions, use the recorded lifecycle result. Do not create a second order. |
| 10:15–11:30 | Daily reporting | R. Staff Reports, choose Vietnam business date, 1/7/30 days. Show daily zero rows, totals and paid vs completed semantics. Download CSV and Excel for one period, inspect matching dates and amounts. |
| 11:30–12:30 | Support and notifications | R using saved evidence or W for ticket creation/reply/status/read. Show text-only same conversation on customer/Admin/authorized Staff. Demonstrate one approved text reply or the existing evidence. No attachments. |
| 12:30–14:00 | Technical explanation | Present the two pipeline diagrams and benchmark tables in [acceptance](final-system-acceptance.md). Explain CLIP feature extraction plus cosine ranking vs deterministic preference scoring. Show exact-photo/held-out differences, synthetic recommender trade-off and current eligible coverage. |
| 14:00–15:00 | Close | Summarize earlier functional 20/20 and original-data 10/12 results with chronological scope. Show current build/health and known limitations. |

If an affordable reward tier and earned points already exist on the designated account, show configured rewards and ownership in the customer segment. Redeem only if explicitly approved. Do not alter point balances or tiers to make the demo succeed. Use [Step 11B.2 verified redemption evidence](../backend/commerce-baseline/.runtime/final-integration-step11b-20261207/resume-11b2/REPORT.md) if the current customer is ineligible.

## Technical defense cues

- Visual Search uses pretrained CLIP ViT-B/32, local q8 vision encoder, 224 × 224 preprocessing and 512-dimensional vectors. Cosine comparison and maximum-image-per-product deduplication return a ranked list. Current eligible coverage 11/11 products and 41/41 photos. Original live exact-photo queries succeeded, transformed/held-out tests document limitations. An exact output score is similarity, not confidence.
- Personalized recommendations use deterministic interaction weights 1/2/4/5/10, recency multipliers, weighted metadata preferences, customer-only clipped popularity, rating, freshness and featured status. There is no training or collaboration with Visual Search embeddings. Purchase contribution requires eligible paid order plus saved item, once per order/product. Daily deduplication preserves raw history. Synthetic original hybrid P@5 0.36 versus 0.08 after integrity correction on the same repeat-heavy fixture, with four profiles now using cold start. One active real customer in the audit is insufficient for representative evaluation. Distinct-day interest scenarios passed.
- Explain commerce correctness: product-first locks, exact variant references, atomic stock/parent totals, verified payment receipt, single usage effects and persisted order snapshots. Separate createdAt, paidAt and completedAt for Vietnam calendar reports. Show empty metrics honestly for historical missing timestamps.

## Troubleshooting and fallback

| Symptom | Safest response |
| --- | --- |
| Guard refuses startup / occupied port / ngrok active | Inspect listener/process ownership. Stop only confirmed owned application/tunnel terminals with approval. Keep MySQL running. Check original identity and 33 migrations. Never use reset, db push, ledger manipulation or a different database to bypass the guard. |
| Login unavailable / 401 | Sign in normally in the right browser profile. The local guard changes signing secrets on restart, so old sessions may expire. Do not reset an account during demo without separate approval. Use sanitized screenshots for protected views. |
| CORS / frontend connection error | Confirm VITE_API_BASE_URL http://localhost:5000/api and frontend on 5173 (or verified allowed 5174 for COD), backend health. Use 5173 for VNPay return. Avoid duplicate servers and wildcard credential CORS. |
| VNPay or ngrok unavailable | Use the primary guarded COD path. Show saved signed-callback, expiry, replay and return presentation evidence. If a pending payment was already created, inspect it before any retry and let existing reservation/expiry policy operate. Do not duplicate or fabricate settlement. |
| Internet unavailable | Local storefront, COD, local CLIP and deterministic recommendations can operate without external providers if local resources exist. SMTP and hosted sandbox are outside this fallback. |
| Visual Search busy/model or index error | Use the [live exact-photo screenshot](../backend/commerce-baseline/.runtime/visual-rebuild-uat-mxx2490l/browser-exact-2.png), [benchmark](../backend/commerce-baseline/.runtime/visual-audit-uat-mxx1oxqw/REPORT.md) and [navigation persistence screenshot](../backend/commerce-baseline/.runtime/visual-search-persistence-mxx370hb/restored-1440.png). Keep existing lock/model/index intact. |
| Recommendations cold start / weak result | Explain that fewer than three effective signals gives discovery ranking. Show [synthetic authenticated desktop result](../backend/commerce-baseline/.runtime/recommendation-integrity-uat-mxx4fv4b/personalized-desktop.png) and [paired benchmark](../backend/commerce-baseline/.runtime/recommendation-integrity-uat-mxx4fv4b/REPORT.md). |
| Reports zero / incomplete historical dates | Choose a period with saved activity if authorized. Explain timestamp definitions. Use [verified daily dashboard](../backend/commerce-baseline/.runtime/daily-report-20261218-mxt4s7ab/daily-desktop.png) and paired CSV/Excel. Do not fabricate historical completion dates. |
| Support/notification authorization or unexpected state | Refresh after normal role sign-in, confirm actual grant, avoid retrying uncertain writes. Use [text-only support screenshot](../backend/commerce-baseline/.runtime/stabilize-support-text-20261215/admin-text-support.png) and [notification evidence](../backend/commerce-baseline/.runtime/admin-support-notifications-uat-20261215/admin-center-desktop.png). |

Before displaying any evidence file on a projector, review it for contact details, session data or private records. Keep the demo brief, use only intended authorized synthetic mutations and preserve both alternate testing databases. The final acceptance decision is conditional local graduation readiness, with production and hosted integrations requiring separate verification.

