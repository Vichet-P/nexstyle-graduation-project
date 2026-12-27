# Principal sequence and activity diagrams

These editable Mermaid diagrams depict current source behavior, with application boundaries and transaction scope. Time moves downward in sequences. For formal UML reconstruction, use the listed participants as lifelines and the alt/opt fragments as combined fragments. Activity flowchart diamonds are decisions, rounded nodes start/end. Transaction labels denote actual service boundaries, not distributed transactions. Source links follow each workflow.

## 1. Authentication and authorization (U01–U04)

Participants: User, React/Axios, Auth API (controller/service), Auth middleware/permission, MySQL. Password recovery adds optional SMTP service. Every protected request checks current DB identity/role.

~~~mermaid
sequenceDiagram
  actor U as Account
  participant UI as React / Axios
  participant A as Auth service
  participant M as Auth and permission middleware
  participant DB as MySQL
  U->>UI: Sign in (email, password)
  UI->>A: POST /api/auth/login
  A->>DB: Find User by normalized email
  DB-->>A: User and password hash
  A->>A: Validate active, bcrypt compare
  alt Valid credentials
    A-->>UI: 200 user + access JWT, HttpOnly refresh cookie
    UI->>M: Bearer access JWT on protected request
    M->>M: Verify HS256, claims, expiry
    M->>DB: Reload User and current permission grants if needed
    alt Active, current password version and allowed role/grant
      M-->>UI: Authorized domain response
    else Permission or account denied
      M-->>UI: 403
    end
  else Invalid input or credentials
    A-->>UI: 422 / 401 / 403
  end
  opt Access JWT expired
    M-->>UI: 401 ACCESS_TOKEN_EXPIRED
    UI->>A: POST /api/auth/refresh (cookie)
    A->>DB: Reload active User and password hash
    A->>A: Verify refresh, consume jti, rotate token pair
    alt Valid refresh/current session
      A-->>UI: Access JWT + rotated cookie
      UI->>M: Retry request once
      M-->>UI: Result
    else Revoked or invalid refresh
      A-->>UI: 401 / 403
      UI->>UI: Clear current session
    end
  end
~~~

~~~mermaid
flowchart TD
  A([Credentials submitted]) --> B{Valid input and active account?}
  B -- No --> Z([Reject])
  B -- Yes --> C{bcrypt matches?}
  C -- No --> Z
  C -- Yes --> D[Issue tokens]
  D --> E[Protected API request]
  E --> F{Current token valid?}
  F -- Expired --> G{Refresh valid?}
  G -- No --> Z
  G -- Yes --> E
  F -- Invalid --> Z
  F -- Yes --> H{Current role or grant allowed?}
  H -- No --> Z
  H -- Yes --> I([Execute authorized action])
~~~

Password reset alternate: request code → validate email/rate limits → if user exists create six-digit code digest and expiry → send through Nodemailer to configured mail transport → verify code → reset password in transaction, consume code and clear old codes. Logout revocation is process-local, password change is durably bound to the current hash. [Auth controller](../backend/src/controllers/auth.controller.js), [auth service](../backend/src/services/auth.service.js), [permission](../backend/src/middlewares/permission.middleware.js), [JWT](../backend/src/utils/jwt.js), [password](../backend/src/services/password.service.js), [Axios](../frontend/src/api/axiosClient.js).

## 2. Product management and exact variant inventory (O01–O03, A07)

Product metadata/media/color/guide save and inventory save are distinct requests. Direct stock updates and transfers require MANAGE_INVENTORY. The matrix/add/remove variant/color deletion endpoints are explicitly Admin-only.

~~~mermaid
sequenceDiagram
  actor A as Authorized operator
  participant UI as Product editor / Inventory
  participant API as Product controller
  participant ST as ProductSize and ProductColor services
  participant DB as MySQL
  A->>UI: Edit product and media
  UI->>API: POST or PUT /api/products
  API->>API: Verify MANAGE_PRODUCTS, stock permission if present
  API->>DB: Validate/save metadata and URLs
  DB-->>UI: Saved product
  opt Named color / media mapping / size guide
    UI->>API: Color / image color / size-guide request
    API->>ST: Validate product ownership and input
    ST->>DB: Product lock and save
    DB-->>UI: Confirm saved fields
  end
  A->>UI: Save inventory matrix (Admin) or exact stock/transfer
  UI->>API: PUT matrix or variant stock / POST transfer
  API->>ST: Authorized input
  ST->>DB: Begin transaction, lock Product row
  ST->>DB: Read current variants and baseline
  alt Valid baseline and quantities
    ST->>DB: Create/update exact variants and allocations
    ST->>DB: SUM ProductSize.stock, update Product.stock
    ST->>DB: Commit
    API-->>UI: Success then reload inventory
  else Invalid, stale or excessive allocation
    ST->>DB: Rollback
    API-->>UI: Error, retain draft and reload
  end
~~~

~~~mermaid
flowchart TD
 A([Inventory request]) --> B{Authorized operation?}
 B -- No --> X([Deny])
 B -- Yes --> C[Lock product within transaction]
 C --> D{Matrix baseline current?}
 D -- No --> Y([Rollback and reload])
 D -- Yes or individual edit --> E{Allocation or absolute stock?}
 E -- Allocation --> F[Check each size source; conserve per-size total]
 E -- Stock --> G[Validate nonnegative absolute quantities]
 F --> H{Valid quantities and variant ownership?}
 G --> H
 H -- No --> Y
 H -- Yes --> I[Apply changes, sum all variants, update parent]
 I --> J([Commit])
~~~

New named colors and sizes are independent of unassigned stock. Matrix allocate mode validates exact saved baseline, ensures existing parent equals variant sum, and shifts quantities from reserved unspecified color per size. Delete operations reject stock/assigned photographs/historical dependency or unresolved allocations as applicable. [Product](../backend/src/services/product.service.js), [ProductColor](../backend/src/services/productColor.service.js), [ProductSize](../backend/src/services/productSize.service.js), [size guide](../backend/src/services/product-size-guide.service.js).

## 3. COD checkout and fulfillment (C07, C09, O04)

~~~mermaid
sequenceDiagram
  actor C as Customer
  participant API as Order API
  participant DB as MySQL transaction
  participant O as Operator
  participant S as Staff order service
  C->>API: GET /api/orders/checkout
  API-->>C: Cart and server totals
  C->>API: POST /api/orders paymentMethod=COD
  API->>DB: Lock cart, obtain items and current stock/price
  API->>DB: Validate promo ownership, claim capacity if present
  API->>DB: Lock products and acquire exact variant stock
  API->>DB: Create PENDING order, payment PENDING, inventory COMMITTED
  API->>DB: Save item snapshots, consume cart, allocation event + notifications
  DB-->>API: Commit
  API-->>C: 201 order
  O->>S: PATCH status PREPARING
  S->>DB: Lock order, conditional current-state update, notify
  O->>S: PATCH status SHIPPED
  S->>DB: Lock and update, consume held COD promotion, notify
  O->>S: PATCH COMPLETED + codPaymentReceived=true
  S->>DB: Lock and claim SHIPPED, set completedAt DB time
  alt COD receipt confirmed
    S->>DB: Set PAID and paidAt, award points once, notify
    DB-->>S: Commit
    S-->>O: Success
  else Receipt confirmation absent or invalid status
    S->>DB: Rollback
    S-->>O: Reject
  end
  C->>API: GET /api/orders/:id
  API-->>C: Own order and stored snapshots
~~~

~~~mermaid
stateDiagram-v2
  [*] --> PENDING: COD order created, committed stock
  PENDING --> PREPARING: operator
  PENDING --> CANCELLED: eligible cancellation
  PREPARING --> SHIPPED: consume held promotion
  SHIPPED --> COMPLETED: explicit receipt and paid completion
  SHIPPED --> CANCELLED: eligible operator cancellation, return pending
  CANCELLED --> [*]
  COMPLETED --> [*]
~~~

The state diagram is the fulfillment state machine. Payment starts PENDING and becomes PAID only on eligible COD completion with explicit receipt confirmation (if not already paid). No second stock deduction during fulfillment. completedAt is a database-clock timestamp, COD paidAt uses new Date() in the status service. Customer cancellation is PENDING only. The system records raw PURCHASE events on accepted COD checkout, while the revised recommender waits for eligible paid completed COD. [Order service](../backend/src/services/order.service.js), [staff status](../backend/src/services/staff.service.js), [reward award](../backend/src/services/reward.service.js), [lifecycle](../backend/src/services/order-lifecycle.service.js).

## 4. VNPay sandbox payment, return and IPN (C10, X02)

~~~mermaid
sequenceDiagram
  actor C as Customer browser
  participant O as Order API
  participant P as Payment service
  participant DB as MySQL
  participant V as VNPay sandbox
  C->>O: POST /api/orders paymentMethod=VNPAY
  O->>DB: Cart lock, claim promo, reserve exact stock, save order/items
  O->>DB: Consume cart, expiry = DB UTC now + 15 min, notify
  DB-->>O: Commit PENDING / RESERVED
  C->>P: POST /api/payments/vnpay/create {orderId}
  P->>DB: Verify owner, state, receipt and deadline
  P-->>C: Signed payment URL HMAC-SHA512
  C->>V: Redirect to hosted sandbox
  V->>P: GET /api/payments/vnpay/ipn
  V-->>C: Browser return URL
  C->>P: GET /api/payments/vnpay/return
  Note over P,DB: Return and IPN share processCallback and may arrive in either order
  P->>P: Check signature, merchant, scalar fields, status, amount
  alt Verified successful receipt
    P->>DB: T1 lock order; unique transactionNo receipt; consume held promo
    DB-->>P: Commit durable receipt
    P->>DB: T2 lock order, inspect primary receipt and allocation
    alt Eligible pending reservation received before deadline
      P->>DB: Claim once; PAID/PREPARING, COMMITTED; paidAt=receipt time
      P->>DB: Award points, purchase events, audit and notifications
      DB-->>P: Commit (no second stock deduction)
    else Late / unclear / conflicting capture
      P-->>P: Preserve receipt; reconciliation required
    end
    P-->>V: IPN RspCode and Message
    P-->>C: 303 to /orders/:id if settled, otherwise result HTML
  else Valid failure
    P->>DB: Conditional FAILED only if no successful receipt
    P-->>C: Payment not confirmed page or JSON
  else Invalid signature / amount / status
    P-->>V: Reject code, no successful write
    P-->>C: Error/result page
  end
~~~

~~~mermaid
flowchart TD
 A([Provider response]) --> B{Signature, merchant, amount and status valid?}
 B -- No --> X([Reject])
 B -- Yes --> C{Successful response?}
 C -- No --> D[Set FAILED conditionally, preserve prior receipt] --> Y([Unconfirmed])
 C -- Yes --> E[Record unique successful receipt and commit]
 E --> F{Primary receipt, pending, allocation eligible and timely?}
 F -- No --> G([Reconciliation or already settled])
 F -- Yes --> H[Conditional settlement transaction]
 H --> I[PAID/PREPARING, committed allocation, rewards/events/alerts]
 I --> J([Acknowledged and redirect for browser])
~~~

Signing uses sorted URL-encoded query parameters, vnp_Amount = integer VND ×100, UTC+7 provider timestamp YYYYMMDDHHmmss, actual reservation deadline, HMAC-SHA512. Callback requires matching merchant, transaction reference, amount and compatible response/transaction status. Unique receipt and conditional settle prevent replay effects. Legacy NONE allocations can acquire stock during settlement only if explicitly classified. Captured payment survives settlement failure for review. No automatic refund. [Payment service](../backend/src/services/payment.service.js), [vnpay](../backend/src/utils/vnpay.js), [payment return helper](../backend/src/utils/payment-return.js).

## 5. Cancellation, expiry and physical return (C11/O05/A06)

~~~mermaid
sequenceDiagram
  actor C as Customer / operator
  participant API as Order lifecycle API
  participant DB as MySQL
  participant J as Reservation worker
  C->>API: PATCH cancel (owner pending) or operator transition
  API->>DB: Lock Order, check ownership / state / receipt
  alt Eligible pending cancellation
    API->>DB: Claim CANCELLED, release held promo if applicable
    API->>DB: Restore exact variants if reserved/committed and set RELEASED
    API->>DB: Lifecycle event and notifications; commit
  else Eligible shipped cancellation (operator)
    API->>DB: Claim CANCELLED and RETURN_PENDING; do not restore stock
    API->>DB: Record event and commit
    C->>API: POST /api/staff/orders/:id/return + attestation/note
    API->>DB: Lock and check both grants, return pending
    API->>DB: Claim RELEASED, restore exact variants, audit; commit
  else Captured/legacy ambiguity or repeated request
    API-->>C: Reject or require Admin reconciliation
  end
  J->>DB: Every 30s find expired pending reserved orders without success receipt
  J->>API: expireReservation
  API->>DB: Lock, recheck DB clock and receipt, release if eligible
  DB-->>API: Commit once or no-op
~~~

~~~mermaid
flowchart TD
 A([Cancel / expiry]) --> B[Lock Order and recheck current state]
 B --> C{Known eligible allocation and no unreviewed capture?}
 C -- No --> X([Reject / Admin review])
 C -- Yes --> D{Shipped?}
 D -- No --> E[Claim cancellation; restore acquired variants; release held promo]
 E --> H([Commit])
 D -- Yes --> F[Set RETURN_PENDING and cancel]
 F --> G{Whole order physically returned and resellable?}
 G -- No --> W([Wait for authorized return])
 G -- Yes --> I[Both grants; claim RELEASED; restore exact stock once]
 I --> H
~~~

Only a held promotion is released. A consumed promotion/financial capture is preserved for appropriate manual review. Expiry ignores durable successful receipt. No automatic cart reconstruction. [Order cancellation](../backend/src/services/order.service.js), [lifecycle service](../backend/src/services/order-lifecycle.service.js), [worker](../backend/src/jobs/reservation-expiry.js).

## 6. Personal reward redemption (C12)

~~~mermaid
sequenceDiagram
  actor C as Customer
  participant API as Rewards API
  participant DB as MySQL
  C->>API: GET rewards / my-points
  API->>DB: Read enabled RewardOption and own points
  API-->>C: Available tiers and balance
  C->>API: POST /api/rewards/redeem {rewardCode}
  API->>DB: Begin transaction, lock current RewardOption by code
  alt Enabled tier and sufficient points
    API->>DB: Conditional decrement User.points
    API->>DB: Create unique PromoCode, one use, 30-day expiry
    API->>DB: Assert unused historical code, create RewardRedemption + alert
    DB-->>API: Commit
    API-->>C: Voucher, promo, redemption
  else Disabled/missing tier or insufficient points
    DB-->>API: Rollback
    API-->>C: Error
  end
  C->>API: Apply voucher at checkout
  API->>DB: Match promo code and redemption, verify owner and valid issuance
  API-->>C: Eligible discount or not found
~~~

~~~mermaid
flowchart TD
 A([Redeem]) --> B[Lock configured tier]
 B --> C{Exists and enabled?}
 C -- No --> X([Reject])
 C -- Yes --> D{Atomic points claim succeeds?}
 D -- No --> X
 D -- Yes --> E[Create promotion and redemption, notify]
 E --> F{Transaction succeeds?}
 F -- No --> Y([Rollback all effects])
 F -- Yes --> G([Issue personal voucher])
~~~

Existing issued terms are independent of future RewardOption edits/deletion. Ambiguous historical ownership must fail when identifiable by redemption relationship. Codes with no surviving redemption link cannot be inferred from name/prefix. [Redeem service](../backend/src/services/redeem.service.js), [ownership](../backend/src/services/reward-voucher-ownership.js), [reward service](../backend/src/services/reward.service.js).

## 7. Customer and operator support conversation (C13, O07, U05)

~~~mermaid
sequenceDiagram
  actor C as Customer
  participant API as Support API
  participant DB as MySQL
  actor S as Admin / authorized Staff
  C->>API: POST /api/support JSON subject,message
  API->>DB: Transaction create ticket OPEN and eligible operator alerts
  DB-->>API: Commit
  S->>API: GET /api/staff/support
  API-->>S: Inbox
  S->>API: GET /api/staff/support/:id
  API->>DB: Mark staff read; OPEN may become IN_PROGRESS
  API-->>S: Conversation
  S->>API: POST /api/staff/support/:id/reply {replyText}
  API->>DB: Lock ticket, reject CLOSED, append reply and notify owner
  DB-->>API: Commit
  C->>API: GET /api/support/my-tickets/:id
  API-->>C: Own conversation in chronological order
  C->>API: POST /api/support/my-tickets/:id/reply
  API->>DB: Lock ticket, verify owner, append customer reply, OPEN and unread for staff
  API->>DB: Create eligible support alerts and commit
  S->>API: PATCH /api/staff/support/:id/status
  API->>DB: Validate enum and update ticket state
  S->>API: GET /api/notifications
  API-->>S: Own currently eligible list/count
  S->>API: PATCH /api/notifications/:id/read {}
  API->>DB: Owner and current permission scoped update
~~~

~~~mermaid
flowchart TD
 A([Open or reply to ticket]) --> B{Authorized operator or ticket owner?}
 B -- No --> X([Deny])
 B -- Yes --> C{Reply requested?}
 C -- No --> D[Read conversation; operator read state may update]
 C -- Yes --> E{Nonempty JSON text and not CLOSED?}
 E -- No --> X
 E -- Yes --> F[Lock ticket; append text; update status/read flags]
 F --> G[Create recipient alert in same transaction]
 G --> H([Commit and refresh conversation])
 D --> H
~~~

Status is OPEN/IN_PROGRESS/RESOLVED/CLOSED. Customer follow-up reopens nonclosed conversation. An operator reply moves nonresolved to IN_PROGRESS; resolved reply retains RESOLVED. Explicit status changes accept the defined values. Ticket-read and notification-read are separate. Text submissions have no submission-key retry guarantee. [Support service](../backend/src/services/support.service.js), [notifications](../backend/src/services/notification.service.js), [staff routes](../backend/src/routes/staff.routes.js).

## 8. Visual Search (C02, A05)

~~~mermaid
sequenceDiagram
  actor C as Visitor
  participant UI as VisualSearch page
  participant API as Search service
  participant IDX as JSON index / identity check
  participant W as CLIP worker
  participant DB as MySQL and photo files
  C->>UI: Select photo, Search
  UI->>API: POST /api/visual-search?limit=8 (multipart image)
  API->>IDX: Validate model and target catalog identity
  API->>W: Bytes + extension
  W->>W: Decode, EXIF RGB, preprocess 224x224, q8 CPU inference
  W-->>API: L2-normalized 512-vector
  API->>DB: Query active in-stock indexed products, check image URL/bytes
  API->>API: Cosine for current images, max per product, sort and top-K
  API-->>UI: Products + score, matchedImageId, metadata
  UI-->>C: Ranked cards
  opt Return from Product Details
    UI->>UI: Restore cached image, results, scroll without inference
  end
~~~

~~~mermaid
flowchart TD
 A([Image received]) --> B{Supported format and size?}
 B -- No --> X([Reject])
 B -- Yes --> C{Compatible model/index and worker available?}
 C -- No --> Y([Busy/unavailable])
 C -- Yes --> D[Local image embedding]
 D --> E[Filter current eligible products and photo fingerprints]
 E --> F[Cosine and max per product]
 F --> G[Stable score/ID ordering, top K]
 G --> H([Return ranked results or empty])
~~~

Index administration: validate local profile/resolved identity/pinned model → acquire exclusive build lock → read images in order → reuse compatible unchanged byte fingerprints or infer → skip unsupported/unreadable entries → atomically write JSON → release lock on exit. No automatic index rebuild after product update. [Search service](../backend/src/services/visual-search.service.js), [catalog index](../backend/src/services/catalog-index.service.js), [worker](../backend/src/utils/visual-embedding-worker.js), [ranking](../backend/src/utils/visual-vectors.js).

## 9. Personalized recommendation (C05)

~~~mermaid
sequenceDiagram
  actor C as Customer
  participant UI as Home / Product Detail / Picks
  participant B as Behavior API
  participant R as Recommendation service
  participant DB as MySQL
  C->>UI: View product / add wishlist / add cart
  UI->>B: POST /api/behaviors after supported action
  B->>DB: Append raw authenticated event
  UI->>R: GET /api/recommendations?limit=12
  R->>DB: Group customer daily behavior + eligible paid order/product
  DB-->>R: Latest 150 effective signals
  alt At least 3 signals and available unseen candidates
    R->>R: Weighted category/brand/gender and average base price
    R->>DB: Primary 8K matching, optional backfill 4K and customer popularity
    R->>R: Personalized score and rank
  else Sparse history or no candidates
    R->>DB: Available newest 4K with customer popularity
    R->>R: Cold-start score
  end
  R-->>UI: Products, recommendationScore, reason, source
  UI-->>C: Personalized Picks or discovery fallback
~~~

~~~mermaid
flowchart TD
 A([Recommendation query]) --> B[Resolve authenticated account and effective signals]
 B --> C{Three effective signals?}
 C -- No --> D[Cold-start available pool]
 C -- Yes --> E[Build profile and retrieve unseen candidates]
 E --> F{Any candidates?}
 F -- No --> D
 F -- Yes --> G[Personalized scoring]
 D --> H[Popularity/rating/newness/featured]
 G --> I[Sort and limit]
 H --> I
 I --> J([Read-only results])
~~~

Public related-products path uses the source product's attributes, no personal profile. Current paid-order predicate and daily grouping prevent misleading raw PURCHASE/repeat contributions. [Recommendation service](../backend/src/services/recommendation.service.js), [signals](../backend/src/services/recommendation-signals.js), [behavior](../backend/src/services/behavior.service.js).

## 10. Daily analytics and reporting (O08)

~~~mermaid
sequenceDiagram
  actor S as Admin / staff with VIEW_REPORTS
  participant UI as Reports UI
  participant A as Daily report controller
  participant R as Daily report service
  participant DB as MySQL
  participant E as Export service
  S->>UI: Pick endDate and 1 / 7 / 30 days
  UI->>A: GET /api/dashboard/daily?endDate=YYYY-MM-DD&days=7
  A->>A: Authorize and validate calendar range
  A->>R: Business period
  R->>R: UTC+7 dates to inclusive start/exclusive end UTC
  R->>DB: RepeatableRead transaction of seven grouped SQL queries
  DB-->>R: Created, paid, completed, cancel/expiry, customers, units, products
  R->>R: Fill zero calendar days, aggregate totals/distributions
  R-->>A: period,daily,totals,products,fulfillment,paymentMethods
  alt JSON
    A-->>UI: success,data
    UI-->>S: Charts, KPI, daily table
  else Export requested
    A->>E: Same data, format csv/xlsx
    E-->>UI: Download content
  end
~~~

~~~mermaid
flowchart TD
 A([Period selected]) --> B{Authorized and valid endDate/days?}
 B -- No --> X([Deny or invalid input])
 B -- Yes --> C[Compute UTC+7 period]
 C --> D[Aggregate SQL by appropriate timestamps]
 D --> E[Zero-fill dates and total metrics]
 E --> F{Export format provided?}
 F -- No --> G([JSON charts/table])
 F -- Yes --> H([CSV or XLSX])
~~~

Paid revenue uses paidAt and current PAID, created order volume uses createdAt, completion uses completedAt, cancellation counts earliest recorded CANCELLED/EXPIRED event per order. Paid units are sum of OrderItem.quantity joined to eligible orders; revenue does not join item rows, preventing duplicate totals. New customers use createdAt and CUSTOMER. Product sales use saved unit prices. Historical missing timestamps/events excluded. Staff Overview uses independent completion aggregate, not paginated orders. [Daily service](../backend/src/services/daily-report.service.js), [controller](../backend/src/controllers/daily-report.controller.js), [export](../backend/src/services/daily-report-export.js), [Staff completion summary](../backend/src/services/staff.service.js).

These diagrams intentionally prioritize the high-risk/technical flows rather than repetitive CRUD. See [Use Case mapping](use-case-specification.md) and the [database cardinality table](database-design.md#3-complete-fk-and-cardinality-mapping-for-uml-reconstruction) for manual UML reconstruction.
