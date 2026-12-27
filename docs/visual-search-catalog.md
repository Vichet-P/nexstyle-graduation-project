# Visual-search catalog preparation — Step 6C

> Cleanup note: Photo mapping still requires approval. Advisory counts and dependency discussions below describe historical Step 6C findings; current versions and operations are in [visual-search.md](visual-search.md). See [development-evidence.md](development-evidence.md) for private evidence locations.


Inspection: 27 November 2026. Operational catalog preparation, not a claim of retrieval accuracy.

One read-only inspection verified the local ecommerce_recommendation database on port 3306 and its expected server UUID. No product, image, stock, behavior, order, payment, or other application records were changed by this task.

## Coverage

18 products; 37 image records; 31 external placeholder images; six genuine local images attached to two products. Eight products currently satisfy active + positive parent stock + at least one positive size stock. Only products 18 and 19 currently have searchable indexed photos.

"Available" below means the existing application eligibility rule; it does not certify that historical parent/size stock totals agree. Names, brands and categories are reproduced as stored. A blank brand is not inferred from the name.

| ID | Product | Category | Brand | Images | Genuine local | Placeholders | Availability | Visual eligible | Image requirements |
|---:|---|---|---|---:|---:|---:|---|---|---|
| 2 | Nike Oversize Tee | T-Shirts | Not recorded | 2 | 0 | 2 | Available | No | Front/back/detail; exact item and brand confirmation |
| 3 | Nike Oversize Golden | T-Shirts | Not recorded | 2 | 0 | 2 | Available | No | Front/back/detail; distinguish from ID 2 |
| 4 | Addidas Oversize Golden | T-Shirts | Not recorded | 2 | 0 | 2 | No available sizes | No | Front/back/detail; no available sizes |
| 5 | Addidas Oversize Golden | Shirts | Nike | 2 | 0 | 2 | No available sizes | No | Confirm brand/name mismatch; then shirt views |
| 6 | Adidas Golden Diamond | Shirts | Nike | 2 | 0 | 2 | No available sizes | No | Confirm brand/name mismatch; then shirt views |
| 7 | Adidas Golden Diamond | Shirts | Adidas | 2 | 0 | 2 | Available | No | Priority: shirt front/back/detail |
| 8 | Adidas Silver | T-Shirts | Adidas | 2 | 0 | 2 | No available sizes | No | Tee front/back/detail; no available sizes |
| 9 | Puma Silver | T-Shirts | Puma | 2 | 0 | 2 | No available sizes | No | Tee front/back/detail; no available sizes |
| 10 | Air Max 90 | Sneaker | Nike | 2 | 0 | 2 | Available | No | Priority: identify SKU/colorway; front/side/heel |
| 11 | Air Max 90 | Sneaker | Nike | 2 | 0 | 2 | Available | No | Priority: identify distinct SKU/colorway; front/side/heel |
| 12 | Air Max 90 | Sneaker | Nike | 2 | 0 | 2 | Available | No | Priority: identify distinct SKU/colorway; front/side/heel |
| 13 | Air Max 91 | Sneaker | Nike | 2 | 0 | 2 | Inactive | No | Identify SKU/colorway; currently inactive |
| 14 | Oversized Cotton T-Shirt | Women | UrbanWear | 2 | 0 | 2 | No available sizes | No | Tee front/back/detail; no available sizes |
| 15 | Classic Denim Jacket | Men | DenimCo | 2 | 0 | 2 | No available sizes | No | Jacket front/back/detail; no available sizes |
| 16 | Summer Floral Dress | New Arrivals | StyleBloom | 1 | 0 | 1 | No available sizes | No | Full dress front/back/detail; no available sizes |
| 17 | Basic Black Hoodie | Sale | StreetBasic | 2 | 0 | 2 | No stock / available sizes | No | Hoodie front/back/detail; currently unavailable |
| 18 | Graphic Sweater | T-Shirts | Not recorded | 3 | 3 | 0 | Available | Yes | Retain 3 photos; independent query photo needed |
| 19 | Graphic Off-Shoulder T-shirt | T-Shirts | Not recorded | 3 | 3 | 0 | Available | Yes | Retain 3 photos; independent query photo needed |

## Photograph priorities and approval

1. First: product 7, then verified distinct products among 10/11/12, then 2/3. These six products already meet availability rules and would expand coverage from two to eight.
2. Product 7 adds a shirt category. Products 10/11/12 add footwear but share the same recorded name: identify each actual SKU/colorway before mapping photos. Do not assume they are duplicates or share photographs.
3. Products 15 (jacket), 16 (dress), 14 (tee) and 17 (hoodie) offer category variety later. They currently lack available sizes or stock. Photographs alone cannot make them eligible; inventory/activation decisions require separate authorization.
4. Products 5/6 have Nike recorded as brand despite Adidas/Addidas in their names. Obtain owner confirmation before assigning any images. Do not automatically edit their names or brands.
5. Aim eventually for 15–20 genuine products with two or three photographs each (30–60 catalog photos), subject to real assets and valid catalog availability. There are only 18 existing products and eight available today; no new products or stock are proposed without a business decision.

Provide front, back and side/detail views of the exact garment or footwear SKU, preferably consistent plain backgrounds, at least roughly 800 px on the long side, JPEG/PNG/WebP, at most 5 MB and 16 megapixels. Separate customer-style query photos must be held out of the catalog index. No body measurements or selfie is required.

## Product-to-image mapping

**No new assignment or replacement is approved or applied.** Preserve every original file and image record.

| Product | Verified existing local files, under backend/uploads/products/ | Proposed action |
|---|---|---|
| 18 — Graphic Sweater | 1781686832500-910618396.jpg; 1781686832508-759292505.jpg; 1781686832515-755759944.jpg | Retain current three-image association unchanged |
| 19 — Graphic Off-Shoulder T-shirt | 1781707369654-641521468.jpg; 1781707369663-450605859.jpg; 1781707369674-559356015.jpg | Retain current three-image association unchanged |
| 7 | No verified unused asset available | Await exact-product front/back/detail photos |
| 10, 11, 12 | No verified unused asset available | Await SKU/colorway identification and separate photo mappings |
| 2, 3 | No verified unused asset available | Await exact-product front/back/detail photos; do not infer brand |
| Remaining IDs in the coverage table | No verified unused asset available | Lower priority; resolve identity/availability decisions separately |

The six unlinked uploads below are byte-for-byte duplicates of product 18's existing photos. They add no visual coverage and must not be assigned to unrelated products:

| Unlinked files | Identical existing file |
|---|---|
| 1781686532080-492638276.jpg; 1781686734776-838276042.jpg | 1781686832500-910618396.jpg |
| 1781686532095-912220115.jpg; 1781686734784-185780429.jpg | 1781686832508-759292505.jpg |
| 1781686532120-238787254.jpg; 1781686734796-19505023.jpg | 1781686832515-755759944.jpg |

Frontend p_img assets use unrelated static tutorial IDs. Their product identity and image reuse rights are unverified. Spot inspection also found that p_img28.png depicts a yellow padded jacket despite a denim-jacket label in assets.js. Do not map it to product 15, or assume a floral top is product 16's dress. No random image downloads, scraping or substitutions were performed.

For approval, supply a local asset folder and a manifest with **product ID, exact filename, view, SKU/colorway and ownership/license evidence**. Confirm the mapping before any catalog write. Existing originals and image records must be preserved; any replacement ordering/removal needs explicit agreement. An approval of this preparation document alone is not approval to invent a photo association.

## Index synchronization

The existing explicit operator command is sufficient; no new scheduler, endpoint or dependencies are needed:

~~~powershell
Set-Location D:\nexstyle-ecommerce\backend
node scripts/build-visual-index.mjs
~~~

Run after approved catalog-photo maintenance, outside the product-save request. The command verifies the local database identity, reads image rows in a read-only transaction, reuses unchanged SHA-256 embeddings, embeds new/changed files and removes obsolete entries. It skips unsupported URLs, missing files and corrupt images. Model failures abort replacement; lock + flushed temporary file + rename preserve the old valid index if rebuilding fails.

| Catalog change | Before explicit refresh | After explicit refresh |
|---|---|---|
| New image | Not searchable yet | Embedded and searchable if available |
| Same URL, changed bytes | Old embedding excluded | New content embedded |
| Removed relation/file/product | Excluded on next search | Removed from index |
| Unchanged bytes | Existing embedding reused | No new inference |
| Unchanged URL/bytes with recreated image-record ID | Same product matched; current image ID returned | Metadata remapped; embedding reused |
| Product inactive or unavailable | Excluded by current database availability check | Still excluded |

A confirmed admin-save issue was fixed in visual-search.service.js: the product form recreates image rows even when photos are unchanged. Matching now requires the current same-product URL and verified content hash rather than a stale image ID. It returns the lowest current image ID for duplicate URLs. Cross-product borrowing, removed images and changed bytes remain excluded. Product-management code and records were not modified.

No catalog index rebuild was performed in Step 6C because no new assets were approved. Customer searches do not rebuild it or block product-management requests with inference.

## Broader retrieval evaluation

After approving photos/mappings, incrementally build the index once and record its SHA-256, model revision, eligible product IDs and build summary. Use the adjacent visual-search-evaluation.json template; it intentionally has no fabricated queries/results.

- Prepare at least 10 independent photographs covering five or more genuinely different eligible products/categories if assets permit. Prefer 15–20 independent queries once the larger catalog exists; report the actual sample count.
- Assign relevant product IDs before seeing rankings. State whether relevance means the same SKU or separately adjudicated visual similarity. Use authorized photos; record provenance and permission.
- Keep query images out of indexing. Reject exact content-hash overlap; additionally inspect for crops, re-encodings or same-shoot near-duplicates. Catalog alternate views form a separate evaluation group.
- Use limit 3. Record ordered IDs and raw cosine scores, relevant-at-rank-one, relevant-within-top-three, client request latency and server search/inference time for every query. Separate cold from warm measurements. Record errors and latency rather than silently dropping failures.
- Report Hit@1 and Hit@3 as successful-query counts over a stated denominator, with separate failed-request count and relevance criterion. Optionally report median/p95 latency when sample size supports it. Do not call cosine an accuracy probability or mix exact-image checks into independent-query performance.
- No independent query assets have been supplied. Broader relevance measurements are **NOT RUN**. The six exact-image and six same-shoot alternate-view successes from Step 6B remain functional evidence only.

## Narrow fixes and verification

- Six new synthetic catalog-synchronization tests: **6 PASS**; the two new admin-row-recreation assertions failed before the fix.
- Browser reproduced a stale native filename after drag/drop. The picker now synchronizes its FileList and clears invalid selections. Fresh unauthenticated Edge checks passed for selected filename/preview, clear, invalid-file feedback/disabled submit, and desktop/mobile width. No search submission or behavior write was needed.
- Frontend lint and build: **PASS**. The lint script includes the entire frontend via its existing `eslint .` command.
- Previous inference, retrieval, commerce, security and recommendation suites were not repeated.
- Backend fix activated with a controlled restart; health passed. See Step 6C evidence for process ID and preservation audit.

## Relevant production dependency advisories

The read-only npm audit --omit=dev run reported 16 affected production dependency nodes: 10 high, five moderate and one critical. These are advisory matches, not proof every issue is exploitable in this configuration. No package version or lockfile was changed.

- Multer 2.2.0 has multipart denial-of-service advisories, including [crafted field-name parsing](https://github.com/advisories/GHSA-wc9g-mqfw-jrwm). It directly parses public visual-search uploads. Memory storage, zero text fields, synchronous file filtering and admission limits reduce some exposures but are not treated as a complete security fix.
- Sharp 0.34.5 falls in affected ranges for [libvips](https://github.com/advisories/GHSA-f88m-g3jw-g9cj), [libheif](https://github.com/advisories/GHSA-rgj7-g3m4-5g8c) and [librsvg](https://github.com/advisories/GHSA-wq5f-xc86-pv6w). The visual path validates JPEG/PNG/WebP before decoding; GIF/TIFF/VIPS/HEIF/SVG are not accepted. This reduces reachability of the documented decoder-specific issues, without certifying the pinned library as vulnerability-free. Transformers.js is also flagged transitively via Sharp.
- The critical [proxy-addr advisory](https://github.com/advisories/GHSA-jqcg-44mw-7w3h) requires particular trusted-proxy subnet settings; this application does not enable trust proxy. No new trust setting was introduced.
- Other application/transitive advisories are saved in the evidence file and were not expanded into an unrelated security phase.

A separately approved, compatibility-tested dependency update is required to remediate affected versions. Do not run audit fix --force or assume the bounded worker eliminates native-library risks.

Evidence: D:/nexstyle-development-archive/20261128-step7b-001/phases/visual-search-step6c-20261127/.
