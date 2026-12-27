# NexStyle visual search — operation and demonstration

> **Current release note (Step 12B).** Step 12A verified a populated original index covering all 11 eligible products and 41 readable eligible photos, all pinned model checksums and no active locks. Use [Intelligent algorithms](intelligent-algorithms.md#1-visual-search-pretrained-clip-vit-b32) for current architecture and benchmark results, and [Setup](setup.md) for guarded startup. Historical examples and earlier index counts below retain their recorded scope.

This feature uses the pretrained CLIP image encoder locally. It does not train a new model, use filenames/descriptions as embeddings, or change the personalized recommendation algorithm.

## Model and dependencies

- Current exact direct dependencies: @huggingface/transformers 4.3.0, sharp 0.35.5 and multer 2.5.0. The lockfile is authoritative.
- Model: Xenova/clip-vit-base-patch32, quantized vision encoder (q8), CPU.
- Revision: 6ef1ebc8b0766a7a8d11b146462c99cdf74dd22d.
- Model license: MIT. Transformers.js: Apache-2.0; Sharp: Apache-2.0.
- Artifact: onnx/vision_model_quantized.onnx, 89,117,001 bytes.
- SHA-256: 583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299.
- Configuration files: config.json (4,524 bytes), preprocessor_config.json (520 bytes).
- Output: 512 numbers, L2-normalized. Score is cosine similarity, not probability or measured accuracy.
- Sources: https://huggingface.co/Xenova/clip-vit-base-patch32 and https://huggingface.co/docs/transformers.js/v3.8.1/tutorials/node

Current operations use the completed Step 6G pipeline. Historical installation and audit figures later in this document describe their dated phases, not a fresh audit or instructions to downgrade. See [setup](setup.md), [testing](testing.md) and the [evidence locator](development-evidence.md).

## Current pipeline and administration

Index compatibility includes the pinned model/revision, 512 dimensions, Transformers.js 4.3.0, ONNX Runtime Node 1.30.0, Sharp 0.35.5, libvips 8.18.7 and preprocessing version/config fingerprint. Incompatible vectors must not be relabeled or reused. Unchanged images are reused only within a matching pipeline.

Administrators can open Visual Search Management to inspect readiness, coverage, skipped images and refresh state, then explicitly refresh after saving approved photos. Refresh is asynchronous, permits one rebuild at a time and coordinates inference resources. Failure preserves the previous valid index. Image search may pause during refresh; ordinary shopping remains available.

## Setup and refresh

Use PowerShell from D:\nexstyle-ecommerce\backend:

~~~powershell
# Existing installation: do not reinstall or downgrade for routine operation.
# For a separately approved fresh setup, use the committed lockfile with npm ci.

# Optional model verification/download only if approved and needed.
# Reuses files whose pinned SHA-256 matches:
node scripts/visual-search-model.mjs

# Safe to rerun; catalog SELECTs only, unchanged embeddings reused:
node scripts/build-visual-index.mjs
~~~

The builder reads backend/.env directly, rejects other database targets, verifies the known local MySQL server UUID and executes its catalog query in a read-only transaction. It currently supports the verified local ecommerce_recommendation database on port 3306 only. A different deployment needs an explicitly reviewed target, not a bypass of this check.

Runtime files are in backend/.visual-search/, ignored by Git. The index is JSON with model/revision/preprocessing identity, image/product IDs, image URL, SHA-256 content fingerprint, normalized vectors and build summary. Rebuild after adding or changing genuine product photos. New catalog images are not automatically embedded during a request. Removed relationships, missing files and changed bytes are excluded at query time even before rebuilding.

The builder uses a lock file to prevent concurrent rebuilds. A temporary file is flushed and renamed over the old index; it never deletes the valid index first. If interrupted, preserve the old index. Verify the PID in catalog-index.json.lock is no longer running before removing only that abandoned generated lock and rerunning the builder. Never delete product uploads or database records for recovery.

Missing or corrupted images are skipped. Model failures abort a rebuild instead of replacing a valid index with incomplete inference results. Model downloads are explicit; live requests run with remote model access disabled.

## Running and demonstrating

Reuse the running frontend/backend. After a future source update, stop only the verified NexStyle backend and start it from backend using:

~~~powershell
node --env-file=.env src/server.js
~~~

Use npm run dev from frontend only if its existing Vite instance is not already running.

1. Open http://localhost:5173/visual-search, or click the camera beside keyword search (also visible on mobile).
2. Select or drop a JPEG, PNG or WebP clothing photo. A garment-only photograph is sufficient.
3. Click **Find similar products**. Observe the preview and processing message.
4. Review the ranked product cards and decimal cosine scores.
5. Click a product card to open the existing product-detail page.
6. Replace or clear the query image. Keyword search continues to work separately.

For a reproducible functional demonstration, use existing files:
- backend/uploads/products/1781686832500-910618396.jpg — Graphic Sweater (product 18).
- backend/uploads/products/1781707369663-450605859.jpg — Graphic Off-Shoulder T-shirt (product 19).

These photographs are already in the index. Explain clearly that identical-image retrieval is a functional check. Do not present it as evidence of general accuracy.

## API and resource protection

POST /api/visual-search?limit=8, multipart/form-data with exactly one file named image. Limit must be an integer from 1 to 24. No remote query-image URL is accepted. Success returns success, products and metadata; product money uses the existing numeric serialization. Each product includes similarity and matchedImageId.

The maximum similarity across each product's indexed images determines its score. Product ID ascending breaks tied product scores; image ID breaks tied image scores. Current isActive, parent stock and positive size stock are required; removed products cannot appear.

Uploads are memory-only, at most 5 MB, with supported extension/content correspondence, existing container validation and complete Sharp decoding. Images are limited to 16 megapixels and 12,000 pixels per axis; animation and active content are rejected. EXIF orientation is applied, images become RGB, and the pinned CLIP processor supplies the same resizing/cropping/normalization for catalog and queries.

One lazy child process runs native inference with two intra-op threads, one inter-op thread, a 256 MB JavaScript heap limit and a queue of at most two waiting jobs. This heap limit is not a native-memory cap. Native memory was measured separately. A new worker requires 512 MiB currently free RAM. Jobs have a 30-second total deadline, including queue wait; timeout terminates only the owned worker. Idle workers unload after 60 seconds. Three HTTP requests at most are admitted before multipart parsing, and slow uploads have a 15-second deadline. Rate limit: 12 requests per five minutes per IP, process-local.

The process-local limiter resets after restart and is not shared across backend instances. The intended configuration is one local backend instance. No trust-proxy setting was changed. Model/index failures return a controlled 503; ordinary startup, health, checkout and recommendations do not load the model. Uploaded query bytes are not written to disk, logged or sent to another service.

## Historical Step 6B verification — November 27, 2026

Environment: Windows x64, Node 22.17.0, Ryzen 7 4800H, 7.4 GiB RAM.

- Hardware gate: native dependencies loaded; real finite 512-dimensional vectors; L2 norm approximately 1.
- Gate initialization: 738 ms; image decode/inference checks 182–237 ms; peak RSS about 464 MiB; minimum remaining system memory about 498 MiB.
- Initial index: six images, two products, 68,880 bytes; 31 placeholder/external entries skipped.
- Initial build: 3,024 ms. Rebuild: six reused, zero generated, 40 ms.
- Final focused backend suite: 17 passed, including valid multipart HTTP inference, invalid uploads, model/index failures, queue timeout, availability and persistence.
- Frontend build and targeted lint passed.
- Fresh unauthenticated Chromium browser: real desktop and mobile image upload, ranked results, product navigation, clear, invalid-file feedback and keyword navigation passed; no page exceptions or horizontal overflow. Empty and 503 UI states used explicitly controlled responses.
- Browser search response timing: 1,420 ms cold; 185 ms warm.
- Separate six-photo evaluation: warm requests 142–178 ms; model inference 87–140 ms; first request 1,298 ms. Worker peak observed during that evaluation: 349 MiB.

Example retrieval:

| Query | Indexed comparison | First result | Cosine | Other product cosine |
|---|---|---|---:|---:|
| Sweater front, image 37 | Identical image included | Graphic Sweater | 1.000 | 0.731 |
| Sweater front, image 37 | Query fingerprint excluded | Graphic Sweater, alternate image 39 | 0.914 | 0.731 |
| Sweater full-body, image 38 | Query fingerprint excluded | Graphic Sweater, alternate image 39 | 0.735 | 0.621 |
| Off-shoulder back, image 40 | Query fingerprint excluded | Graphic Off-Shoulder T-shirt, image 41 | 0.777 | 0.700 |
| Off-shoulder front, image 41 | Query fingerprint excluded | Graphic Off-Shoulder T-shirt, image 42 | 0.852 | 0.731 |

All six identical-image checks and six leave-one-image-out alternate-view checks ranked their own product first. Alternate views come from the same catalog photo shoots; these are not independent customer photographs. Only two products are represented, both light-colored tops. No general accuracy percentage is justified. Faces, backgrounds, pose and other clothing can influence generic CLIP similarity. No independent customer-photo benchmark was supplied.

The browser exposed a new multipart parts-limit defect, corrected with a valid HTTP-upload regression assertion. A React preview-effect lint finding was corrected. An ambiguous test locator and a restart-log filename collision were test/activation issues, not outstanding product defects; the backend was restored and the browser journey completed.

## Focused commands and evidence

~~~powershell
# From repository root:
node --test backend/tests/visual-search.test.js

# From frontend:
npm exec --no -- eslint src/pages/customer/VisualSearch.jsx src/api/visualSearchApi.js src/components/layout/Navbar.jsx src/routes/AppRoutes.jsx
npm run build
~~~

Evidence: D:/nexstyle-development-archive/20261128-step7b-001/phases/visual-search-step6b-20261127/.
Read hardware-gate.json, model-artifacts.json, dependency-diff.json, retrieval.json, browser.json, screenshots and REPORT.md. Existing commerce/security/recommendation suites were not rerun.

## Limitations and recovery

- The other catalog products have external/random placeholders, so they are intentionally not indexed. Adding real product photos requires normal authorized catalog maintenance, followed by an index rebuild.
- This is approximate visual resemblance, not exact item identification, clothing classification, fit prediction or a recommendation-accuracy claim.
- No similarity threshold is calibrated; a nonempty eligible catalog can return weak matches. Check scores and product details.
- If the feature returns 503, verify model files/index exist, free enough memory without terminating unrelated applications automatically, wait for the queue/rate window, and retry. Keyword search remains available.
- Rebuilding the index is required after legitimate catalog additions. A fresh backend automatically reads the persisted index.
- No query-image retention, Prisma migration, VNPay change, monetary calculation change, or personalized-scoring change was introduced.

## Step 6C catalog preparation

See [catalog coverage, photo approval and refresh procedure](visual-search-catalog.md) and [evaluation template](visual-search-evaluation.json). No product/image records or photos were replaced. Six indexed images still cover two products.

Admin saves that recreate image IDs now retain searchability for identical bytes at the same current product URL; results return the current image ID. Removed or changed photos remain excluded until the appropriate refresh. A running backend must load this service update; the Step 6C activation record confirms a healthy restart. The explicit index command remains administrator/operator controlled; no customer request rebuilds the index.

The drag-and-drop picker now synchronizes its native filename with the preview and clears invalid selections. Six new synthetic synchronization tests and focused browser selection checks passed. See the catalog document for production dependency advisory limitations and outstanding photo approvals.

## Step 6D — administrator index management

Sign in normally as ADMIN and open **Admin → Visual Search**, or /admin/visual-search. The page uses GET /api/admin/visual-search for live status and POST /api/admin/visual-search/refresh to request a refresh. Both endpoints use the existing token authentication and database-backed ADMIN role check; STAFF, CUSTOMER, disabled users and unauthenticated requests are rejected. Refresh accepts no paths, URLs, commands or options and is limited to six requests per minute.

The page shows pinned model identity/revision, SHA-256-verified artifact readiness, loaded/on-demand and memory state, catalog and available-product counts, indexed products/images, current eligible indexed products, coverage ratios, last successful publication time, bytes, skipped-image reasons and refresh progress/errors. Indexed counts describe the last published file; current eligible counts recheck live availability, image relationships and content fingerprints. Coverage is an indexing statistic, never AI accuracy.

Refresh responds 202 immediately, then the existing builder runs asynchronously. Progress counts processed, generated, reused and skipped images. A five-minute overall budget is checked between items and before publication; each inference retains its existing 30-second timeout. The previous valid index stays available on any overall refresh failure. Successful publication remains temporary-file + flush + atomic rename, and subsequent searches load that file without restarting.

### Resource coordination and recovery

- Administrator and CLI refreshes share catalog-index.json.lock. Exclusive file creation permits one builder; duplicates return 409. Other processes cannot steal its lock.
- Search requests are temporarily rejected as busy while a build lock exists. Already admitted work may finish through the same bounded worker queue.
- Every native inference worker holds the shared inference.lock for its entire lifetime, including idle time. This prevents a CLI/second backend from loading another model while the first holds memory. A CLI needing new inference may fail busy while the backend worker is loaded; wait for its 60-second idle unload, then retry.
- If the process crashes, an abandoned lock deliberately fails closed. An operator must inspect its PID and verify the owning builder AND inference child are no longer running before removing only the corresponding generated lock. The UI never deletes locks or accepts filesystem inputs.
- Last successful refresh is durable in the index. In-progress counters and last-attempt errors are process-local. After an interrupted restart, a remaining lock is shown as external/interrupted and requires inspection. No background service or database migration was added.
- Do not terminate unrelated processes or delete images/indexes for recovery. Ordinary checkout/authentication/recommendations do not load the model.

### Product image controls

New uploads now append to explicitly retained photos. Existing thumbnails remain visible while files are selected. “Remove from product” removes only the pending association from the form; it takes effect after Save. Clearing selected uploads leaves retained photos intact. Selection checks allow at most ten new JPEG/PNG/WebP files, at most 5 MB each; backend content validation remains authoritative. Original image files are not deleted.

No product edit was submitted to the real catalog in this task. Names, prices, brands, inventory and historical records remain unchanged. Photo-to-product mapping still needs owner approval before actual maintenance. The existing product-save operation also submits its normal catalog/size fields; this was not redesigned into a photo-only business API.

### Verification

- Twelve new backend tests passed in focused batches: actual authentication/role middleware with in-memory users, status accuracy, immediate acceptance/duplicate 409, CLI exclusion, worker lease across processes and child exit, incremental reuse, failure/budget preservation, interrupted lock visibility and next-search publication visibility.
- One real management-service refresh against the verified local catalog succeeded: 37 image rows processed, 6 reused, 0 generated, 31 skipped; 18 catalog products, 2 indexed products, 2 currently eligible indexed products, 68,880 bytes. Only read/query operations touched the database; the generated index was refreshed.
- Browser checks used actual React, login/token/role middleware and index manager, with a temporary loopback API and explicitly synthetic in-memory account/catalog. All usual backend requests were intercepted in that fresh browser context. Desktop/mobile management, progress, disabled duplicate action, successful reuse, failed-publication feedback/preservation, retained-photo removal plus append payload, and invalid-photo feedback passed. No real account credentials or catalog writes were used.
- Initial photo test failure was a fixture endpoint mismatch (/uploads/products versus /uploads/multiple/products), corrected in the followup without changing production behavior. An initial mobile screenshot captured the sidebar transition; the settled view had no overflow.
- Frontend targeted lint and production build passed. No complete commerce/security/recommendation/visual-search suites were repeated.
- Live backend health passed after activation; GET status and POST refresh without authentication both returned 401. A real owner-authorized admin login remains a manual check; synthetic browser evidence is not presented as a live-account test.

### Historical Step 6D remediation proposal (superseded by Step 6G)

Installed versions remain Multer 2.2.0, Sharp 0.34.5 and Transformers.js 3.8.1. No install, upgrade, audit fix or package-lock change was performed.

| Dependency/advisory | Applicability to current code | Smallest remediation / compatibility |
|---|---|---|
| Multer crafted field-name / array-index parsing DoS, affected <2.3.0 | Generic authenticated uploads allow ten text fields; the affected append-field path is present. Public visual search has fields:0, narrowing that particular route's exposure. No attack was sent to the running backend. | 2.3.0 fixes the applicable parsing issues; Node >=10.16 supports the installed Node 22.17.0. This is a 2.x update. |
| Multer aborted disk writes / file descriptors | Both upload parsers use memoryStorage, not diskStorage. The documented disk-storage prerequisite is absent. | 2.3.0/2.4.0 fix those advisories; they are not reasons to claim current disk-write exploitation. |
| Multer asynchronous fileFilter bypass / pending-callback crash | Both fileFilter callbacks are synchronous; the documented prerequisite is absent. | 2.5.0 clears all previously listed Multer advisory ranges and is a reasonable conservative 2.x approval candidate; not required solely for the current synchronous-filter issue. |
| Sharp/libvips, libheif and librsvg | Installed native libraries include vips 8.17.3, heif 1.20.2 and rsvg 2.61.2 and match affected package ranges. The application validates only JPEG/PNG/WebP before native decode; GIF/TIFF/VIPS/HEIF/SVG are rejected. Documented HEIF/SVG RCE conditions additionally target glibc Linux, not this Windows host. Exploitability of those specific decoder paths was not demonstrated here. | Sharp 0.35.5 clears all three listed ranges and requires Node >=20.9.0 (current Node satisfies this). Cross-0.x compatibility is NOT yet verified. |

Sharp cannot be remediated transitively by changing only the root version: Transformers.js 3.8.1 declares sharp ^0.34.1. A minimal proposed package-only approach is root Sharp 0.35.5 plus an explicitly approved, narrowly scoped override for Transformers.js's Sharp dependency, followed by native loading, image decoding/preprocessing and one real embedding/retrieval compatibility check. Otherwise select a compatible Transformers release separately. Do not silently upgrade the entire inference stack. Rebuild the image index if an approved decoder/preprocessing change materially changes embeddings.

Maintainer sources:
- [Multer field parsing](https://github.com/expressjs/multer/security/advisories/GHSA-wc9g-mqfw-jrwm)
- [Multer disk-storage leak](https://github.com/expressjs/multer/security/advisories/GHSA-qfvm-cv95-jqjf)
- [Multer orphaned disk writes](https://github.com/expressjs/multer/security/advisories/GHSA-3pph-fpjx-jg34)
- [Multer asynchronous filter](https://github.com/expressjs/multer/security/advisories/GHSA-q7qp-rjg7-q26m)
- [Sharp/libvips](https://github.com/lovell/sharp/security/advisories/GHSA-f88m-g3jw-g9cj)
- [Sharp/libheif](https://github.com/lovell/sharp/security/advisories/GHSA-rgj7-g3m4-5g8c)
- [Sharp/librsvg](https://github.com/lovell/sharp/security/advisories/GHSA-wq5f-xc86-pv6w)

Step 6D evidence: D:/nexstyle-development-archive/20261128-step7b-001/phases/visual-search-step6d-20261127/.

## Historical Step 6E — targeted dependency remediation

Multer is now pinned to **2.5.0**. Its Node >=10.16 engine supports this Windows x64 / Node 22.17.0 installation. The working lockfile changed only Multer 2.2.0 → 2.5.0 and removed its unused buffer-from, concat-stream and typedarray dependencies. No unrelated package version changed.

The first field-parsing advisory affects <2.3.0; the later pending asynchronous-filter advisory affects >=2.0.0 <2.5.0. Current upload filters are synchronous and memory-based, but the patched release also resolves applicable field parsing. Existing validation, limits, permissions, cleanup and response contracts were preserved.

### Sharp investigation and remaining approval

A separate ignored dependency environment installed Sharp 0.35.5 alongside unchanged Transformers.js 3.8.1 without overrides. Node reported Sharp 0.35.5 / libvips 8.18.7 for the new root package and Sharp 0.34.5 / libvips 8.17.3 under Transformers. Sharp 0.35.5 supports Node >=20.9.0; its standalone JPEG decoding and RGB conversion worked on Windows x64. The mixed tree reproduced a native error in the nested decoder: "colourspace: parameter space not set". The attempted mixed-tree CLIP pipeline did not complete; no compatible new embedding is claimed for it.

All published Transformers.js 3.x dependency declarations inspected still require Sharp ^0.34.1 or an older range. Thus a root-only Sharp upgrade neither remediates the full tree nor establishes a supported configuration. No working Sharp upgrade or forced override was applied. Transformers.js 4.3.2 declares Sharp ^0.35.4, which admits 0.35.5, but moving the application to that major release requires separate approval and focused model/API/preprocessing compatibility verification. The selected CLIP model/revision has not changed.

### Implemented mitigation

The inference worker applies Sharp's documented native-loader allowlist before loading Transformers.js: all VipsForeignLoad operations are blocked except JPEG, PNG and WebP Buffer loaders. Raw RGB operations remain supported. This supplements the existing container/size/dimension validation and prevents GIF/TIFF/VIPS/HEIF/SVG and filesystem decoders from being used by this worker. Both application and Transformers resolve to the same Sharp instance in the working tree; this was verified.

This is a runtime restriction, **not a patched Sharp/libvips installation**. npm correctly continues to flag Sharp 0.34.5 and Transformers.js through Sharp. Risks in permitted decoder/processing operations are not eliminated by an allowlist; a supported full-tree patch remains pending. The libraries were not declared completely secure.

### Targeted verification and actual outcomes

- Existing affected upload regression: PASS for valid/invalid batches, 5 MB size/count restrictions, generated filenames and homepage authorization. Its initial invocation safely refused to run without the required disabled DATABASE_URL; rerun with that guard passed before any database access.
- Four new dependency checks: PASS for native format allowlist, shared Sharp instance, controlled multipart errors/authentication and real CLIP compatibility. One initial assertion assumed rejected native formats must say "blocked"; Sharp actually returns "unsupported image format" when no allowed loader matches. The fixture was first proven decodable, and rejection remained required; only the documented error-message expectation was corrected, then that one check passed.
- Restricted working CLIP output: 512 finite dimensions; norm 1.0000000000000002; cosine to stored embedding 0.9999999999999998; maximum absolute coordinate difference 1.11e-16. Existing embeddings remain compatible; a complete rebuild was unnecessary.
- Working worker initialization: 1,946 ms; measured inference: 206 ms; total worker job: 2,249 ms; peak RSS: 363 MiB. These are observations, not latency guarantees.
- One live visual-search request after activation: HTTP 200, 1,747 ms end-to-end; server inference 147 ms; product 18 ranked first at cosine approximately 1, followed by product 19 at 0.731.
- One incremental index refresh: PASS, 6 reused / 0 generated, 31 unsupported URL rows skipped, 45 ms, 68,880 bytes. Existing photo mappings and vectors were preserved.
- Backend restarted under verified ownership and health passed. No frontend files changed, so frontend/browser/full commerce/security/recommendation suites were not repeated.

Production audit before → after: 16 → 15 affected package entries; high 10 → 9, moderate 5 → 5, critical 1 → 1. Multer is absent from the after-audit findings. Sharp remains at backend/node_modules/sharp, also reached through @huggingface/transformers. Other audit findings are outside this targeted scope.

Recovery evidence: D:/nexstyle-development-archive/20261128-step7b-001/phases/visual-search-step6e-20261127/before/ contains pre-change package.json, package-lock.json and worker snapshots. The original model/index are retained; index-before.json preserves the pre-refresh index. No rollback was executed. Any dependency recovery should use these reviewed manifests and the existing pinned artifacts, not a Git reset or broad audit fix.

Sources: [Multer field parsing](https://github.com/advisories/GHSA-wc9g-mqfw-jrwm), [Multer asynchronous filter](https://github.com/expressjs/multer/security/advisories/GHSA-q7qp-rjg7-q26m), [Sharp advisory](https://github.com/advisories/GHSA-f88m-g3jw-g9cj), [documented decoder blocking](https://sharp.pixelplumbing.com/api-utility/#block).


## Step 6G pipeline migration (2026-11-28)

The active backend pins Transformers.js 4.3.0, Sharp 0.35.5 (libvips 8.18.7), and proxy-addr 2.0.8; Multer remains 2.5.0. The unchanged CLIP model uses ONNX Runtime Node 1.30.0. All six catalog embeddings were regenerated together. Model metadata now includes the pinned model revision, dimensions, preprocessing identifier/configuration hash, and inference-library versions. Old-pipeline indexes are rejected, and the lazy worker checks its installed versions before inference. Fingerprints remain reusable within the matching pipeline only.

Use the existing command `node scripts/build-visual-index.mjs` from backend for normal incremental refreshes; the first post-migration refresh reused six vectors and generated zero. An incompatible index must be migrated as a separate candidate, not relabeled or reused. Keep dependency/source snapshots and their matching index together for recovery. After an npm ci recovery, generate the Prisma client from the unchanged local schema before startup; generation does not apply migrations.

Six identical-image checks and six leave-one-view-out checks ranked the expected product first in the two-product catalog. These are functional checks, not general retrieval accuracy. The live cold request measured 5,987 ms including 429 ms inference; model initialization and constrained host resources affect latency. Detailed measurements, the initial startup failure/recovery, final audit and preserved snapshot are in backend/commerce-baseline/.runtime/visual-search-step6g-20261127/.
