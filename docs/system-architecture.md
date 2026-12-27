# System architecture

## 1. System context and deployment

NexStyle is a locally hosted fashion-commerce web application. React provides a single-page application with role-specific layouts. Express supplies HTTP APIs, Prisma maps entities to MySQL, and a separate local process performs CLIP inference. Recommendations and reporting run as backend service code and SQL queries. VNPay and Gmail SMTP are optional external integrations.

~~~mermaid
flowchart TB
  G[Guest or Customer] --> SPA
  A[Administrator] --> SPA
  S[Staff] --> SPA
  subgraph Browser
    SPA[React SPA]
    ROUTER[React Router and role guards]
    STATE[Auth, Cart, Notification providers and page state]
    HTTP[Axios client]
    SPA --> ROUTER --> STATE --> HTTP
  end
  HTTP -->|HTTP JSON / multipart, access bearer, refresh cookie| API
  subgraph Backend["Node.js / Express on :5000"]
    API[app.js route mounts]
    MW[Auth, live grants, validation, upload and rate limits]
    CTRL[Controllers]
    SRV[Domain services]
    DBAPI[Prisma client / parameterized SQL]
    JOB[Reservation expiry job]
    IDX[Catalog index manager]
    WORKER[Child-process embedding worker]
    API --> MW --> CTRL --> SRV --> DBAPI
    JOB --> SRV
    SRV --> IDX
    SRV --> WORKER
    IDX --> WORKER
  end
  DBAPI --> DB[(MySQL :3306)]
  API -->|static media| FS[(Profile-scoped uploads)]
  SRV --> FS
  IDX --> JSON[(Catalog-index.json)]
  WORKER --> MODEL[(Pinned ONNX model)]
  SRV --> JSON
  SRV -->|signed checkout URL| VNP[VNPay sandbox]
  VNP -->|verified return / IPN via configured ngrok| API
  SRV -->|password reset email| SMTP[Gmail SMTP or local JSON transport]
~~~

Actual local deployment established in Step 12A: Windows, Node.js 22.17.0, MySQL 8.0.44 on loopback port 3306, backend 5000, Vite frontend 5173. Guarded local-integrations mode binds backend to 127.0.0.1, disables external VNPay initiation and uses JSON-only email delivery. Normal original mode uses configured sandbox payment and SMTP. No middleware spans the two processes except HTTP, and no Docker, cloud service, Redis, WebSocket bus or vector database is required by the implemented local architecture. [Startup code](../backend/scripts/environment.mjs), [server](../backend/src/server.js), [runtime evidence](final-system-acceptance.md#4-current-release-environment-migration-and-configuration).

## 2. Technology inventory

Exact resolved versions from Step 12A lockfile and installed direct dependency comparisons. Model pipeline versions are pinned separately.

| Layer | Technology / version | Responsibility |
| --- | --- | --- |
| Browser UI | React / React DOM 19.2.7, React Router / DOM 7.17.0 | SPA, role layouts, protected routes |
| Build / appearance | Vite 8.0.16, @vitejs/plugin-react 6.0.2, Tailwind CSS and Vite plugin 4.3.1 | Bundling, HMR, responsive styling |
| Client requests | Axios 1.17.0 | Bearer attachment, single-flight token refresh, multipart and API errors |
| User presentation | Recharts 3.8.1, lucide-react 1.18.0, react-icons 5.6.0, React Toastify 11.1.0 | Reports, icons, feedback |
| Server | Node.js 22.17.0, Express 5.2.1 | Routes, middleware, controllers and application lifecycle |
| Persistence | MySQL 8.0.44, Prisma / @prisma/client 6.19.3, mysql2 3.22.4 | ORM, transactions, guarded SQL and migration tools |
| Authentication | bcrypt 6.0.0, jsonwebtoken 9.0.3, cookie-parser 1.4.7 | Password hash, HS256 JWT sessions and cookie parsing |
| Configuration / HTTP | dotenv 17.4.2, cors 2.8.6, proxy-addr 2.0.8, qs 6.15.2 | Profiles, CORS, request handling, provider query serialization |
| Media | Multer 2.5.0, Sharp 0.35.5, libvips 8.18.7 | Validated uploads and RGB decoding |
| Inference | @huggingface/transformers 4.3.0, onnxruntime-node 1.30.0, Xenova/clip-vit-base-patch32 q8 | CPU-only pretrained image embedding |
| External services | Nodemailer 8.0.10, Moment 2.30.1, Node crypto | Password reset mail, VNPay format and HMAC-SHA512 |
| Exports | ExcelJS 4.4.0, PDFKit 0.18.0 | XLSX/CSV and existing PDF report export |
| Development | Nodemon 3.1.14, ESLint 10.5.0, Node test runner, Playwright fixture scripts | Development and targeted verification |

The backend and frontend have separate package manifests and lockfiles. The complete authoritative dependency list is in [backend/package.json](../backend/package.json), [backend/package-lock.json](../backend/package-lock.json), [frontend/package.json](../frontend/package.json) and [frontend/package-lock.json](../frontend/package-lock.json).

## 3. Component responsibilities

| Component | Actual source | Function |
| --- | --- | --- |
| Route tree and layouts | frontend/src/routes/AppRoutes.jsx, components/layout | CustomerLayout, AdminLayout and StaffLayout with lazy page components, shared management views and navigation. |
| Client auth and API | frontend/src/context/AuthProvider.jsx, frontend/src/api/axiosClient.js, frontend/src/routes/ProtectedRoute.jsx, RoleRoute.jsx | Session lifecycle, role selection and HTTP transport. Staff-specific navigation and permission recheck are coordinated by StaffLayout. |
| Shopping | frontend/src/pages/customer and components/product, context | Discovery, product selection, Wishlist, Cart, Checkout, My Orders, Reviews, Rewards and Support. |
| Operator UI | frontend/src/pages/admin and pages/staff | Shared Product/Promo/Reports components under correct workspace, separate permissions, text support inbox and shared notification state. |
| HTTP entry | backend/src/app.js, server.js, routes/ | Mount API groups, credentialed CORS, body limits, static media, startup/worker/shutdown. |
| Controllers | backend/src/controllers/ | Normalize request inputs, call services and map errors to HTTP responses. |
| Domain services | backend/src/services/ | Catalog, stock, checkout, payment receipt, lifecycle, rewards, support, notifications, recommendation and reporting. |
| Data access | backend/src/config/prisma.js, prisma/schema.prisma | Shared Prisma client, relational schema, transactions and bound query parameters. |
| Jobs | backend/src/jobs/reservation-expiry.js | Immediate scan then every 30 seconds, no overlapping scan in one process, bounded eligible expired reservation selection. |
| AI | backend/src/services/visual-search.service.js, catalog-index.service.js, visual-index-admin.service.js, utils/image-embedding.js, visual-embedding-worker.js | Local image inference, index identity verification, filtering/ranking and explicit refresh. |
| Recommendation | backend/src/services/recommendation.service.js and recommendation-signals.js | Current customer-only preference signal grouping, authoritative purchase predicate and ranking. |
| Reports | backend/src/services/daily-report.service.js, daily-report-export.js, report.service.js | SQL event-date aggregation, exports and existing reports. |

## 4. Trust boundaries and authentication

1. Login validates email/password, fetches User, verifies active status and bcrypt hash. Registration fixes role CUSTOMER and creates a cart. bcrypt cost is 12. Auth response contains safe user fields and an access token. Refresh token is set in an HttpOnly SameSite=Strict cookie, Secure in production, max age seven days.
2. JWT HS256 access token expires after 15 minutes. Refresh token has separate signing secret, seven-day expiry, session ID and unique refresh token ID. Access and refresh claims include password-version HMAC based on the stored bcrypt hash.
3. Protected APIs validate bearer type/signature/expiry, reload current User, check active status, password-version and process-local revocation. The current DB role determines authorization. Client access token is stored in localStorage. Axios attaches it and shares one refresh request for concurrent expiry; expired access request can retry once. Invalid current session clears client data. Session-generation checks reject stale refreshes after account change.
4. Backend requirePermission checks current StaffPermission rows, or active Admin bypass. requireAnyPermission allows the specified alternatives and can expose a capability such as canManageInventory. Frontend guards improve UX, backend guards authorize independently. Owner-scoped services use req.user.id. Some authenticated routes have no formal CUSTOMER role constraint; see [API access table](api-reference.md).
5. Password reset requests are rate-limited by IP and email. A six-digit code is generated with crypto.randomInt, stored as an HMAC digest with ten-minute expiry, checked against the account and consumed during password update; existing code rows cleared. Password binding invalidates old tokens after password change. User-controlled cleartext codes and passwords are never documentation examples.
6. Logout removes local session state, clears cookie and revokes session in a bounded in-process denylist. This denylist is lost on restart; durable cross-instance revocation is a production requirement.

Sources: [auth service](../backend/src/services/auth.service.js), [auth middleware](../backend/src/middlewares/auth.middleware.js), [permission middleware](../backend/src/middlewares/permission.middleware.js), [JWT](../backend/src/utils/jwt.js), [cookies](../backend/src/config/cookie.js), [password service](../backend/src/services/password.service.js), [axios client](../frontend/src/api/axiosClient.js).

## 5. Business transaction and storage architecture

- Monetary VND fields have Decimal(18,0) storage, discounts Decimal(24,6); utility functions validate whole VND and provider amount ×100. Order price, size, color and promotion snapshots protect history. Order and payment states remain separate.
- ProductSize is the exact color-size variant. ProductColor and ProductSize use composite ownership relations. Product-first row locks and transactions make stock mutation plus parent total atomic. Checkout locks cart, claims promo capacity and exact variants, creates order and snapshots, consumes cart and emits alerts together. Order lifecycle locks order and guards transition, reservation and restore claims. A retry occurs only for known rolled-back conflicts. Batch matrix allocation validates the complete baseline and keeps quantity by size.
- VNPay return and IPN share signature/merchant/amount validation and receipt recording. Durable primary successful receipt is written before settlement. Settlement claims pending order once, preserves expiry and avoids duplicate stock effects. A late or inconsistent captured payment requires reconciliation. No automatic refund is implemented.
- Notification feed is account-scoped. Classified order, support and inventory visibility and recipient eligibility follow current grants. Operational alerts are emitted within corresponding order and support transactions. Existing Admin polling refreshes only while visible, avoids overlapping requests and stale account responses. Customer/Staff use shared provider and appropriate refresh mechanisms. No realtime socket infrastructure.
- Storage roots are selected by profile. Under root, uploads/products, categories, profiles and homepage store public media, with random filenames, structural JPEG/PNG/WebP validation and size/decode bounds. URLs are stored in the database. Static responses carry nosniff and restrictive CSP. Product media uploads are limited to 5 MB per image and ten per request. Current support contains text only. The private support attachment structure is retained in schema and files only; no active upload/download route.
- Original index uses JSON at backend/.visual-search/catalog-index.json and the shared pinned local model directory. Index is identity- and fingerprint-validated and published atomically by explicit refresh. Other profiles use their own uploads/index/temp roots. Uploaded search query is memory-backed and transient; frontend navigation memory is scoped to current tab and account.
- Reports use Asia/Ho_Chi_Minh UTC+7 dates and SQL aggregation. Daily report uses separate creation, payment, completion and cancellation events and zero-fill days. Current schema has completedAt with no historic backfill.

## 6. External services and local boundaries

The VNPay integration uses HTTPS sandbox endpoint in existing original configuration. ngrok supplies the return and IPN public endpoint for the approved sandbox demonstration. Normal original transport sends password-reset mail through Gmail SMTP using private credentials. Local-integration guard disables provider initiation and sets JSON mail transport. No real payment/SMTP verification was added by Step 12B. Historical actual MySQL, synthetic signed callback and UAT results are in [final acceptance](final-system-acceptance.md). The current architecture supports a local graduation demo under operator safeguards. Production requires reviewed security, credential rotation, durable revocation, private artifact exclusion, external integration validation and deployment planning.

See [database](database-design.md), [workflows](workflow-diagrams.md) and [intelligent features](intelligent-algorithms.md) for detailed reconstruction.
