# NexStyle Recommendation System

> **Historical baseline notice (Step 12B).** This document records the pre-signal-integrity implementation and earlier verification. For the final customer-only weighted ranking, paid-order predicate, Vietnam day grouping, exact formulas, paired before/after quality and latency, see [Intelligent algorithms](intelligent-algorithms.md#2-personalized-recommendation-weighted-deterministic-ranking). Raw historical event counts and results below are preserved.

> Cleanup note: Algorithm explanations and dated verification results are preserved; cleanup changed no scoring or dataset records. See [development-evidence.md](development-evidence.md) for private evidence locations.


Verified against the working source and local development dataset on 25 November 2026. This document distinguishes implemented behavior, deterministic software verification, and empirical recommendation quality.

## 1. Overview and classification

NexStyle implements a **heuristic, weighted content-based recommender augmented with global popularity, review ratings, product recency, and featured-product boosts**. The related-products endpoint is a weighted content-similarity recommender with the same global signals.

The personalized API identifies its algorithm as HYBRID_WEIGHTED_RECOMMENDATION. Here, hybrid means combining several hand-written signals. There is no user-neighbor search, item co-occurrence matrix, collaborative-filtering model, learned embedding, model fitting, external AI service, or machine-learning training in the inspected implementation. User preferences are recalculated from recorded actions at request time. Existing interface language about learning or training refers to this updating preference profile, not to a trained statistical model.

## 2. Database inputs

| Model or relation | Recommendation input |
|---|---|
| UserBehavior | Authenticated user ID, product ID, action type and creation time |
| Product | Category ID, brand, gender/style group, base price, creation time, featured flag, active flag and parent stock |
| ProductSize | At least one size with positive stock |
| Category / ProductImage | Category explanation and product presentation |
| Review | Ratings and review-row count |
| OrderItem / Wishlist / CartItem / UserBehavior | Per-product row counts used for global popularity |

UserBehavior has user and product foreign keys and separate indexes on those IDs. Events do not store historical product attributes, impression exposure, an order reference, or event provenance. Profiles therefore use the product's **current** category, brand, gender and base price. The recommendation service reads data; it does not modify inventory, orders, prices, or user behavior.

## 3. Behavior types, weights and recency

| Event | Base weight | Current producer |
|---|---:|---|
| VIEW | 1 | Product-detail page after an active product load |
| CLICK | 2 | Accepted by the behavior API; no current product-link emitter was found |
| CART | 4 | Product card/detail after a successful cart addition |
| WISHLIST | 5 | Product card/detail after a successful wishlist addition |
| PURCHASE | 10 | Server-side COD order creation or successful VNPay settlement |

Browser-generated PURCHASE submissions are rejected. COD PURCHASE means an accepted COD checkout, not confirmed delivery. VNPay PURCHASE is emitted by the winning settlement transaction. Historical events predate the client-PURCHASE restriction and cannot all be independently authenticated from their stored fields.

For event age d in days, the recency multiplier r(d) is:

| Age | r(d) |
|---|---:|
| d <= 7 | 1.50 |
| 7 < d <= 30 | 1.25 |
| 30 < d <= 90 | 1.00 |
| 90 < d <= 180 | 0.75 |
| d > 180 | 0.50 |

Effective weight: **w(e) = baseWeight(action(e)) × r(age(e))**. Missing or invalid dates are treated as 999 days old. The current implementation treats future dates as the most recent bucket; no future-dated behavior was found in this dataset.

## 4. User profile and mathematical scoring

The service reads at most the latest 150 events for the authenticated user. At least three event rows are required for personalization; three distinct products are not required. For each event, w(e) is added to its category, normalized brand and normalized gender/style scores. Text normalization trims and lowercases values. Each profile accumulation is rounded to two decimals.

Let C_u(c), B_u(b), and G_u(g) be those accumulated weights. The preferred price is:

**mu_u = round2(sum(price(product(e)) × w(e)) / sum(w(e)))**.

This uses base price, not discount price. No currency amount is changed.

For positive candidate price x and preferred/reference price mu, let delta = abs(x - mu) / mu. The price-similarity bonus Q(x,mu) is 8 for delta <= 0.15; 5 for 0.15 < delta <= 0.30; 2 for 0.30 < delta <= 0.50; otherwise 0. If either input is nonpositive, Q is 0. This is a piecewise relative-price match, not cosine similarity or a learned distance.

Let O, W, T, V and H be candidate counts of order lines, wishlist rows, cart rows, review rows, and behavior rows. Global popularity is:

**P(p) = min(20, 2.5O + 1.5W + 1.2T + 0.8V + 0.2H)**.

These are relation-row counts, not quantities or distinct customer counts. Order lines are not filtered by payment or completion status. Other users influence this aggregate popularity signal by design; their individual histories are not used to construct the requesting user's preference profile.

Let A(p) be the mean review rating rounded to one decimal, or zero without reviews. The rating boost is **R(p) = 1.2A(p)**. Product recency N(p) is 4 at age <= 14 days, 3 at age <= 30 days, 1.5 at age <= 90 days, and 0 thereafter. Let F(p) be 1 for a featured product and 0 otherwise.

The personalized score is:

**S_u(p) = C_u(category(p)) + 0.7B_u(brand(p)) + 0.7G_u(gender(p)) + Q(price(p),mu_u) + P(p) + R(p) + N(p) + 3F(p)**.

The cold-start score is:

**S_0(p) = P(p) + R(p) + N(p) + 4F(p)**.

For reference product q, the related score is:

**S_related(p,q) = 16I_sameCategory + 7I_sameNonemptyBrand + 6I_sameNonemptyGender + Q(price(p),price(q)) + P(p) + R(p) + N(p) + 2F(p)**.

Brand and gender equality in scoring uses normalized text. Each final score is rounded to two decimals before sorting. Scores are heuristic ranking units, not probabilities, percentages, or confidence estimates. The statistics endpoint uses undecayed base weights for its top-product/category summaries; those summary values are not personalized recommendation scores.

## 5. Candidate selection and limits

All result paths require an active product, positive parent stock, and at least one positive-stock size. Product images, sizes, category, ratings and count information accompany the response.

1. Normalize K to an integer from 1 through 24. Nonfinite or zero input uses the default; finite nonzero input is floored and clamped. The personalized endpoint defaults to 8; the related HTTP endpoint defaults to 4.
2. For personalization, take the top three categories, brands and gender/style groups from the profile. Select available products matching any of these attributes, excluding every interacted product ID in the loaded history. Fetch the newest 8K candidates.
3. If fewer than K candidates were retrieved, fetch up to 4K additional available, unseen products, excluding already selected IDs. Merge, score and return at most K.
4. Related retrieval excludes the source ID and matches the same category, brand or gender, or a base price within 60%–140% of the source price. It fetches the newest 8K candidates, then scores and limits them. An inactive or missing source is unavailable.

Query-side text comparison follows the database collation; score-side text comparison trims and lowercases. Related results and personalized results may contain fewer than K products. There is no guarantee of filling the requested limit when the eligible catalog is small.

At K=24, cold-start retrieval is bounded to 96 candidates, personalized primary retrieval to 192 plus up to 96 backfill candidates, and related retrieval to 192. A failed personalized candidate search can additionally query the 96-item fallback pool. Reviews included for each candidate and the separate administrative statistics history query are not bounded by these candidate limits.

## 6. Ranking, personalization and tie-breaking

Candidates are sorted by descending rounded score. JavaScript's stable sort preserves retrieval/merge order for tied scores. Queries use creation time descending; ties on identical creation timestamps have no explicit secondary database ordering. There is no implemented product-ID tie-break. Primary candidates precede backfill candidates before the final stable sort.

Personalized explanations compare unscaled category, brand and gender profile scores. They are short heuristics rather than complete numerical explanations. A similar-price bonus, popularity or featured boost can affect ranking without appearing in the explanation.

The profile query explicitly filters by authenticated user ID. The synthetic verification shows different rankings for different histories and unchanged scores for one user when another user's profile changes while global product counts are held constant. This verifies profile isolation, not isolation from intentionally shared popularity signals.

## 7. Cold start and empty-data behavior

Fewer than three events invokes cold start: retrieve the newest 4K eligible products, apply S_0, and return the highest-scoring K. This is also the fallback when personalization finds no unseen candidates. In that latter case, previously interacted products may appear again. Excluding seen products is therefore a personalization candidate rule, not a universal guarantee.

Related search falls back only when it finds zero candidates, and still excludes the source product. An empty or entirely unavailable catalog returns an empty array, not fabricated products or scores.

## 8. Complete worked scoring example

All examples below use synthetic products and events; no customer history was created or changed. Time is fixed to 25 November 2026 in the tests.

Synthetic user A has:

| Event | Product category / brand / style | Base price | Age | Effective weight |
|---|---|---:|---:|---:|
| PURCHASE | 10 / alpha / men | 200,000 | 2 days | 10 × 1.5 = 15 |
| WISHLIST | 10 / alpha / men | 300,000 | 20 days | 5 × 1.25 = 6.25 |
| VIEW | 20 / beta / women | 400,000 | 100 days | 1 × 0.75 = 0.75 |

Total weight = 22. Category 10, alpha and men each receive 21.25; category 20, beta and women each receive 0.75.

mu_A = (200,000×15 + 300,000×6.25 + 400,000×0.75) / 22 = **235,227.27** after rounding.

| Candidate | Attributes | Price | Global evidence |
|---|---|---:|---|
| A | 10 / alpha / men | 240,000 | 2 order lines, 1 wishlist, 1 cart row, 2 reviews, 5 behaviors; ratings 4 and 5; age 20 days; featured |
| B | 10 / beta / men | 300,000 | No popularity or ratings; age 100 days; not featured |
| C | 20 / beta / women | 400,000 | 10 order lines, 2 reviews; ratings 5 and 5; age 5 days; not featured |

For A, P = 5 + 1.5 + 1.2 + 1.6 + 1 = 10.3. For C, P is capped at 20. Candidate profile components and final scores are:

| Candidate | C + 0.7B + 0.7G | Q | P | R | N | 3F | Expected | Actual |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| A | 51.00 | 8 | 10.30 | 5.40 | 3 | 3 | **80.70** | **80.70** |
| B | 36.65 | 5 | 0 | 0 | 0 | 0 | **41.65** | **41.65** |
| C | 1.80 | 0 | 20 | 6 | 4 | 0 | **31.80** | **31.80** |

Expected and actual order: **A, B, C**.

Synthetic user B instead has three recent PURCHASE events for a different history product in category 20 / beta / women at 400,000. Its three profile values each become 45 and its preferred price is 400,000. The same candidates produce **C=146.00, B=36.50, A=23.70**, in that order. User A's output remains unchanged. These checks execute the real recommendation service against a small in-memory Prisma substitute.

## 9. Actual dataset and availability

Read-only inspection verified local ecommerce_recommendation on 127.0.0.1:3306, MySQL 8.0.44, against its previously approved server UUID. Queries ran in a consistent read-only transaction and the connection was closed. Only aggregate statistics were retained.

| Measure | Observed |
|---|---:|
| Products / active products | 18 / 17 |
| Products with a positive-stock size | 9 |
| Eligible recommendation products | 8 |
| Users with behavior / users meeting three-event threshold | 7 / 7 |
| Users with at least three distinct interacted products | 4 |
| Behavior records / interacted products | 340 / 18 |
| VIEW / CLICK / CART / WISHLIST / PURCHASE | 254 / 4 / 41 / 19 / 22 |
| Distinct recorded calendar days | 14, between 3 and 23 June 2026 |
| Minimum / maximum events per user | 3 / 203 |
| Users with at least ten events / multiple recorded days | 4 / 5 |
| Repeated user-product-action groups / events beyond first occurrence | 65 / 250 |
| Missing brand / gender values | 5 / 3 |
| Positive parent stock without any available size | 8 |
| Parent-stock versus sum-of-size-stock discrepancies | 10 |

No missing category references, orphan behavior references, invalid rating ranges, missing product images, empty product names, nonpositive base prices, invalid discount prices, negative parent stock, padded brands, or future-dated behavior were found by the selected aggregate checks. Null brand/style attributes reduce the available personalization signals but do not invalidate category/price ranking. Historical inventory inconsistencies were not repaired; availability filters exclude products without an available size.

## 10. Empirical quality assessment

The current dataset does **not support a reliable reported recommendation-quality score**. Seven users and eight currently eligible products form a small evaluation population. Most recorded actions are views, repeated interactions are common, and one user accounts for 203 of 340 events. Three users meet the three-event rule without interacting with three distinct products. Stored PURCHASE records do not establish completed transactions, and historical event provenance cannot be recovered from this schema.

A read-only cohort check used each user's latest timestamp as a proposed holdout boundary. Training events had to be strictly earlier, with at least three rows; held-out products had to be unseen in training and currently eligible. Six users had enough strictly earlier events, but **zero** had an unseen eligible item at their final timestamp, including zero with a CART/WISHLIST/PURCHASE positive holdout. Identical-timestamp events were not split across training and holdout.

This is a feasibility check, not an exhaustive proof that every conceivable split is empty. Alternative earlier splits could produce exploratory numbers, but would still lack historical catalog availability, historical review/count snapshots, impressions, and credible sample size. Using today's global counts with historical held-out events would leak future interactions into ranking. No Precision@K, Recall@K, Hit Rate@K, NDCG@K, or accuracy percentage is claimed. Passing software tests measures implementation correctness, not customer relevance.

## 11. Backend and frontend integration

The authenticated GET /api/recommendations reads req.user.id; clients cannot select another user's profile. Public GET /api/recommendations/related/:productId provides related items. GET /api/recommendations/stats requires ADMIN or STAFF. Authenticated POST /api/behaviors accepts VIEW, CLICK, CART and WISHLIST with the authenticated user ID.

The React API module consumes response.products and metadata without changing the response contract. Home requests four personalized products for signed-in users and shows skeletons while loading. Guests receive a sign-in prompt. The protected Recommendations page requests twelve products, provides a refresh action, and displays loading, empty and toast-error states. Home currently uses a shared empty presentation for no results and optional request failure; its profile-building wording does not diagnose the cause of an empty result.

ProductDetail requests four related products after loading the product, independently tolerates related/review failures, removes the current product defensively and limits display to four. Product cards navigate to /products/:id. Prices and optional discount prices are converted from JSON numeric/Decimal strings for display and formatted in VND; price values and discount calculations were not changed.

The shared Axios client attaches the stored access token and uses the previously verified bounded refresh flow. It refreshes only recognized access-token-expiration responses; rejecting a browser PURCHASE event does not interrupt valid VIEW, CART or WISHLIST tracking. Telemetry failures are swallowed by the existing UI rather than blocking shopping. Guest views cannot be persisted through the authenticated behavior endpoint.

Step 4B fixed a confirmed asynchronous defect: a superseded ProductDetail fetch previously recorded VIEW and started related/review requests even after effect cleanup. The callback now exits before those actions when its effect is stale. This prevents that source of artificial preference inflation, including abandoned StrictMode effect runs. It is not a general event-deduplication mechanism.

~~~mermaid
flowchart TD
    UI[React product and shopping actions] --> EVENTS[Authenticated VIEW / CLICK / CART / WISHLIST]
    COMMERCE[COD creation or winning VNPay settlement] --> PURCHASE[Server PURCHASE]
    EVENTS --> HISTORY[(UserBehavior)]
    PURCHASE --> HISTORY
    HOME[Home / Recommendations request] --> AUTH[Authenticated user ID]
    AUTH --> LOAD[Latest 150 user events]
    HISTORY --> LOAD
    LOAD --> CHECK{At least 3 events?}
    CHECK -->|Yes| PROFILE[Weighted category / brand / style / price profile]
    PROFILE --> CANDIDATES[Eligible unseen candidates + bounded backfill]
    CANDIDATES --> FOUND{Any candidates?}
    FOUND -->|Yes| PERSONAL[Personalized score]
    FOUND -->|No| COLD[Eligible cold-start pool and score]
    CHECK -->|No| COLD
    DETAIL[Product detail reference] --> RELATED[Eligible similar products excluding reference]
    RELATED --> RS[Related score or source-excluding fallback]
    PERSONAL --> SORT[Round score / descending stable sort / limit K]
    COLD --> SORT
    RS --> SORT
    SORT --> CARDS[Response products / React product cards]
~~~

## 12. Verification methodology and actual results

Previously completed Step 4A evidence: **15 focused checks passed**, covering active/size/parent-stock eligibility, source self-exclusion, valid identifiers, integer limits, basic personalized and cold-start behavior, empty catalog handling, action statistics, authenticated behavior ownership and client PURCHASE rejection. Its read-only live related-product checks passed. Those successful checks were not repeated in Step 4B.

New Step 4B verification:

| Check group | Result |
|---|---|
| Missing backend scoring and retrieval checks | **13 passed** |
| Actual frontend asynchronous loading-effect checks | **Before: 2 pass, 1 reproduced failure; after: 3 passed** |
| Frontend production build | **Passed** |
| Targeted ProductDetail ESLint | **Passed, exit 0** |
| Local dataset inspection | **Verified target; read-only aggregate queries completed** |

New backend checks cover the worked example, contrasting user profiles, all five weights, each event-age boundary, price bands, rating rounding, popularity cap, product-age boundaries, two-event/three-event switching, deduplicated backfill, latest-150 history, maximum query/result limits, top-three attributes, empty personalized fallback, stable input-order ties and exact related scoring. Expected values are independently calculated constants. Time is fixed and fixtures are synthetic. The database URL is explicitly disabled and the Prisma substitute is installed before importing the service.

Frontend checks execute the actual product-loading effect in a Node VM with controlled promises and synthetic API results. They verify cleanup, active VIEW/related loading, and optional-error behavior. They do not render React or replace authenticated browser acceptance testing.

Commands executed (from the indicated directory):

~~~powershell
# backend: launched with an explicit disabled URL in the test child environment
$env:DATABASE_URL = 'disabled://recommendation-synthetic'
node --test --test-reporter=tap tests/recommendation-verification.test.js
# frontend: executed before and after the one-line effect guard
node --test --test-reporter=tap tests/recommendation-flow.test.mjs
npm run build
node node_modules/eslint/bin/eslint.js src/pages/customer/ProductDetail.jsx
~~~

For a repeatable backend invocation that preserves the caller's environment and reuses the existing fail-closed harness:

~~~powershell
Set-Location D:\nexstyle-ecommerce\backend
node --input-type=module -e 'import {spawnSync} from "node:child_process"; import {cleanEnv} from "./commerce-baseline/support/preflight.mjs"; const r=spawnSync(process.execPath,["--test","--test-reporter=tap","tests/recommendation-verification.test.js"],{env:cleanEnv(),stdio:"inherit"}); process.exit(r.status ?? 1);'
~~~

Evidence is retained under D:/nexstyle-development-archive/20261128-step7b-001/phases/recommendation-step4b-20261125/: dataset.json includes aggregate SQL, scoring-tests.txt contains scoring results, frontend-before.txt and frontend-after.txt preserve the reproduced defect, and frontend-build.txt/frontend-lint.txt contain tool output. Prior reports remain unchanged. No security or commerce suite was repeated and no backend restart was needed.

## 13. Known limitations

- Hand-set weights have not been optimized or validated for real-world relevance. Repeated actions can dominate profiles; three events are not necessarily strong evidence of preference.
- Candidate windows favor recent catalog entries and may omit an older, higher-scoring product before scoring. Current inventory and only eight eligible products constrain variety.
- Current product attributes and aggregate counts are used; historical state is not reconstructed. Order-line popularity includes unpaid/cancelled orders, and COD purchase events occur before delivery.
- Missing brand/style values weaken those profile components. Related query matching and normalized scoring can differ under unusual whitespace or collation values.
- Score ties with equal creation timestamps lack a deterministic database secondary key. Results can vary across database retrieval plans in those cases.
- There is no impression log, recommendation-click attribution, dislike signal, diversity control, offline evaluation pipeline, or trained model. CLICK is supported but not currently emitted by product navigation.
- Review retrieval and administrative statistics can grow with the dataset; candidate limits alone are not a large-scale performance guarantee.
- Repeated real visits can still record repeated VIEW events. The new guard prevents superseded-load events only.
- Source tracing, synthetic tests and the earlier public API checks do not establish authenticated browser end-to-end success. No supplied test-account credentials were available in this phase.

## 14. Relevant source references

- [Recommendation service](../backend/src/services/recommendation.service.js): weights and recency; profile accumulation; candidate queries; all three scoring functions; administrative statistics.
- [Recommendation controller](../backend/src/controllers/recommendation.controller.js) and [routes](../backend/src/routes/recommendation.routes.js): limits, metadata and endpoint authentication.
- [Behavior controller](../backend/src/controllers/behavior.controller.js), [service](../backend/src/services/behavior.service.js) and [routes](../backend/src/routes/behavior.routes.js): accepted client actions and user ownership.
- [Prisma schema](../backend/prisma/schema.prisma): Product, ProductSize, UserBehavior, BehaviorType and relations.
- [Order service](../backend/src/services/order.service.js) and [payment service](../backend/src/services/payment.service.js): server-owned PURCHASE producers, unchanged in Step 4B.
- [Recommendation API](../frontend/src/api/recommendationApi.js), [behavior API](../frontend/src/api/behaviorApi.js) and [Axios client](../frontend/src/api/axiosClient.js): requests, telemetry and existing authentication integration.
- [Home](../frontend/src/pages/customer/Home.jsx), [Recommendations](../frontend/src/pages/customer/Recommendations.jsx), [ProductDetail](../frontend/src/pages/customer/ProductDetail.jsx) and [ProductCard](../frontend/src/components/product/ProductCard.jsx): presentation, navigation and behavior events.
- [Original focused tests](../backend/tests/recommendation.test.js), [new scoring tests](../backend/tests/recommendation-verification.test.js) and [new frontend effect tests](../frontend/tests/recommendation-flow.test.mjs).

## 15. Graduation demonstration and remaining Step 5 checks

Explain the algorithm and score table above first, then run the deterministic example without modifying the application database. Show that two synthetic profiles change candidate ranking, while availability and result limits remain enforced. Explain explicitly that this demonstrates correct calculation, not measured recommendation accuracy.

For the later browser session, use owner-supplied, authorized test accounts; do not reset existing passwords or insert fabricated customer histories. Remaining manual checks are:

1. Sign in with a suitable account and verify Home recommendations, the twelve-item page request, refresh action and response source metadata. The catalog may yield fewer than requested.
2. Compare a genuinely low-history test account with an account having documented interaction history; do not promise differing results when the eligible catalog is exhausted.
3. Follow recommendation links to product details; confirm related suggestions exclude the source, images load, available sizes are usable, and base/sale VND prices agree across cards and detail.
4. With test-account activity explicitly approved, inspect successful VIEW/CART/WISHLIST requests and confirm that browsing emits no PURCHASE request. Use existing commerce evidence for checkout-produced PURCHASE; do not create real payment charges for this demonstration.
5. Exercise rapid product navigation and development StrictMode cleanup; abandoned loads must not emit their deferred VIEW. Repeated completed visits may legitimately produce repeated events.
6. Use browser request blocking or synthetic/local fixtures to check loading, empty, offline-error and expired-session handling without changing real stock or histories. Confirm telemetry failure does not block browsing.

Step 5 browser execution was not begun during Step 4B.

## 16. Potential future work — not implemented

Collect consented impression/click data with event provenance and meaningful session aggregation; use a larger, representative interaction dataset; retain temporal evaluation snapshots; measure chronological Precision@K, Recall@K, Hit Rate@K and NDCG@K without future-data leakage. Consider explicit deterministic tie-breaking, diversity, repeat-event controls, better empty-state explanations, bounded review aggregation and query indexing after measurement. Collaborative filtering or learned models would be separate future work requiring data and evaluation justification, not a description of the current system.
