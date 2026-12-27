# NexStyle setup and local operation

**Current baseline:** Step 12A verified Node.js 22.17.0, local MySQL 8.0.44, original identity and 33 completed migrations, frontend build and generated-client compatibility. Both earlier alternate testing DBs have 29 migrations. This page supersedes historical 29-migration startup instructions. All commands here are operator procedures for a separately approved setup or restart. Step 12B did not execute them.

## 1. Installation prerequisites

Use Node 22, MySQL 8, Windows PowerShell and the existing package-lock files. No root npm package. For separately approved fresh checkout:

~~~powershell
Set-Location D:\nexstyle-ecommerce\backend
npm ci
Set-Location D:\nexstyle-ecommerce\frontend
npm ci
~~~

Optional tests/e2e has its own dependencies; historical scaffold is not a final acceptance suite. Do not reinstall or upgrade a healthy existing runtime to start a demo.

## 2. Environment variables and credentials

Create .env from the placeholder template only if it does not exist. Fill privately, use a credentials manager/local secure input. No secrets in command-line output, shared documents, Git history, client configuration or examples.

| Name | Purpose |
| --- | --- |
| DATABASE_URL | Required MySQL connection URI for the verified intended schema. |
| JWT_SECRET, JWT_REFRESH_SECRET | Required distinct server signing keys and password-version binding. |
| NODE_ENV, PORT, BACKEND_URL, FRONTEND_URL | Runtime mode, API listener, image base URL and frontend configuration. Local API port 5000, storefront usually 5173. |
| CORS_ALLOWED_ORIGINS | Production explicit origin allowlist. Local dev accepted origins are defined in app.js, including localhost:5173 and 5174. |
| NEXSTYLE_ENV, NEXSTYLE_STORAGE_ROOT | Guard chooses profile and fixed storage root. Manual overrides must match verified target. NEXSTYLE_LOCAL_INTEGRATIONS is set by original --local-integrations guard. |
| VITE_API_BASE_URL | Public frontend URL, normally http://localhost:5000/api. |
| EMAIL_USER, EMAIL_PASS | Optional Gmail SMTP credentials in normal original mode. Local guard uses JSON transport. |
| VNP_TMNCODE, VNP_HASHSECRET, VNP_URL, VNP_RETURN_URL | VNPay sandbox merchant/signature/provider and browser return URL in normal original mode. |
| VNP_IPN_URL | Existing configured callback URL for merchant setup. The mounted IPN handler is /api/payments/vnpay/ipn. |
| ADMIN_SEED_PASSWORD | Explicit private input only for approved manual admin seed. |

[Environment example](../backend/.env.example), [frontend example](../frontend/.env.example). Guard loads backend/.env (original), backend/.env.final-testing or manual private environment file, clears inherited unsafe overrides, checks profile URL host/name/port and expected server UUID/version, exact migration ledger and scoped alternate grants. Original local target is 127.0.0.1:3306 ecommerce_recommendation (expected UUID 8ba4b839-19b0-11ef-b036-005056c00001, MySQL 8.0.44). The hard-coded local guard does not automatically trust a newly provisioned different server UUID. For a new computer review and establish a separately approved safe profile and identity before starting writers. Do not bypass the guard to achieve a fresh installation.

## 3. Database migration and preservation

Source: [schema.prisma](../backend/prisma/schema.prisma), [33 migrations](../backend/prisma/migrations/). Current original database needs no migration. Existing final-testing/manual-testing have 29, four pending. Do not migrate them casually to use current catalog. Fresh schema creation/migration must be rehearsed in isolated local MySQL, with explicit approval and an independently verified target. Historical migrations can contain configured tier/permission records; inspect resulting state before assuming empty business tables. No generic seed command should run routinely.

For an existing database deployment, follow this ordered safety procedure:

1. Confirm host, port, UUID and selected schema, check applied ledger and pending names. Pause only authorized app writers (including reservation worker). Keep MySQL running.
2. Create fresh private complete backup, with metadata and media as needed, SHA-256 and restore verification on a separate disposable server. Rehearse the exact reviewed migration(s) against restored copy. If anything differs stop before deploy. Keep existing original/isolated databases and old backups.
3. With approved connection scoped to verified target, run migrate status, verify ONLY reviewed pending migration(s). Use migrate deploy. MySQL DDL may partially commit, inspect exact state on failure before any recovery. Never manually alter migration ledger, edit old SQL, reset or db push.
4. Generate matching client and validate. Verify schema/row preservation and guard, restart backend/frontend only with approval.

~~~powershell
Set-Location D:\nexstyle-ecommerce\backend
# Execute only after separately authorized target/backup rehearsal.
# Prisma reads the verified local .env or explicitly approved process environment.
node node_modules/prisma/build/index.js migrate status --schema prisma/schema.prisma
# Only after confirming the reviewed pending set:
node node_modules/prisma/build/index.js migrate deploy --schema prisma/schema.prisma
node node_modules/prisma/build/index.js generate --schema prisma/schema.prisma
node node_modules/prisma/build/index.js validate --schema prisma/schema.prisma
node node_modules/prisma/build/index.js migrate status --schema prisma/schema.prisma
~~~

Use setup's procedure only when a migration or fresh target is actually required. Generating Prisma client alone creates client code, not DB changes. Step 12A offline semantic comparison of current schema and installed generated schema showed no difference. Physical original comparison identified retained archive tables and supportattachment unique index-name difference, with documented checksum exceptions. Preserve them and review before future deployment. No migration history rewrite.

Retained manual scripts backend/prisma/adminSeed.js, backend/prisma/homepageContentSeed.js and backend/src/seeds/permission.seed.js write records; run only intentionally on approved target. The manual Admin seed requires ADMIN_SEED_PASSWORD with 12–72 UTF-8 bytes, creates only its configured administrator if missing and preserves existing password. Its former default credential remains in history. Do not log password or send it in chat. Review initialization script targets and state first. No generic prisma/seed.js.

## 4. Visual Search model and index

The current model is pinned Xenova/clip-vit-base-patch32 revision 6ef1ebc8b0766a7a8d11b146462c99cdf74dd22d. Required files in backend/.visual-search/model: config.json, preprocessor_config.json, onnx/vision_model_quantized.onnx. Verify via existing script if approved, which SHA-256 checks cached artifact and downloads pinned missing/mismatched artifact to temporary file. No cloud model download during query. Original index path backend/.visual-search/catalog-index.json and existing uploads under backend/uploads. Alternate profiles have separate storage root with matching index. Current model/index were verified in Step 12A, no rebuild necessary.

~~~powershell
Set-Location D:\nexstyle-ecommerce\backend
# Only when model files are missing or explicitly approved for setup:
node scripts/visual-search-model.mjs
# Only with approval for an explicit original catalog index refresh:
node scripts/build-visual-index.mjs --environment=original
~~~

CLI validates local identity/migrations, requires ngrok disconnected, obtains exclusive build lock and checks catalog identity. It reads catalog photos, reuses compatible fingerprints, writes JSON atomically. Index refresh is a resource mutation and requires separate approval for original data. Stop only verified conflicting workers if needed (do not delete unrelated or active locks). Archive prior index before approved rebuild. Shared model must never be modified by other profile. Admin visual-search refresh is supported in application. Do not rebuild during routine startup. See [intelligent algorithms](intelligent-algorithms.md#1-visual-search-pretrained-clip-vit-b32) and [visual search operations](visual-search.md).

## 5. Guarded local run (existing original catalog)

Reuse healthy known-profile services. For a separately authorized restart, stop only verified owned app/tunnel processes with Ctrl+C, keep MYSQL80 running and ngrok off. Check free ports and guard. In separate PowerShell terminals:

~~~powershell
Set-Location D:\nexstyle-ecommerce\backend
node scripts/environment.mjs original check --local-integrations
if ($LASTEXITCODE -eq 0) {
    node scripts/environment.mjs original --local-integrations
}
~~~

~~~powershell
Set-Location D:\nexstyle-ecommerce\frontend
$env:VITE_API_BASE_URL = 'http://localhost:5000/api'
node node_modules/vite/bin/vite.js --host localhost --port 5173 --strictPort
~~~

Guard verifies database and ledger/model/index compatibility, selects original uploads/index and worker database, disables external mail and VNPay initiation and rotates local session secrets. The normal application still permits authorized commerce writes and starts reservation-expiry worker. Send no real emails or payments in this mode. Anonymous storefront browsing avoids customer VIEW records; strict original read-only demonstration requires separate server-enforced read isolation. Sign in normally only under authorized context.

~~~powershell
(Invoke-WebRequest http://localhost:5000/api/health).StatusCode
(Invoke-WebRequest http://localhost:5000/api/products).StatusCode
(Invoke-WebRequest http://localhost:5000/api/categories).StatusCode
(Invoke-WebRequest http://localhost:5173).StatusCode
~~~

Expected 200 from all. Original guard must report 33 migrations and workerDatabase=ecommerce_recommendation. No duplicate backend, expiry or frontend process. Alternative final-testing/manual-testing require migration/resource reconciliation first (separate approval). Where already working, do not start redundant processes.

For optional sandbox demo, only after operator approval and ordinary scoped preflight, normal original startup node scripts/environment.mjs original uses configured email and VNPay sandbox. Start frontend 5173 then approved existing ngrok tunnel. Provider merchant errors (including previously documented error 71) require provider-approved configuration; local logic cannot bypass them. The exact current command and provider return/IPN routes are in [graduation runbook](graduation-demo-checklist.md#optional-vnpay-sandbox-mode). Real email must remain unused; normal mode does not independently isolate SMTP. Hosted/payment verification is a separate operational check.

### Shutdown

Close browser tabs and Ctrl+C each owned tunnel/frontend/backend terminal, keep MySQL and preserved resources. Server stops reservation worker and disconnects Prisma, guard stops owned inference worker. Do not use the older dev:reset helper as routine startup; it is a recovery tool that stops verified port owner and generates client. [Startup implementation](../backend/scripts/environment.mjs), [server](../backend/src/server.js), [recovery script](../backend/scripts/reset-server.ps1).

## 6. Privacy and release procedure

Private storage, runtime logs, model/index binaries, uploaded customer profile images, database backups, actual environment files and external archive must not be shared in a public package. Some old artifacts are tracked despite ignore rules. Do not export the raw .git history or rely on HEAD alone for current uncommitted release. Preserve local history, obtain separate approval for sanitized source distribution and credential rotation. See [final acceptance limitations](final-system-acceptance.md#8-limitations-risks-and-release-decision) and [evidence locator](development-evidence.md).
