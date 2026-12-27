# Intelligent algorithms — Visual Search and Personalized Recommendations

This chapter describes the implemented source, with actual recorded evaluation results. It is suitable for the methods and experiment sections of the graduation report. The two features use separate algorithms and data. Visual Search uses pretrained feature extraction. Personalized Recommendation uses deterministic weighted rules. No model training, collaborative filtering, learned user-neighbor matrix or use of CLIP features in recommendations is implemented.

## 1. Visual Search: pretrained CLIP ViT-B/32

### 1.1 Model and pipeline

| Property | Actual value |
| --- | --- |
| Model ID / revision | Xenova/clip-vit-base-patch32 / 6ef1ebc8b0766a7a8d11b146462c99cdf74dd22d |
| Model class | CLIPVisionModelWithProjection, vision-only path of pretrained CLIP |
| Architecture | ViT-B/32, 224 × 224 image, 32 × 32 patch, 7 × 7 = 49 spatial patches plus class token; 12 transformer layers, 12 attention heads, 768 hidden dimension, 3072 intermediate dimension, 512-dimensional projection |
| Inference | q8 quantized ONNX, CPU, intraOpNumThreads=2, interOpNumThreads=1, sequential execution |
| Runtime | Transformers.js 4.3.0, ONNX Runtime Node 1.30.0, Sharp 0.35.5, libvips 8.18.7 |
| Files | backend/.visual-search/model/config.json, preprocessor_config.json, onnx/vision_model_quantized.onnx |
| Vision model size / SHA-256 | 89,117,001 bytes (84.99 MiB), 583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299 |
| Search API | POST /api/visual-search?limit=8 with multipart image |
| Worker | Dedicated child process, local_files_only, env.allowRemoteModels=false; model initialized lazily, no GPU used |

Model structure is established by the local config.json and implementation, not an inferred model from a screenshot. The application loads only the vision projection model. It never trains or fine-tunes parameters. The pretrained model's CLIP contrastive origin explains image representation, while NexStyle uses image-to-image comparison without a text encoder.

### 1.2 Preprocessing and vector normalization

Source functions: validateImageContent, worker load/message handler and normalizeVector. Upload middleware verifies supported JPEG/JPG/PNG/WebP extension and actual file structure/signature. Query upload is one image, ≤5 MiB, decoder checks <=16 million pixels, dimensions <=12,000 each and single page. Sharp applies EXIF orientation via rotate(), removes alpha and converts to sRGB raw pixels. AutoProcessor performs RGB conversion, shortest-edge resize to 224, center crop 224 × 224 (resample 3, bicubic), pixel rescale by 1/255 and normalization by pinned channel moments.

For input channel c with pixel value x_c ∈ [0,255],

**z_c = ((x_c / 255) − μ_c) / σ_c.**

| RGB channel | μ | σ |
| --- | ---: | ---: |
| Red | 0.48145466 | 0.26862954 |
| Green | 0.45782750 | 0.26130258 |
| Blue | 0.40821073 | 0.27577711 |

The model returns image_embeds, a 512-component feature vector e. Reject invalid/nonfinite vectors or near-zero norm (< 10⁻¹²). Normalize:

**v = e / ||e||₂**, with **||e||₂ = √(Σ eᵢ²)**.

[Model configuration](../backend/src/config/visual-search.js), [worker](../backend/src/utils/visual-embedding-worker.js), [image content validation](../backend/src/utils/image-content.js), [vector utilities](../backend/src/utils/visual-vectors.js). The model and preprocessor file checksums are pinned in configuration. Do not copy model binaries into the documentation distribution.

### 1.3 Index construction and search

~~~mermaid
flowchart LR
  subgraph Offline["Explicit catalog refresh"]
    P[Current catalog images] --> H[Read bytes and fingerprint]
    H --> R{Compatible identical embedding?}
    R -- Yes --> I[Reuse vector]
    R -- No --> M[CLIP vision model]
    M --> I
    I --> J[Versioned JSON index]
  end
  subgraph Online["Per-request search"]
    Q[Image query] --> D[Validated preprocessing]
    D --> E[CLIP 512D normalized vector]
    J --> F[Current product and photo filter]
    E --> S[Cosine similarity]
    F --> S
    S --> T[Maximum per product]
    T --> K[Sort and return top K]
  end
~~~

Index builder loads approved local catalog images only, validates signatures/decode, maps imageId, productId, URL and byte fingerprint, and records pinned model/pipeline/catalog identity plus normalized embedding. It can reuse identical previous embedding fingerprints if compatible; skips unsupported/unreadable entries. JSON capped at 2,000 images and 20 MiB, protected by exclusive build/inference leases and atomic publication. Explicit Admin refresh or CLI changes disk index. Product creation/image replacement does not auto-refresh. Query validates index identity/model, then queries current active products with parent stock >0 and at least one positive-stock variant. Current image URL and byte fingerprint must match. A recreated image row with identical URL/bytes maps to current ID. Removed/replaced images and archived/unavailable products are excluded even if their embeddings remain stored.

For normalized query q and catalog image v_j,

**cos(q,v_j) = (Σ qᵢvⱼᵢ) / (√Σqᵢ² √Σvⱼᵢ²) = q · v_j**.

Code re-normalizes inputs and clamps cosine to [-1,1]. Product score:

**s(p) = max { cos(q,v_j) | image j belongs to currently eligible product p }.**

For equal maximum similarity choose smaller imageId. Sort descending by similarity, then ascending productId. Return top K, default 8, integer 1–24. One row per product. There is no minimum relevance threshold. Similarity is not a calibrated probability or confidence. Result contains product data, similarity, matchedImageId and metadata (model, revision, dimensions, indexBuiltAt, indexedImages, eligibleImages, scoreType, searchMs, inferenceMs). The worker's inferenceMs includes processor+model call.

Complexity: N current eligible images, d=512, P distinct products, B bytes read for current local fingerprints. Brute-force vector normalization/comparison O(Nd), product max/dedup average O(N), sort O(P log P), output O(K). JSON load/validation O(Nd), current file IO O(B), photo mapping additionally searches image lists of products. Memory O(Nd+P) plus decoded image/model buffers. Index construction O(N × inference cost + Nd + B), reuse reduces inference count only. No ANN index or vector database. Native decoding and model execution occur in separate process to keep Express event loop responsive.

Sources: [catalog-index.service.js](../backend/src/services/catalog-index.service.js), [visual-search.service.js](../backend/src/services/visual-search.service.js), [visual-vectors.js](../backend/src/utils/visual-vectors.js), [catalog identity](../backend/src/utils/catalog-identity.js), [catalog file reader](../backend/src/utils/catalog-image.js), [CLI](../backend/scripts/build-visual-index.mjs), [VisualSearch page](../frontend/src/pages/customer/VisualSearch.jsx).

### 1.4 Actual coverage and retrieval quality

Step 12A inspected original catalog read-only: 13 products, 11 eligible, 45 photo records and 41 readable eligible photos. Current index includes 12 products/45 images, all 11 eligible products and 41 photos covered (100% each). 499,481 bytes, no skipped records or active lock observed, all model pins verified. The approved earlier actual rebuild generated 44 embeddings, reused one and took 8.326 s. An inactive product can have stored index photos that are filtered at query time. No records/photos/model changes during rebuild according to saved before/after digests.

Label test rank r: Top-1 = fraction with r=1; Top-5 = fraction r≤5; MRR = mean reciprocal rank (0 for no hit). Exact photograph and held-out tests have different meanings.

| Cohort / environment | N | Top-1 | Top-5 | MRR |
| --- | ---: | ---: | ---: | ---: |
| Exact, isolated populated-index | 11 | 100% | 100% | 1.0000 |
| Transformed crop/resize/compression, isolated | 18 | 94.44% | 100% | 0.9722 |
| Different catalog photograph held out, identical bytes excluded | 11 | 27.27% | 45.45% | 0.4426 |
| Controlled different-color alternate | 5 | 0% | 0% | 0.1112 |
| Controlled presentation change | 3 | 0% | 0% | 0.0970 |
| Actual original rebuilt-index exact photos | 3 | 100% | 100% | 1.0000 |
| Actual original transformed | 3 | 66.67% | 100% | 0.8333 |
| Actual original alternate (the query itself indexed) | 2 | 100% | 100% | 1.0000 |

The crop of Barrel Jeans #28 returned similar competing product #29 first at cosine 0.949303 and the expected #28 second. Two unrelated landscape/clock inputs still returned results, illustrating the absence of an unknown/relevance threshold. Invalid unsupported, spoofed and oversized uploads and invalid limits were rejected. Exact and indexed alternate retrieval establish known-image matching, not general-purpose fashion retrieval accuracy. There is no external independent image dataset. The controlled held-out cohort indicates real risks across color and presentation.

### 1.5 Performance

AMD Ryzen 7 4800H (8 cores/16 threads), usable RAM ~7.42 GiB, GTX 1650 Ti present but CPU execution. Stage measurements came from isolated populated-index facade with read-only catalog snapshot, actual pinned worker and separate diagnostic timings, not live SQL capacity. Live HTTP and browser measurements used the original rebuilt index. p95 is nearest rank.

| Stage (ms) | N | Min | Mean | Median | Max | p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Isolated populated HTTP | 20 | 291.18 | 369.38 | 351.45 | 502.66 | 495.13 |
| Isolated service | 20 | 276.00 | 342.05 | 323.00 | 477.00 | 473.00 |
| Index load | 20 | 6.76 | 10.99 | 8.28 | 26.21 | 20.96 |
| Catalog IO/hash | 20 | 180.06 | 232.49 | 217.90 | 359.35 | 323.70 |
| Rank | 20 | 2.31 | 3.92 | 3.65 | 7.61 | 7.26 |
| Preprocessing incl. decode | 20 | 24.62 | 31.53 | 27.47 | 58.90 | 49.04 |
| Model | 20 | 48.18 | 57.71 | 55.41 | 93.54 | 67.69 |
| Live warm HTTP | 10 | 281.87 | 467.12 | 435.97 | 758.05 | 758.05 |
| Live warm browser | 10 | 355.46 | 574.66 | 533.14 | 891.89 | 891.89 |
| Live warm service | 10 | 271.00 | 412.80 | 408.00 | 604.00 | 604.00 |

Cold model initialization measured 1553.76 ms in isolated worker, live cold direct request 1883.66 ms. Cold worker RSS peak 267.37 MiB, warm max 199.17 MiB. Ten warm and one cold live requests returned HTTP 200. Browser Back/Forward persistence subsequently verified with intercepted Chrome on 1440 and 390 pixels, eight ranked results and exact scroll, no repeated inference. Restore lasts current browser tab/account memory, not full reload.

Evidence: [original visual audit](../backend/commerce-baseline/.runtime/visual-audit-uat-mxx1oxqw/REPORT.md), [actual original rebuild and browser](../backend/commerce-baseline/.runtime/visual-rebuild-uat-mxx2490l/REPORT.md), [persistence](../backend/commerce-baseline/.runtime/visual-search-persistence-mxx370hb/results.json), [current Step 12A coverage](final-system-acceptance.md#6-visual-search).

## 2. Personalized Recommendation: weighted deterministic ranking

### 2.1 Inputs and signal integrity

Endpoints GET /api/recommendations?limit=K (authenticated, HYBRID_WEIGHTED_RECOMMENDATION), GET /api/recommendations/related/:productId (public, CONTENT_BASED_RELATED_PRODUCTS), GET /api/recommendations/stats (ADMIN/STAFF raw behavioral summary). Home requests 4 authenticated recommendations, Picks requests 12, ProductDetail related requests 4. API returns count and products with recommendationScore, recommendationReason and recommendationSource (PERSONALIZED, COLD_START or RELATED). Raw history uses UserBehavior with userId/productId/actionType/createdAt.

| Event | Weight b(a) | Source and current use |
| --- | ---: | --- |
| VIEW | 1 | Authenticated loaded ProductDetail, persisted raw, daily grouped |
| CLICK | 2 | Allowed behavior API, no current UI emitter found, daily grouped |
| CART | 4 | Successful add cart, raw event, daily grouped |
| WISHLIST | 5 | Successful addition, raw event, daily grouped |
| PURCHASE | 10 | Server emits raw COD creation / verified VNPay settlement; recommender derives separate paid order-product signals |

Guest behavior writes rejected by auth. Browser PURCHASE rejected. Owner identity comes from authenticated account. After signal-integrity changes:

1. Nonpurchase actions grouped by customer/product/actionType/business day DATE(createdAt + 7h), retaining MAX(createdAt). Customer role required. Genuine interest across different days/action types counts independently. Group before LIMIT 150 so repeated refreshes do not crowd out older effective events.
2. Purchase signals derived from authoritative Order + OrderItem for CUSTOMER, paymentStatus PAID, status PREPARING/SHIPPED/COMPLETED, COD only if COMPLETED, inventory allocation COMMITTED or LEGACY_UNKNOWN, null cancellationReason and no CANCELLED/EXPIRED/RETURN_CONFIRMED lifecycle event. Group once per order/product regardless of variants or quantity. Effective date is COALESCE(paidAt,createdAt). Raw PURCHASE events are excluded from recommender inputs. No automatic deletion or rewriting historical behavior.
3. Combine via UNION ALL, order by effective timestamp descending, productId ascending, actionType ascending, orderId descending, limit 150. Preference attributes use current product metadata. Populations for wishlist/cart/review/rating and aggregate daily signals are customer-only. Statistics/reporting continue existing raw semantics.
4. Off-system refunds or unmarked historical reversals cannot be identified. No stored refund model or order-linked historical raw PURCHASE row. Client behavior endpoint accepts declared VIEW/CLICK/CART/WISHLIST on existing product, rather than verifying cart/wishlist provenance for every event. Daily cap bounds one form of manipulation.

### 2.2 Exact formulas

Event age d = (Date.now() − createdAt)/86,400,000. Missing/invalid dates use 999 days. Future dates fall in first recency bucket.

| Age d, days | Multiplier r(d) |
| --- | ---: |
| d ≤ 7 | 1.50 |
| 7 < d ≤ 30 | 1.25 |
| 30 < d ≤ 90 | 1.00 |
| 90 < d ≤ 180 | 0.75 |
| d > 180 | 0.50 |

w(e) = b(action(e)) × r(age(e)). Category profile C_u(c) = Σw(e) for product category c. Brand B_u(b) and gender G_u(g) similarly sum by normalized trim/lowercase attributes (empty omitted). Each addition is rounded to 2 decimals. The preferred base price μ_u = round2(Σ(price(e)×w(e))/Σw(e)), zero if total weight zero. Uses regular/base price, not discount.

For positive p and μ, relative distance δ = |p−μ|/μ. Q(p,μ) = 8 if δ≤0.15, 5 if 0.15<δ≤0.30, 2 if 0.30<δ≤0.50, otherwise 0. Zero if either nonpositive.

Let O_p = eligible paid order/product pair count, W_p = customer wishlist rows, T_p = customer cart rows, V_p = customer review rows, H_p = effective nonpurchase daily groups across customers for this product.

**P(p) = min(20, 2.5 O_p + 1.5 W_p + 1.2 T_p + 0.8 V_p + 0.2 H_p)**.

Let A(p) be mean of customer ratings rounded to one decimal (0 for no ratings). R(p) = 1.2 A(p). Product newness N(p) = 4 at age≤14d, 3 at≤30d, 1.5 at≤90d, else 0. F(p)=1 if isFeatured true, otherwise 0.

**Personalized score S_u(p) = C_u(category(p)) + 0.7 B_u(brand(p)) + 0.7 G_u(gender(p)) + Q(price(p), μ_u) + P(p) + R(p) + N(p) + 3F(p).**

**Cold start S₀(p) = P(p) + R(p) + N(p) + 4F(p).**

**Related score S_r(p,q) = 16 I_sameCategory + 7 I_sameNonemptyBrand + 6 I_sameNonemptyGender + Q(price(p), price(q)) + P(p) + R(p) + N(p) + 2F(p).**

All final score values rounded to 2 decimals. Example purely illustrative: category 7.5, brand 4, gender 5, Q=5, P=2.5, R=4.8, N=3, F=1 yields 7.5+2.8+3.5+5+2.5+4.8+3+3=32.10. Individual preference and product popularity vary between requests. RecommendationReason chooses prominent attribute heuristically and does not enumerate every numeric component.

### 2.3 Candidate selection and ranking

~~~mermaid
flowchart LR
  H[Raw history] --> D[Group same-day nonpurchase]
  O[Authoritative paid order items] --> P[One order/product signal]
  D --> L[Latest 150 effective signals]
  P --> L
  L --> T{At least 3?}
  T -- Yes --> F[Preference sums and mean price]
  F --> C[Top 3 attributes, available unseen 8K + 4K]
  C --> S[Personalized score]
  T -- No --> B[Cold-start newest 4K]
  C -. no candidates .-> B
  B --> R[Cold-start score]
  S --> K[Sort descending, Top-K]
  R --> K
~~~

K normalized integer floor/clamp 1–24, default 8 personalized or 4 related HTTP. Candidates active, positive parent stock and any positive variant. Primary uses top three category/brand/gender attributes in OR filter, excludes all interacted product IDs in selected history, newest 8K and up to 4K backfill if fewer than K. Zero candidates or fewer than 3 effective signals use cold-start newest 4K with no default history exclusion. Related excludes source, matches same category/brand/gender or price 60–140% of source, newest 8K and falls back if no candidates. Stable JS sorting by rounded descending score retains candidate query order for tied scores, which uses createdAt descending without explicit product-ID tie-break. No guarantee of always returning K. Related source product must be active. SQL candidate text matching follows collation.

Complexity: H≤150 effective history, attribute map distinct A, candidate count C≤12K personalized, R rating rows. Profile O(H), top attribute sorts O(A log A), per-candidate scoring/reviews O(C+R), ranking O(C log C), memory O(H+C+R+associated media). SQL grouping over raw behaviors and eligible purchase rows is a potentially larger dependency, with sort/group cost dependent on indexes and optimizer. Batched popularity uses candidate ID set with grouped counts, avoids per-product separate round trip in measured fixtures. Separate raw stats endpoint remains unbounded. No trained model, no neural inference, no embedding. [recommendation.service.js](../backend/src/services/recommendation.service.js), [recommendation-signals.js](../backend/src/services/recommendation-signals.js), [behavior controller](../backend/src/controllers/behavior.controller.js), [recommendation controller](../backend/src/controllers/recommendation.controller.js).

### 2.4 Actual evaluation and signal-integrity trade-off

Original audit aggregate: 13 products, 11 eligible, one independent active customer, 87 behavior rows, 55 customer / 32 administrator; VIEW 56, CLICK 0, WISHLIST 3, CART 16, PURCHASE 12. The original customer dataset is insufficient for representative accuracy measurement. Historical current catalog/wishlist/cart counts cannot reconstruct a leakage-free chronological real-world train/test split.

Controlled synthetic evaluation used five profiles and two hypothetical unseen held-out labels each, 21 eligible products. Training inputs preceded cutoff; labels were never inserted, same candidate catalog and training histories used before/after. The older popularity comparator uses the same historical training snapshot and excludes seen products. Metrics are macro averaged per profile:

- Precision@K = |TopK ∩ Relevant| / K. Recall@K = |TopK ∩ Relevant| / |Relevant| (two here).
- HitRate@K = mean indicator of ≥1 relevant hit in TopK. MRR@K = mean reciprocal first relevant rank, 0 if none.
- DCG@K = Σ rel_i/log₂(i+1) for binary relevance, NDCG = DCG/ideal DCG. Coverage = distinct recommended products across profiles / 21.

| Method | Precision | Recall | Hit | MRR | NDCG | Eligible coverage |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original hybrid@5 | .3600 | .9000 | 1.0000 | .5167 | .6304 | .4762 |
| Original popularity@5 | .0000 | .0000 | .0000 | .0000 | .0000 | .3333 |
| Post-integrity hybrid@5 | .0800 | .2000 | .2000 | .0667 | .1141 | .4762 |
| Original hybrid@10 | .2000 | 1.0000 | 1.0000 | .5167 | .6741 | .8571 |
| Original popularity@10 | .1200 | .6000 | .8000 | .1152 | .2393 | .5714 |
| Post-integrity hybrid@10 | .1400 | .7000 | .8000 | .1452 | .3047 | .7619 |

Post-integrity evaluation used the same repeat-heavy histories and held-out labels. Four profiles collapsed below the three-effective-signal threshold and entered cold start. Thus the measured decrease is a real trade-off for these synthetic scenarios (precision@5 down from 0.36 to 0.08, hit rate from 1 to 0.2). The fixture favors repeat interest; distinct-day and recent-preference-shift checks separately passed. There is no new post-integrity popularity-only baseline and no representative real-world accuracy estimate.

Actual disposable MySQL signal verification checked unpaid COD/VNPay, failed/expired/cancelled/returned exclusion, exactly one eligible purchase per order/product, exclusion of raw PURCHASE duplication, same-day repeats (600 synthetic events did not alter score), distinct-day and changed preferences, customer-only role popularity and account isolation. Raw counts unchanged. 61 focused tests passed, four real commerce cases (152 expiry, 158 return, 020 replay, 051 COD reward) passed and synthetic authenticated Chrome account-switch tests passed. Earlier audit had 28 focused mocked tests and actual isolated scenarios. No original writes for integrity correction.

### 2.5 Runtime

Same computer as Visual Search, no ML inference. Time in ms unless query count. First source was original read-only public related live API plus actual isolated authenticated fixture API. Second source measured direct service with same fixture and K=12, 20 reads per version; comparisons should stay within same measurement scope.

| Stage | N | Min | Mean | Median | Max | p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original related warm HTTP | 20 | 8.334 | 9.994 | 9.414 | 14.456 | 12.730 |
| Isolated personal HTTP before | 20 | 11.408 | 19.744 | 18.511 | 30.689 | 29.810 |
| Isolated SQL execution before (auth included) | 20 | 1.000 | 3.000 | 2.000 | 7.000 | 6.000 |
| Instrumented profile before | 20 | .038 | .062 | .046 | .238 | .143 |
| Instrumented candidates before | 20 | 5.855 | 6.929 | 6.820 | 9.416 | 8.065 |
| Instrumented rank before | 20 | .092 | .190 | .146 | .607 | .360 |
| Paired direct service before | 20 | 7.811 | 12.959 | 12.407 | 21.658 | 19.844 |
| Paired direct service after | 20 | 12.088 | 14.937 | 14.709 | 18.746 | 18.744 |

Paired direct service queries stayed seven per request. Mean SQL increased 2.8 → 5.2 ms. Earlier isolated authenticated API eight SELECTs includes auth. First original related 115.80 ms, original detail-to-related browser 1467.48 ms; isolated cold Vite browser to picks 4526.88 ms. No authenticated original personalized API timing, no multi-user throughput benchmark. Compare before/after direct service latency only to evaluate cost change.
[Original audit](../backend/commerce-baseline/.runtime/recommendation-audit-uat-mxx3o3iv/REPORT.md), [integrity evaluation](../backend/commerce-baseline/.runtime/recommendation-integrity-uat-mxx4fv4b/REPORT.md).

## 3. Defense discussion and future work

Explain the difference between pretrained neural image representation and deterministic weighted ranking. Show cosine equation/max pooling per product, then behavior recency and metadata aggregation. Current catalog coverage and same-machine timings establish functional feasibility under the tested conditions. Known-photo retrieval and hypothetical synthetic labels have deliberately limited external validity.

Future investigations after feature freeze: independent representative image retrieval evaluation with relevance labels and calibrated threshold, profile coverage and chronological customer evaluation with privacy protection, synthetic repeat/cold-start recalibration, larger-catalog IO/cache/index or approximate search evaluation, and instrumentation for measured query scaling. No improvements are implemented by this documentation. Use [final acceptance](final-system-acceptance.md) for readiness/security and [demo checklist](graduation-demo-checklist.md) for presentation steps.
