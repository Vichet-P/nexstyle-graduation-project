# Use Case specification

## 1. Scope and actors

The system boundary is NexStyle web application including frontend, backend, database, local recommendation and Visual Search. Model, index, database and algorithms are internal components. Actors represent a user role or external system interacting across this boundary.

| ID | Actor | Responsibilities and boundary |
| --- | --- | --- |
| G | Guest / visitor | Public homepage, search/filter, product detail, related items, Visual Search, registration and login/reset. No authenticated personal data. |
| U | Authenticated account (abstract actor) | Normal sign-in, session, own profile/password and personal notification feed. |
| C | Customer | Public browsing, recommendations, wishlist/cart, checkout, own orders/rewards/support/reviews. |
| A | Administrator | Catalog, category/homepage/customer/staff management, permissions/schedules, promotions/reward tiers, all operational orders/support/inventory, reports and visual index administration. |
| S | Staff | Own schedule/profile/notifications and explicitly granted operational modules. Neither role assignment nor all grants make Staff an Admin. |
| V | VNPay sandbox | Hosted payment and signed payment return/IPN when normal original integration is configured. |
| E | Email service (Gmail SMTP) | Password reset delivery when external email is configured. JSON transport in local testing is internal and has no remote recipient. |

Customer, Administrator and Staff specialize the abstract Authenticated account actor. Guest is a session/access state, not a stored User.role. Registered actors may also use public browsing flows. ADMIN can enter Staff workspace by the role route and bypass permission middleware. Do not draw an inheritance relation from Staff to Admin. Shipping/delivery and COD receipt are human actions, not connected logistics or banking APIs.

## 2. Overall Use Case diagram (editable PlantUML)

Legend: Cxx = customer/public case, Axx = Admin-only case, Oxx = shared operational case, Uxx = common account case. Internal validation included by a base case is drawn as a use case within the boundary. Association lines are undirected in UML. PlantUML source below can be pasted into a UML editor/renderer.

~~~plantuml
@startuml
left to right direction
skinparam packageStyle rectangle
actor "Guest / visitor" as G
actor "Authenticated account" as U
actor Customer as C
actor Administrator as A
actor Staff as S
actor "VNPay sandbox" as V
actor "Email service" as E
C --|> U
A --|> U
S --|> U
rectangle NexStyle {
  package "Account" {
    usecase "U01 Sign in / sign out" as U01
    usecase "U02 Register customer" as U02
    usecase "U03 Manage own profile / password" as U03
    usecase "U04 Recover password" as U04
    usecase "U05 View / read own notifications" as U05
  }
  package "Customer storefront" {
    usecase "C01 Browse and discover catalog" as C01
    usecase "C02 Search by photograph" as C02
    usecase "C03 View product details" as C03
    usecase "C04 View size guide" as C04
    usecase "C05 View personal recommendations" as C05
    usecase "C06 Manage wishlist / cart" as C06
    usecase "C07 Checkout" as C07
    usecase "C08 Apply promotion" as C08
    usecase "C09 Pay using COD" as C09
    usecase "C10 Pay using VNPay" as C10
    usecase "C11 View orders / cancel" as C11
    usecase "C12 Redeem reward" as C12
    usecase "C13 Customer support conversation" as C13
    usecase "C14 Manage own review" as C14
    usecase "X01 Validate current cart and totals" as X01
    usecase "X02 Verify provider response" as X02
  }
  package "Management" {
    usecase "O01 Manage products / media / guide" as O01
    usecase "O02 View inventory" as O02
    usecase "O03 Manage inventory / transfer" as O03
    usecase "O04 Manage orders / fulfillment" as O04
    usecase "O05 Confirm return" as O05
    usecase "O06 Manage public promotions" as O06
    usecase "O07 Manage support conversations" as O07
    usecase "O08 View reports / export" as O08
    usecase "O09 View own schedule" as O09
    usecase "A01 Manage categories / homepage" as A01
    usecase "A02 Manage customers / staff" as A02
    usecase "A03 Manage permissions / schedules" as A03
    usecase "A04 Manage reward tiers" as A04
    usecase "A05 Manage visual index" as A05
    usecase "A06 Reconcile historical / captured orders" as A06
    usecase "A07 Create / remove inventory structure, save matrix" as A07
  }
}
G -- U01
G -- U02
G -- U04
G -- C01
G -- C02
G -- C03
G -- C04
U -- U01
U -- U03
U -- U05
E -- U04
C -- C01
C -- C02
C -- C03
C -- C04
C -- C05
C -- C06
C -- C07
C -- C08
C -- C09
C -- C10
C -- C11
C -- C12
C -- C13
C -- C14
C04 ..> C03 : <<extend>>
C07 ..> X01 : <<include>>
C08 ..> C07 : <<extend>>
C09 ..> C07 : <<extend>>
C10 ..> C07 : <<extend>>
C10 ..> X02 : <<include>> (on provider response)
V -- C10
V -- X02
A -- O01
A -- O02
A -- O03
A -- O04
A -- O05
A -- O06
A -- O07
A -- O08
A -- O09
A -- A01
A -- A02
A -- A03
A -- A04
A -- A05
A -- A06
A -- A07
S -- O01
S -- O02
S -- O03
S -- O04
S -- O05
S -- O06
S -- O07
S -- O08
S -- O09
O05 ..> O04 : <<extend>>
A06 ..> O04 : <<extend>>
A07 ..> O03 : <<extend>>
@enduml
~~~

The payment variants extend the common checkout at payment-method selection (mutually exclusive for a given order). Provider verification is mandatory for the provider response phase of VNPay, including return/IPN. Login is a precondition for protected features and may be a separate prior session, so it is not modeled as an include on every protected use case. Order alerts, raw behavior logging, stock mutation, reward calculation, refund review and algorithms are automated steps inside cases, not actors. Export is a subflow of O08. Opening a size guide is optional only if configured.

### UML editor reconstruction table

Use the IDs above as ellipse labels/identities. Draw system boundary rectangle NexStyle and packages Account, Customer storefront, Management. Use solid actor associations, solid generalization with hollow triangle pointing to base actor, dashed include from base to included use case and dashed extend from extension to base. Place the external service actors outside the system.

| Relationship | Source → target / associations | Condition |
| --- | --- | --- |
| Generalization | C → U, A → U, S → U | Shared authenticated account capabilities |
| Actor association | G: U01,U02,U04,C01,C02,C03,C04 | Public access |
| Actor association | U: U01,U03,U05 | Authenticated common functions |
| Actor association | C: C01–C14 | Customer experience (some cases require login) |
| Actor association | A: O01–O09,A01–A07 | Admin management rights |
| Actor association | S: O01–O09 | Subject to named grants except personal schedule |
| Actor association | E: U04; V: C10,X02 | External supporting actors only for actual integration |
| Include | C07 → X01 | Backend validates cart variants/price/promo/stock |
| Include | C10 → X02 | Required when provider response arrives |
| Extend | C04 → C03 | Valid enabled size guide |
| Extend | C08 → C07 | Optional promo/voucher |
| Extend | C09 → C07; C10 → C07 | Selected payment method |
| Extend | O05 → O04 | Cancelled shipped order with return pending, both grants |
| Extend | A06 → O04 | Captured/legacy data requires review, Admin only |
| Extend | A07 → O03 | Structural variant/matrix operations, Admin only |

## 3. Permission matrix

All protected use cases require an active authenticated account. The route/controller/service contract is the authorization source. Staff needs the following assignment(s); Admin passes permission middleware automatically.

| Grant | Use case and limitation |
| --- | --- |
| MANAGE_PRODUCTS | O01, product metadata, photo assignment, colors and guide. Explicit stock writes require MANAGE_INVENTORY additionally. |
| VIEW_INVENTORY or MANAGE_INVENTORY | O02, view stock and own classified inventory alert visibility. |
| MANAGE_INVENTORY | O03 exact stock changes and transfer endpoint. A07 batch matrix/add or remove variant/eligible color operations retain explicit ADMIN guard. |
| MANAGE_ORDERS | O04 order list/detail/status and completion overview. O05 requires both order and inventory grants. |
| MANAGE_PROMOTIONS | O06 public promotion list/detail/create/edit/send/delete. Staff cannot manage personal reward vouchers or tiers. |
| MANAGE_SUPPORT | O07 operational ticket list/detail/reply/status. |
| VIEW_REPORTS | O08 existing and daily reports/export. The separate recommendation stats route is ADMIN/STAFF role-scoped, not VIEW_REPORTS-scoped. |
| VIEW_NOTIFICATIONS | Catalog definition retained. Personal feed U05 is authenticated by ownership, classified operational records still require corresponding grants. |
| Own account only | O09 staff schedule /me and U03/U05, current account identity. |

Route tree grants Staff pages via workspace logic; direct API requests still use live middleware. Admin-only routes A01–A07 retain explicit role guards. No automatic permission assignment is performed in these use cases. [Backend guards](../backend/src/middlewares/permission.middleware.js), [routes](../backend/src/routes/), [frontend routes](../frontend/src/routes/AppRoutes.jsx).

## 4. Grouped functional specifications

Each row gives the trigger, preconditions, main success flow, postcondition and exceptions. Steps are ordered with arrows. Model the listed exceptions as conditional/alternate flows when drawing detailed use cases.

### Common account

| ID / goal | Precondition | Main flow and postcondition | Alternative / exception |
| --- | --- | --- | --- |
| U01 sign in/out | Account exists, current session may be absent | Enter credentials → validate input and bcrypt → check active role → issue JWT pair and cookie → route to workspace. Logout revokes session and clears cookie/client state. | Invalid credentials, disabled account, refresh rejected, old password binding, HTTP 401/403. |
| U02 register | Guest, unused email | Enter name/email/password/confirm → validate → hash → create CUSTOMER and Cart → issue sessions. | Duplicate email 409, invalid input 422. Staff/Admin creation uses A02. |
| U03 account settings | Authenticated | GET own profile → edit permitted fields or upload avatar → save. Password change verifies current password and invalidates previous password-bound tokens. | Invalid fields, email conflict, wrong password or session expiration. |
| U04 recover password | Valid email format | Request code → rate-limited lookup → if account exists persist digest/expiry and send using configured mail transport → verify code → replace password and consume code. | Generic response for unknown email, expired/invalid code, rate limit, SMTP unavailable. Local test JSON transport has no external mail. |
| U05 personal notifications | Authenticated | Read only own eligible feed and server unread count → inspect alert → mark one or all read → navigate recognized destination → sync shared count. | Permission revoked, missing/foreign notification, stale response or network failure → deny or preserve confirmed data. No grant alone discloses another account's records. |

### Customer / public

| ID / goal | Precondition | Main flow and postcondition | Alternative / exception |
| --- | --- | --- | --- |
| C01 discover catalog | None | Open home/categories/collection → search/filter/sort/page → load product results. | Empty category/result, request failure. Men/Women include Unisex. |
| C02 Visual Search | Valid image, compatible model/index | Choose JPEG/PNG/WebP → upload one → validated decode → CLIP embedding → cosine ranking current eligible products → open result. | Invalid/oversized image, busy/lock or incompatible index, no results. Unrelated query can still rank products. |
| C03 inspect product | Product exists | Load details/media → choose named color if applicable → display exact size stock, price and related recommendations → choose variant and quantity. Authenticated view may persist VIEW. | Archived/missing, sold-out or unresolved variant → block purchase; legacy size-only path preserved. |
| C04 size guide | C03 plus valid enabled guide | Select Size guide → show actual cm measurements and notes → close. | Link hidden if guide invalid/empty/disabled. |
| C05 personalized picks | Authenticated | Fetch own effective signals → build preference profile or cold start → score/filter current available product pool → display Top-K and explanation. | Sparse history or no unseen candidates → cold start. Error state; session change clears previous personal results. |
| C06 wishlist/cart | Authenticated, valid product/variant | Save/remove wishlist. Choose color/size → add exact variant to own cart → update quantity/remove → refresh persisted total. | Not enough stock, invalid variant, unresolved legacy item needs reselection, lost session. |
| C07 checkout | Authenticated, nonempty valid cart, supported delivery details | Preview cart → choose delivery/payment → optional C08 → X01 backend computes amount → acquire exact stock and promo capacity → create order snapshots and consume purchased cart atomically → payment branch. | Empty cart, stock changed, owner mismatch, invalid promo, address absent, unsupported method or failed DB transaction. |
| C08 apply promotion | Authenticated, nonempty valid total | Submit code and cart total → check active/time/minimum/usage and personal owner → show estimated discount, recheck inside C07 before consumption. | Foreign, expired, disabled or exhausted code; preview can become stale. |
| C09 COD | C07 selected COD | New order PENDING, payment PENDING, inventory COMMITTED → follow O04. Receipt only on approved fulfillment completion. | Eligible cancellation releases stock once or return pending. |
| C10 VNPay | C07 selected VNPay, sandbox enabled | PENDING reservation → request signed URL → provider payment → verified return/IPN → record receipt → settle once, show order status. | Provider disabled, expired, invalid signature/amount, failed callback, late/duplicate receipt, manual reconciliation. |
| C11 own orders / cancel | Authenticated owner | View order history + stored snapshots/lifecycle → eligible pending cancellation → guarded allocation release and customer/operational alerts. | Nonowner/missing, nonpending, unclear legacy/captured receipt requires review. |
| C12 redeem personal reward | Authenticated, enabled configured tier and sufficient points | View balance/tier → select code → lock tier, conditional point deduction, create one-use promotion + redemption + notification in same transaction → view voucher. | Disabled/missing tier, insufficient points, conflict rolls back. Owner-only application at checkout. |
| C13 text support | Authenticated | Create subject/body → ticket OPEN and operator alert → read own conversation and reply → staff/customer follow-up/status. | Blank text, wrong owner, CLOSED rejects reply, request failure. No upload or download feature in active route. |
| C14 review | Authenticated; existing product | View reviews, submit rating/comment, edit/delete own review → persist one review per user/product. | Duplicate review, invalid rating, nonexistent product or nonowner. No verified-purchase requirement is imposed by the current review service. |

### Administrator-only

| ID / goal | Precondition | Main flow and postcondition | Alternative / exception |
| --- | --- | --- | --- |
| A01 categories/homepage | Admin | Create/edit/delete category under constraints → configure hero/category cards and publication dates/status/order → show applicable public content. | Category referenced, malformed images, invalid schedule/link, unpublished content omitted. |
| A02 customer/staff administration | Admin | List accounts → enable/disable customer or create/edit/disable/reset operator password using validated fields and ADMIN/STAFF role. | Duplicate email, invalid account/role/password. Admin can select ADMIN or STAFF role for an operator, subject to self-role/status restrictions. A Staff permission grant alone cannot change role. |
| A03 permissions / schedules | Admin | View definitions and StaffPermission rows → grant/remove assignment → current staff recheck updates access → create/edit/delete work dates and shift. | Invalid role/assignment/date, duplicate grant. Revocation denies later protected APIs. |
| A04 configured reward tiers | Admin | Create/edit/disable/delete RewardOption, validate code/points/type/value → updated customer available tier list. | Duplicate code, invalid value, missing row. Previously issued voucher terms remain. |
| A05 visual index management | Admin | View status/coverage → request explicit refresh after approved catalog changes → validate DB/model and acquire lock → generate/reuse embeddings → publish compatible index. | Busy/rate limit, invalid model/index, unsupported files skipped, retain valid previous index on failure. |
| A06 reconcile commerce | Admin | Inspect recorded receipts/legacy state → evidence-backed classify, retry verified receipt settlement or captured-order cancellation when allowed. | No receipt, allocation unknown/invalid, insufficient evidence, late capture; manual financial/reward review. |
| A07 structure and inventory matrix | Admin | Create size rows, remove eligible unused size/color or save full matrix → verify baseline and product ownership → atomic variant changes and parent total. | Stale inventory 409/conflict, protected reference, positive stock/assigned media on color removal, excessive per-size allocation. |

### Shared operator use cases

| ID / goal | Precondition | Main flow and postcondition | Alternative / exception |
| --- | --- | --- | --- |
| O01 catalog edit | MANAGE_PRODUCTS/Admin | Search management products → edit information, prices/discount, feature/archive, photos and named color metadata → save product-level guide. | Invalid money, color key or category/image, protected stock write requires inventory grant. Metadata/media/stock saves can partially succeed across distinct requests. |
| O02 inventory read | VIEW_INVENTORY or MANAGE_INVENTORY/Admin | List parent and variant totals, exact color/size stock and status → identify discrepancy without automatic reconciliation. | Denied after revocation, unavailable stock/error. |
| O03 inventory edit | MANAGE_INVENTORY/Admin | Select exact variant ID or two owned variants for transfer → lock product → validate and mutate quantities → recalculate parent in same transaction. | Negative/insufficient stock, nonexistent/foreign variant, conflicting state. Structural operations A07 separately Admin-only. |
| O04 order fulfillment | MANAGE_ORDERS/Admin | List/search/filter order → inspect snapshot/payment/allocation → choose permitted next status → transactional claim, update and notify. COD confirms receipt explicitly on completion. | Invalid transition, unpaid VNPay, legacy/captured allocation needs review. Prevent duplicate reward/inventory effects. |
| O05 confirm return | Both MANAGE_ORDERS and MANAGE_INVENTORY/Admin | Inspect CANCELLED + RETURN_PENDING order → attest whole order physically returned and resellable, provide note → claim RELEASED, restore exact variants once. | Wrong state, incomplete evidence, missing variant, already returned. No automatic financial refund. |
| O06 public promotions | MANAGE_PROMOTIONS/Admin | List public promos → create/edit dates, discount, usage and enabled state → optional send to customers, delete eligible record. | Invalid schedule/usage/value, personal voucher hidden from Staff, historical code/usage restrictions. |
| O07 text support inbox | MANAGE_SUPPORT/Admin | List/filter/search tickets → open and optionally mark ticket read/IN_PROGRESS → reply and notify owner → set defined status. | Access denial, CLOSED reply rejected, invalid id/status/blank reply, network error. |
| O08 reports/export | VIEW_REPORTS/Admin | Load dashboard, select period/date → SQL aggregate → render charts/totals → export CSV/XLSX daily or existing export type. | Invalid period, permission revoked, temporary failure retains last confirmed view, no historical fabricated times. |
| O09 own schedule | Authenticated staff workspace | Fetch schedules for own identity → view Vietnam work-date calendar and shift. | No rows, unauthorized session; Admin manages schedule through A03. |

Evidence traceability: see [final acceptance](final-system-acceptance.md#2-functional-acceptance-matrix) and [workflow diagrams](workflow-diagrams.md). Intended actor specification and actual route authorization are deliberately distinguished in the accompanying [API reference](api-reference.md).
