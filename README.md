# NexStyle E-commerce

Computer Science graduation project — Hanoi University of Science and Technology.

NexStyle is a fashion-commerce web application with Customer, Administrator and Staff workspaces. The current release baseline includes catalog and exact color-size inventory, size guides, wishlist and cart, transactional COD/VNPay checkout, promotional and personal reward vouchers, order fulfillment and reconciliation, text-only customer support, notifications, staff RBAC/schedules and daily reporting with CSV/XLSX. Two intelligent functions provide local pretrained CLIP visual search and deterministic personalized product ranking.

**Graduation readiness:** Step 12A accepted the local demonstration baseline subject to operator preflight. Feature development is frozen. Earlier integrated acceptance (20/20) and original-data compatibility (10/12) cover their recorded revisions, supplemented by focused later UAT. Production security and external hosted integrations require separate verification.

## Documentation

Start at the [final technical documentation index](docs/technical-documentation.md).

- [System architecture](docs/system-architecture.md), [Use Cases](docs/use-case-specification.md), [database and ERD](docs/database-design.md), [workflow diagrams](docs/workflow-diagrams.md).
- [Intelligent algorithms and benchmarks](docs/intelligent-algorithms.md), [API and frontend route reference](docs/api-reference.md).
- [Installation and operations](docs/setup.md), [final acceptance](docs/final-system-acceptance.md), [graduation demonstration runbook](docs/graduation-demo-checklist.md).
- [Focused testing](docs/testing.md), [historical evidence locator](docs/development-evidence.md).

## Repository organization and requirements

| Location | Purpose |
| --- | --- |
| frontend/ | React 19.2.7, React Router 7.17.0, Vite 8.0.16, Tailwind 4.3.1, Recharts 3.8.1 |
| backend/src/ | Express 5.2.1, Prisma 6.19.3, services/controllers, RBAC, reservation expiry |
| backend/prisma/ | MySQL schema and 33 repository migrations |
| backend/scripts/ | Guarded environment startup, verified AI artifact setup and index refresh utilities |
| backend/tests/ and backend/src/tests/ | Focused Node test cases |
| backend/commerce-baseline/ | Isolated MySQL transaction/regression harness, private ignored runtime evidence |
| tests/e2e/ | Historical Playwright scaffold, not a current comprehensive test suite |
| docs/ | Editable Markdown, Mermaid/PlantUML sources and technical/acceptance documents |

Use Node.js 22 (verified 22.17.0), MySQL 8 (verified 8.0.44), Windows PowerShell for the reviewed local commands. The repository is split into backend/frontend packages. Lockfiles are authoritative. Current direct dependency versions matched their lockfiles in Step 12A.

## Installation and database setup (fresh approved environment only)

For a newly provisioned separately approved local setup with compatible Node/MySQL, install from existing lockfiles.

~~~powershell
Set-Location D:\nexstyle-ecommerce\backend
npm ci
Set-Location D:\nexstyle-ecommerce\frontend
npm ci
~~~

Existing working installation needs no repeated install. Create private backend .env from .env.example only when absent, with reviewed target and locally supplied secrets. Frontend VITE_API_BASE_URL is public configuration. Never put credentials into VITE_ variables.

The current original database ecommerce_recommendation has 33 applied migrations. The two older isolated testing databases are at 29 and cannot start current writers. Preserve them. Before any existing-database deployment, verify database identity and only approved pending migrations, stop its writers, create private backup, restore and rehearse in an isolated server. Obtain explicit approval. Use normal Prisma deploy only on the verified target and generate a matching client. Full commands, environment variables, fresh-server guard limitations and seed rules are in [setup](docs/setup.md). Never use migrate reset, db push or manual ledger changes to bypass compatibility. Historical checksums and retained archive tables are documented in acceptance.

## Run the existing installation

Use healthy already-running services where their profile is established. Check exact guard and startup prerequisites in the [demo runbook](docs/graduation-demo-checklist.md). Stop only owned app/tunnel terminals with approval, keep MySQL running, free port 5000 and disconnect ngrok before guarded startup. This profile permits authorized original business writes and disables external email/payment initiation.

~~~powershell
# Backend terminal
Set-Location D:\nexstyle-ecommerce\backend
node scripts/environment.mjs original --local-integrations
~~~

~~~powershell
# Frontend terminal
Set-Location D:\nexstyle-ecommerce\frontend
$env:VITE_API_BASE_URL = 'http://localhost:5000/api'
node node_modules/vite/bin/vite.js --host localhost --port 5173 --strictPort
~~~

Open http://localhost:5173. Health: http://localhost:5000/api/health. Reservation worker starts with backend. Guard rotates local signing secrets, so sign in again. Read-only demonstration requires separate enforced access (normal startup permits writes). Ctrl+C in owned terminals to shut down, preserve MySQL and resources. Optional sandbox mode and exact existing ngrok command are documented in the [demo runbook](docs/graduation-demo-checklist.md). Do not start duplicate services or invite live payments/emails inadvertently.

## Visual Search and Recommendation

Pinned local Xenova/clip-vit-base-patch32, revision 6ef1ebc8b0766a7a8d11b146462c99cdf74dd22d, q8 CPU, Transformers.js 4.3.0 and ONNX Runtime Node 1.30.0. Keep compatible backend/.visual-search/model and profile-specific catalog-index.json. Setup/refresh only if explicitly approved and needed, with existing model and index protected. [Setup](docs/setup.md#4-visual-search-model-and-index).

Recommendation combines behavioral weights, time-decayed metadata preferences, customer popularity, rating, product recency and featured status. Eligible paid-order purchase signals and per-customer/product/action/day grouping protect signal integrity. No training, collaborative filtering or CLIP embeddings used. Read the [technical chapter](docs/intelligent-algorithms.md) for formulas and separate synthetic/live quality results.

## Privacy, recovery and distribution

Local .gitignore excludes environment secrets, installed libraries, many generated assets and ignored runtime evidence. Existing tracked uploads, backup/review artifacts and historical credential must be reviewed before distribution. Do not publish the raw working directory, unreviewed Git history, private DB backups, user/profile media, support files or session evidence. Keep pinned models and matching indexes available locally. For authorized recovery, use private backup/restore procedures rather than blanket git reset/clean. The manual Admin seed requires explicit ADMIN_SEED_PASSWORD and creates only a missing administrator.

Use the [graduation demo checklist](docs/graduation-demo-checklist.md) for a 10–15 minute presentation with the current original catalog and explicit approval for mutations. Earlier testing databases are preserved and incompatible with the latest schema until separately reviewed.

## Maintainer

Pav Vichet — Full-stack developer.
