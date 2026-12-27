# NexStyle — Final technical documentation

Computer Science graduation project, Hanoi University of Science and Technology (HUST).

**Baseline:** current local working tree on main, commit cb2e2d4e41c22be31afe899a2594a30487aca740 plus the existing uncommitted implementation. Step 12A (21 December 2026) established local demonstration readiness subject to operator preflight. Step 12B is a source and evidence documentation pass. No schema, application code, database data, model, index, environment or service was changed, and no system tests were repeated.

## Documentation index

| Document | Purpose |
| --- | --- |
| [System architecture](system-architecture.md) | System context, component/deployment diagrams, technology and version inventory, security boundaries and data flow |
| [Use cases](use-case-specification.md) | Actors, overall PlantUML diagram, formal association/include/extend table and grouped specifications |
| [Database design](database-design.md) | Logical ERD, 27-model dictionary, complete physical FK relationship list, constraints and UML reconstruction notes |
| [Workflow diagrams](workflow-diagrams.md) | Ten principal workflows in Mermaid sequence and activity/flowchart notation |
| [Intelligent algorithms](intelligent-algorithms.md) | Source-verified CLIP inference, recommendation scoring, evidence, limitations and evaluation |
| [API reference](api-reference.md) | Mounted API groups, exact routes, access guards, key request/response contracts and error conventions |
| [Installation and operations](setup.md) | Guarded setup, migrations, AI resources, external integrations and service startup |
| [Repository README](../README.md) | Entry point, feature summary, requirements and safe local startup |
| [Final system acceptance](final-system-acceptance.md) | Historical and subsequent verification, current release readiness, measurements and risks |
| [Graduation demo checklist](graduation-demo-checklist.md) | 10–15 minute runbook, safe original catalog usage and backups/fallbacks |

Diagrams are editable text. The Mermaid and PlantUML fences preserve source for compatible editors. Use the actor IDs, use-case relationships, FK mapping table and sequence participants as reconstruction guides for a UML tool. The database diagrams describe the logical application schema, with documented physical-schema exceptions. Data and measurements are anonymized aggregates or synthetic evidence.

## Source precedence and reconciled inconsistencies

| Earlier statement or ambiguity | Current source-authoritative interpretation |
| --- | --- |
| Setup and older final-testing guides described 29 migrations and an isolated demo catalog. | Repository has 33 migrations. Step 12A verified original schema at 33 and both old isolated databases at 29, so their guards refuse current startup. |
| Earlier recommendation guide used the latest 150 raw events and counted all order lines. | Current recommendation-signals.js groups nonpurchase signals by Vietnam business day, selects latest 150 effective signals and derives purchases from eligible paid orders, excluding staff/admin popularity. Raw history remains available for historical reporting. |
| Older visual-search evidence showed an empty/partial original index and stale lock. | Step 12A found 11/11 eligible products and 41/41 eligible photos covered, all model pins verified, no locks. Earlier reports retain their measured historical conditions. |
| Earlier support report described separate notification persistence and/or file attachments. | Current support.service.js wraps ticket creation, customer replies and operator replies and their corresponding in-app notifications in transactions. Messaging is JSON text only. Submission-key columns and SupportAttachment remain unused by active support flow. No outbox or idempotency key is applied to text submissions. |
| Some older payment UI/schema documentation includes KHQR or VISA. | PaymentMethod enum retains those values. createOrderService accepts COD and VNPAY only. No implemented KHQR/VISA checkout or automated refund workflow is claimed. |
| Earlier reports used updatedAt/paidAt as proxies or indicated completion time unavailable. | Current completedAt records SHIPPED → COMPLETED with database clock. Historical nulls remain excluded. Daily reporting aggregates by separate event timestamps. |
| Staff Products, Promotions, Reports or VIEW_NOTIFICATIONS originally limited or separate. | Current Staff management pages reuse Admin components with grant-controlled route/API access. VIEW_NOTIFICATIONS remains a permission catalog entry and grants no classified event access by itself. |
| Earlier descriptions may imply all public product reads are active-only. | The public list is active-only, but getProductByIdService searches by ID without an isActive condition. Checkout and intelligent retrieval validate availability. Direct detail visibility is a documented current limitation. |
| Earlier UI descriptions may use /staff/promotions. | Canonical Staff path is /staff/promos. /staff/promotions redirects there. |
| Some role descriptions imply every customer-facing endpoint enforces CUSTOMER. | Actual routes often require authentication and owner-scoped service checks, not a role predicate. The Use Case specifications describe intended actors, while the API reference states the actual guard. Admin role bypass applies to requirePermission/requireAnyPermission. |
| Historical inventory totals, product IDs, schema checksum and security reports vary by phase. | Use Step 12A's verified current counts, and preserve the historic checksum exceptions, archive tables and index-name difference. No new database check was made in Step 12B. |

### Authoritative source anchors

- [Prisma schema](../backend/prisma/schema.prisma) and [migrations](../backend/prisma/migrations/)
- [Backend app route mounting](../backend/src/app.js), [routes](../backend/src/routes/), [controllers](../backend/src/controllers/), [services](../backend/src/services/)
- [Frontend route tree](../frontend/src/routes/AppRoutes.jsx), [API clients](../frontend/src/api/), [contexts](../frontend/src/context/)
- [Guarded environment configuration](../backend/scripts/environment-profile.mjs), [startup](../backend/scripts/environment.mjs), [storage](../backend/src/config/storage.js)
- [Backend lockfile](../backend/package-lock.json), [frontend lockfile](../frontend/package-lock.json)
- [Acceptance evidence index](final-system-acceptance.md), [development evidence locator](development-evidence.md)

The final acceptance figures are historical 20/20 integrated cases and 10/12 original-data checks. Later UAT and algorithm integrity changes have separate focused evidence. This package does not create a new comprehensive acceptance score. Technical requirements, use cases and diagrams describe implemented capabilities, with exception paths and limitations made explicit.

## Documentation changes and source consistency checks

New editable chapters: technical-documentation.md, system-architecture.md, use-case-specification.md, database-design.md, workflow-diagrams.md, intelligent-algorithms.md and api-reference.md.

Updated existing files: root README.md, docs/setup.md, docs/recommendation-system.md, docs/visual-search.md, docs/final-system-testing.md and docs/final-system-acceptance.md. Older algorithm and testing documents have historical notices. The acceptance document has the source-confirmed support transaction wording corrected. Raw reports and prior result files remain untouched.

Static documentation cross-checks: all 27 Prisma models appear in the dictionary, all 34 declared relation field mappings in the FK table, all 137 registered router method/path pairs in the API reference (plus health/static access separately). Ten sequence and ten companion activity/state diagrams are supplied. All 266 relative evidence/source references in the edited documents resolved to local paths in the verification pass. Mermaid/PlantUML diagram sources were checked for fences and structure, not rendered in this environment (no local renderer was available). Existing database and application services were not exercised or modified.
