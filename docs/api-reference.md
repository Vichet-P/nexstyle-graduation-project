# API and frontend route reference

## 1. Contract conventions

Sources: [backend/src/app.js](../backend/src/app.js), [routes](../backend/src/routes/), [controllers](../backend/src/controllers/), [services](../backend/src/services/), [frontend API clients](../frontend/src/api/). Default origin http://localhost:5000, API prefix /api, frontend base VITE_API_BASE_URL=http://localhost:5000/api. The paths in each table are relative to its group. HTTP methods and mounts below are the actual registered routes. Request examples use synthetic placeholders and do not contain secrets.

Access notation: P = public; T = authenticate (valid active account, bearer), O = owner-scoped service using req.user.id, A = ADMIN, S/A = STAFF or ADMIN; grant name = requirePermission with Admin bypass, multiple grants separated by + means both, | means either. Exact middleware is in route files. T/O is not an additional role check; a protected customer UI often uses T/O backend routes. Provider callbacks are public HTTP endpoints with signature and merchant validation. Staff workspace role restrictions in frontend do not replace middleware.

JSON with Content-Type application/json is usual. Frontend passes bearer token, refresh cookie automatically through withCredentials. Uploads use multipart form-data. Body parser accepts bounded JSON/form input, 1 MB limit and inflate:false, form parameter limit 1000 and depth 10. Support requires JSON. Notification PATCH uses {} for body as established in UAT to avoid malformed empty body. Typical responses include success and a domain field (user/product/order/ticket/etc.), errors may use message, code and/or errors. Do not assume a globally uniform envelope. /api/health, /api/staff/access, payment IPN, payment return, export streams and static files have their own shapes.

Common status meanings: 200 query/update; 201 creation; 400 invalid input/business condition; 401 auth missing/expired/invalid or login rejection; 403 role/grant/account denial; 404 missing or deliberately hidden owner-bound item; 409 conflicts/duplicates/stale state; 422 field validation; 413 upload size or body limit where mapped; 415 unsupported request encoding/type; 429 rate limit; 500 server error; 503 backend/AI/provider unavailable or explicitly disabled. Exact status varies by controller. Example invalid login returns 401, disabled login 403, bad registration fields 422, some reward business failures 400. Browser VNPay settled return uses 303. IPN often responds HTTP 200 with provider RspCode and Message even on rejected business verification. Do not interpret HTTP 200 alone as payment settlement.

## 2. Authentication, profile, accounts, schedules

| Mount | Method + relative path | Access | Request / response highlights |
| --- | --- | --- | --- |
| /api | GET /health | P | Health JSON, identifies service availability. |
| /api/auth | POST /register | P | name,email,password,confirmPassword → 201 success,user,accessToken + refresh cookie. CUSTOMER plus Cart created. |
| /api/auth | POST /login | P | email,password → success,user,accessToken + refresh cookie. |
| /api/auth | POST /refresh | P (refresh cookie) | No password/body required, rotate JWT pair after current session validation. |
| /api/auth | POST /logout | P (session cookie where present) | Revoke session/clear cookie. |
| /api/auth | GET /me | T | Current user id/name/email/phone/avatar/address/role/points/createdAt; grants are loaded separately. |
| /api/auth | GET /admin-test | A | Diagnostic Welcome Admin response. |
| /api/password | POST /request-reset | P | email, generic acknowledgement, rate limited. |
| /api/password | POST /verify-code | P | email, six-digit code, rate limited. |
| /api/password | PUT /reset-password | P | email,code,newPassword,confirmNewPassword; code consumed on reset. |
| /api/password | PATCH /change | T/O | currentPassword,newPassword,confirmNewPassword. |
| /api/users | GET /profile | T/O | Own profile. |
| /api/users | PUT /profile | T/O | Validated profile fields, own account identity. |
| /api/users | GET /customers | A | Customer management list. |
| /api/users | PATCH /customers/:id/status | A | isActive boolean, account status. |
| /api/employees | GET / | A | Staff list. |
| /api/employees | POST / | A | Operator account name,email,password, optional phone and role STAFF or ADMIN (default STAFF). |
| /api/employees | PATCH /:id | A | Operator profile changes including role; self-change restrictions apply. |
| /api/employees | PATCH /:id/status | A | isActive. |
| /api/employees | PATCH /:id/reset-password | A | newPassword. |
| /api/employees | GET /permissions | A | Permission definitions. |
| /api/employees | GET /:id/permissions | A | Assigned grants. |
| /api/employees | POST /permissions/assign | A | userId,permissionId. |
| /api/employees | DELETE /permissions/remove | A | JSON userId,permissionId. |
| /api/staff | GET /access | S/A | permissions string array, private no-store, current DB assignments. |
| /api/staff-schedules | GET /me | T/O | Current account schedule. |
| /api/staff-schedules | GET / | A | All schedules. |
| /api/staff-schedules | GET /:id | A | Schedules for target user ID. |
| /api/staff-schedules | POST / | A | userId,workDate,shift. |
| /api/staff-schedules | PATCH /:id | A | Schedule record ID, userId/workDate/shift changes. |
| /api/staff-schedules | DELETE /:id | A | Remove schedule record. |

Passwords are validated and bcrypt hashed (cost 12). Do not use example live tokens/passwords. Registration/reset validation includes email, complexity and confirmation rules, with 8-character uppercase/lowercase/digit minimum and ≤72 UTF-8 bytes. Staff creation has a separate at-least-six-character controller check and permits ADMIN/STAFF role; do not conflate all password policies. Own admin disable and self-role change are denied. Verify status-specific guards from [auth](../backend/src/routes/auth.routes.js), [password](../backend/src/routes/password.routes.js), [users](../backend/src/routes/user.routes.js), [employee](../backend/src/routes/employee.routes.js), [schedule](../backend/src/routes/staffSchedule.route.js).

## 3. Catalog, media and exact variants

| Mount | Method + relative path | Access | Contract |
| --- | --- | --- | --- |
| /api/categories | GET / | P | Categories list. |
| /api/categories | POST / | A | Category name, optional description/imageUrl. |
| /api/categories | PUT /:id | A | Update category. |
| /api/categories | DELETE /:id | A | Remove eligible category (FK restrictions). |
| /api/products | GET / | P | Active product list and pagination. |
| /api/products | GET /:id | P | Product detail. |
| /api/products | GET /manage | MANAGE_PRODUCTS | Management listing, optional includeInactive. |
| /api/products | GET /manage/:id | MANAGE_PRODUCTS | Management detail. |
| /api/products | GET /inventory | VIEW_INVENTORY \| MANAGE_INVENTORY | Management product list for inventory. |
| /api/products | POST / | MANAGE_PRODUCTS + stock guard | Product metadata, stock default 0, image / images URLs, categoryId. Positive creation stock requires MANAGE_INVENTORY. |
| /api/products | PUT /:id | MANAGE_PRODUCTS + stock guard | Provided product fields, stock if authorized. |
| /api/products | DELETE /:id | MANAGE_PRODUCTS | Archive product isActive=false. |
| /api/products | POST /:productId/colors | MANAGE_PRODUCTS | key,name,optional hex → color; stable key generated by UI. |
| /api/products | PATCH /:productId/colors/:colorId | MANAGE_PRODUCTS | name/hex, existing key retained. |
| /api/products | PATCH /:productId/images/:imageId/color | MANAGE_PRODUCTS | colorId or null for shared. |
| /api/products | PATCH /:productId/size-guide | MANAGE_PRODUCTS | sizeGuide object or null. |
| /api/product-sizes | GET / | VIEW_INVENTORY \| MANAGE_INVENTORY | inventory and boolean canManageInventory. |
| /api/product-sizes | GET /:productId | P | sizes list of a product. |
| /api/product-sizes | POST /:productId | A | sizes array with size, stock, optional colorId. Named new individually created variant starts zero. |
| /api/product-sizes | PUT /:id | MANAGE_INVENTORY | Exact ProductSize ID, stock quantity. |
| /api/product-sizes | POST /:productId/transfer | MANAGE_INVENTORY | fromVariantId,toVariantId,quantity. |
| /api/product-sizes | PUT /:productId/matrix | A | mode, baseline, changes. Atomic inventory matrix. |
| /api/product-sizes | DELETE /:productId/colors/:colorId | A | Eligible unused color and zero-stock/unreferenced variants. |
| /api/product-sizes | DELETE /:id | A | Exact eligible size/variant. |
| /api/uploads | POST /single/:folder | T + folder guard | multipart image → imageUrl. |
| /api/uploads | POST /multiple/:folder | T + folder guard | multipart images (≤10) → imageUrls. |
| /uploads | GET /:folder/:filename | P static | Supported stored media served with restrictive headers. |

Folder guards: profiles authenticated, homepage Admin, products/categories MANAGE_PRODUCTS. Category create/update still Admin-only. Allowed folder set products, profiles, categories, homepage. JPEG/PNG/WebP structural checks and max 5 MB each. Public media directory only stores public image assets, no active support file upload. Static file path is not an authorization boundary for private profile imagery, so exclude those files from public distribution.

Product query parameters: search,category,gender,brand,featured,filterType,sale,hasBrand,sort,page,limit. Public list forcibly omits includeInactive; authorized management passes it. MEN and WOMEN filters include UNISEX; explicit UNISEX matches itself. sale/filterType=sale requires valid discount below price. sort=price_asc, price_desc or newest, default createdAt desc; page default 1, limit default 12 capped 100. Response success, products, pagination. Product detail returns success, product. Public detail route uses the same handler as management detail. getProductByIdService uses findUnique(id) with no isActive predicate, so direct public detail may return an archived product. The normal listing, purchase and ranking paths enforce their respective availability conditions. Checkout and ranking independently validate active/stock.

Color/variant matrix example (fictional IDs, allocation means adding units to destination and subtracting from unspecified source per size, stock means absolute quantity):

~~~json
{
  "mode": "allocate",
  "baseline": {
    "productStock": 10,
    "variants": [{"id": 101, "stock": 10}, {"id": 102, "stock": 0}]
  },
  "changes": [{"colorId": 202, "size": "M", "quantity": 4}]
}
~~~

Complete baseline must include every current variant and parent stock. Service uses product ownership and stale checks; quantity nonnegative int, duplicate color/size rejected. New matrix variant sizes S/M/L/XL; historical existing sizes may remain. Absolute mode uses mode="stock". Color stable key uses normalized letters/digits/hyphens, reserved unspecified disallowed for new named color. Hex null or #RRGGBB. Inventory reply does not pretend failed saves succeeded, aggregate scope is variant records.

Size guide example (saved measurements in cm):

~~~json
{
  "sizeGuide": {
    "enabled": true,
    "template": "top",
    "rows": [{"size": "M", "measurements": {"chestWidth": 50, "length": 65}}],
    "notes": "Measure garment flat."
  }
}
~~~

Template top fields chestWidth,length,shoulderWidth,sleeveLength. trousers fields waist,hip,inseam,length. Only configured size rows, distinct, measurements numeric >0 and ≤300, ≤2 decimals, at least one measurement per saved row, notes ≤600, enabled requires rows. Null removes guide. Example is hypothetical, not a measurement for existing product. Source [product-size-guide.service.js](../backend/src/services/product-size-guide.service.js).

## 4. Shopping, reviews and checkout

| Mount | Method + relative path | Access | Contract |
| --- | --- | --- | --- |
| /api/wishlist | GET / | T/O | Own wishlist. |
| /api/wishlist | POST /:productId | T/O | Save product. |
| /api/wishlist | DELETE /:productId | T/O | Remove saved product. |
| /api/wishlist | GET /check/:productId | T/O | Check membership. |
| /api/cart | GET / | T/O | success,cart {items,subtotal,totalItems}. |
| /api/cart | POST / | T/O | productId,productSizeId,quantity (legacy size supported where reliable). |
| /api/cart | PUT /item/:id | T/O | quantity, cart item ID rather than product ID. |
| /api/cart | DELETE /item/:id | T/O | Remove exact owned line. |
| /api/cart | DELETE /clear | T/O | Clear own cart. |
| /api/reviews | GET /product/:productId | P | page,limit; reviews, avg/count/pagination. |
| /api/reviews | POST / | T/O | productId,rating,comment. |
| /api/reviews | PATCH /:id | T/O | rating,comment, own review. |
| /api/reviews | DELETE /:id | T/O | Own review. |
| /api/orders | GET /checkout | T/O | success,checkout; server amount and cart. |
| /api/orders | POST / | T/O | Checkout payload; success,order HTTP 201. |
| /api/orders | GET /my-orders | T/O | success,orders. |
| /api/orders | GET /:id | T/O | success,order, snapshots/lifecycle. |
| /api/orders | PATCH /:id/cancel | T/O | Eligible own pending order cancellation. |

Example exact cart input: {"productId":21,"productSizeId":101,"quantity":1} (illustrative ID). Cart item fields include id,productId,name,image,price,regularPrice,discountPrice,size,productSizeId,color (object or null),variantStock,requiresVariantReselection,quantity,stock,lineTotal. A size-only legacy request may resolve only an unspecified variant. Items with null productSizeId require explicit reselection prior to checkout. Repeated same variant merges quantity; distinct colors coexist separately. Cart read totals are calculated from current product price and quantities, checkout recomputes authoritative values. Review rating/ownership/one-per-product checks are independent of verified purchases.

Checkout accepts paymentMethod COD/VNPAY, optional promoCode,note, deliveryMethod DELIVERY/PICKUP, shippingName,shippingPhone,shippingAddress,saveAddressToProfile,contactMethod,contactValue. Delivery address must be present for delivery (profile fallback). Current shipping fee is zero for both methods. Browser example uses synthetic contact only if actual demo approved. Server snapshots subtotalAmount,discountAmount,shippingFee,totalAmount, status/paymentStatus, ID, promoCodeSnapshot and purchased variant line price/color/size. Client-sent discounts or stock cannot authorize an order.

## 5. Payments, operator orders and reconciliation

| Mount | Method + relative path | Access | Contract |
| --- | --- | --- | --- |
| /api/payments | POST /vnpay/create | T/O | orderId → signed paymentUrl and service response metadata. Disabled local profiles return 503 TEST_PAYMENT_DISABLED before provider interaction. |
| /api/payments | GET /vnpay/ipn | P + provider verification | Signed provider query, RspCode/Message JSON. |
| /api/payments | GET /vnpay/return | P + provider verification | Same callback processing, verified settled browser redirect 303 to http://localhost:5173/orders/:id, else safe HTML; JSON on appropriate Accept. |
| /api/staff | GET /orders | MANAGE_ORDERS | search, orderStatus/status,paymentStatus,deliveryMethod,page,limit. |
| /api/staff | GET /orders/:id | MANAGE_ORDERS | Operational detail and lifecycle flags; canConfirmReturn. |
| /api/staff | PATCH /orders/:id/status | MANAGE_ORDERS | status and codPaymentReceived when applicable. |
| /api/staff | GET /overview/completion-summary | MANAGE_ORDERS | completedOrderCount,paidRevenue, success. Vietnam day. |
| /api/staff | POST /orders/:id/return | MANAGE_ORDERS + MANAGE_INVENTORY | wholeOrderResellable:true, note. |
| /api/staff | GET /commerce-review | A | Outstanding commerce/legacy review records filtered by supported query. |
| /api/staff | POST /orders/:id/classify | A | inventoryAllocationState,promotionAllocationState,note. |
| /api/staff | POST /orders/:id/retry-settlement | A | Retry recorded verified payment settlement. |
| /api/staff | POST /orders/:id/cancel-captured | A | Evidence note, capture review/cancellation. |

Staff list default 10 rows, max 50, page/limit, response orders,pagination,statusCounts,paymentCounts,deliveryCounts,filters. Overview count uses dedicated groupBy over completedAt without pagination limit. Transition table in staff.service.js permits PENDING→PREPARING/CANCELLED, PREPARING→SHIPPED, SHIPPED→COMPLETED/CANCELLED; VNPAY payment must be PAID for fulfillment transitions. COD completion JSON example {"status":"COMPLETED","codPaymentReceived":true}. Direct payment-status edits unsupported. Return/reconciliation note length 10–2000, exact inventory restoration and state checks. No refund API.

VNPay callback query contains vnp_TmnCode,vnp_TxnRef,vnp_Amount,vnp_ResponseCode,vnp_TransactionStatus,vnp_TransactionNo,vnp_SecureHash and provider fields. Validate all scalar strings, matched merchant and order/amount; provider signature with secret only server side. Response 00 durable receipt acknowledgment or processed failure, 97 invalid signature, 01 order not found, 04 amount mismatch, 99 invalid status or review/settlement error as mapped. Acknowledgment alone does not confirm fulfillment. See [payment service](../backend/src/services/payment.service.js).

## 6. Promotion and rewards

| Mount | Method + relative path | Access | Contract |
| --- | --- | --- | --- |
| /api/promos | POST /apply | T/O | code,cartTotal → eligible promo/discount data. |
| /api/promos | GET / | MANAGE_PROMOTIONS | List; Staff public-only. |
| /api/promos | GET /:id | MANAGE_PROMOTIONS + Staff public-only | Detail. |
| /api/promos | POST / | MANAGE_PROMOTIONS | code,discountType,discountValue,minimumOrderAmount,usageLimit,startDate,endDate,isActive. |
| /api/promos | PUT /:id | MANAGE_PROMOTIONS + Staff public-only | Update allowed fields. |
| /api/promos | DELETE /:id | MANAGE_PROMOTIONS + Staff public-only | Eligible deletion under service/FK rules. |
| /api/promos | POST /:id/send | MANAGE_PROMOTIONS + Staff public-only | Send eligible promo notification to customers. |
| /api/rewards | GET / | P | Enabled configured reward options, success,rewards. |
| /api/rewards | GET /my-points | T/O | success,points. |
| /api/rewards | GET /my-vouchers | T/O | success,vouchers. |
| /api/rewards | POST /redeem | T/O | rewardCode → success,promo,redemption,voucher. |
| /api/rewards | GET /admin | A | All configured reward options. |
| /api/rewards | POST /admin | A | name,code,requiredPoints,discountType,discountValue,isActive. |
| /api/rewards | PUT /admin/:id | A | Edit configured tier. |
| /api/rewards | DELETE /admin/:id | A | Delete tier, preserve issued voucher. |

PERCENT >0 ≤100, FIXED_AMOUNT positive whole VND, FREE_SHIPPING uses zero numeric value. Code normalization uppercase. Promo validity checks time/business schedule, usage and minimum subtotal. Application previews use client cartTotal but transaction recomputes server amount and verifies current owner/usage. Redeem uses configured tier locked and enabled, never falls back to constants. One use and 30-day validity for generated voucher, conditional points decrement and owner mapping from redemption. Staff cannot access reward tier management or reliably identified personal promotions.

## 7. Support and notifications (text-only)

| Mount | Method + relative path | Access | Contract |
| --- | --- | --- | --- |
| /api/support | POST / | T/O | {subject,message}, nonblank text and subject ≤191. HTTP 201 ticket. |
| /api/support | GET /my-tickets | T/O | success,tickets. |
| /api/support | GET /my-tickets/:id | T/O | success,ticket. |
| /api/support | POST /my-tickets/:id/reply | T/O | {replyText}, success,reply,ticket. |
| /api/support | GET / | MANAGE_SUPPORT | Operator messages list. |
| /api/support | POST /:id/reply | MANAGE_SUPPORT | Operator reply (compatibility route). |
| /api/staff | GET /support | MANAGE_SUPPORT | success,messages. |
| /api/staff | GET /support/:id | MANAGE_SUPPORT | success,ticket, may mark staff read and OPEN→IN_PROGRESS. |
| /api/staff | POST /support/:id/reply | MANAGE_SUPPORT | {replyText}, reply and ticket. |
| /api/staff | PATCH /support/:id/status | MANAGE_SUPPORT | {status}, validated enum. |
| /api/notifications | GET / | T/O | success,unreadCount,notifications; current classification/grants. |
| /api/notifications | PATCH /:id/read | T/O | JSON {}, mark own visible notification idempotently. |
| /api/notifications | PATCH /read-all | T/O | JSON {}, updated count for own visible feed. |
| /api/notifications | POST /send | S/A | userId,title,message and optional type/actionUrl/entityType/entityId. |
| /api/notifications | POST /broadcast | S/A | title,message and optional metadata. |
| /api/notifications | POST /notify-staff | A | Existing manual notification operation. |

Manual notification routes reject reliably classified order/support workflow alert impersonation. Operational broadcasts for support/orders occur from service logic with owner/current grant predicates. General historical records remain when no reliable classification. Attachment models retained, no active attachment handler in any support route. GET operator ticket detail changes ticket read state, while GET notification feed is read-only and PATCH marks notification read. Support notifications and replies persist in their respective transaction. Closed ticket append rejected. User-facing notification target URL is resolved through recognized internal role destination (Admin orderId query and Admin/Staff support route).

## 8. Reports, home content and intelligent features

| Mount | Method + relative path | Access | Contract |
| --- | --- | --- | --- |
| /api/homepage-content | GET / | P | Published, active, in-schedule content. |
| /api/homepage-content | GET /admin | A | Management content including unpublished. |
| /api/homepage-content | POST /admin | A | section,status,title, fields for eyebrow/description/image/CTA, displayOrder,isActive,startAt,endAt. |
| /api/homepage-content | PUT /admin/:id | A | Update existing configuration. |
| /api/homepage-content | DELETE /admin/:id | A | Delete content. |
| /api/dashboard | GET /overview | VIEW_REPORTS | Dashboard metrics. |
| /api/dashboard | GET /revenue | VIEW_REPORTS | Revenue trend by supported period. |
| /api/dashboard | GET /inventory | VIEW_REPORTS | Inventory analytics. |
| /api/dashboard | GET /sales-by-category | VIEW_REPORTS | Sales categories. |
| /api/dashboard | GET /staff | VIEW_REPORTS | Staff data/aggregates. |
| /api/dashboard | GET /customers | VIEW_REPORTS | Customer analytics. |
| /api/dashboard | GET /export | VIEW_REPORTS | type=sales/inventory/customers, format=pdf/excel/csv, optional period. |
| /api/dashboard | GET /daily | VIEW_REPORTS | endDate=YYYY-MM-DD,days=1/7/30, optional format=csv/xlsx. |
| /api/behaviors | POST / | T | productId,actionType VIEW/CLICK/CART/WISHLIST, owner from auth. Raw server PURCHASE only. |
| /api/recommendations | GET / | T/O | limit, success,algorithm,count,products. |
| /api/recommendations | GET /related/:productId | P | limit, related results. |
| /api/recommendations | GET /stats | S/A | Raw stats endpoint. |
| /api/visual-search | POST / | P | multipart image, query limit integer 1..24; response products,metadata,success. |
| /api/admin/visual-search | GET / | A | Index readiness/status/coverage. |
| /api/admin/visual-search | POST /refresh | A | Explicit asynchronous index refresh; rate limit 6 per minute. |

Daily report example GET /api/dashboard/daily?endDate=2026-12-18&days=7. JSON {success:true,data:{period,daily,totals,products,fulfillment,paymentMethods}}. Period contains startDate,endDate,days. Daily/totals keys ordersCreated,paidOrders,paidRevenue,completedOrders,cancelledOrders,newCustomers,unitsSold; daily row also date. Product rows productId,name,unitsSold,itemSales. Exports use same period aggregation and attachment filename. Daily XLSX four sheets, daily CSV includes summary, breakdown and product/distribution data. Legacy report format token excel differs from daily xlsx. Legacy customer export can contain account-related fields; daily export contains aggregates and product names, not personal details.

Visual query route rate limit 12 per five minutes, maximum 3 active requests, 15-second upload receive timeout. Multer memory upload one image field 5 MB, no other fields; unsupported type/size invalid or unavailable service error. Results use cosine and matchedImageId, never disclose private paths. See [algorithm chapter](intelligent-algorithms.md).

## 9. Frontend route map

Source [AppRoutes.jsx](../frontend/src/routes/AppRoutes.jsx). CustomerLayout public routes /, /visual-search, /products, /products/:id, /women, /men, /kids, /sale, /brands, /login, /register, /forgot-password, /verify-code, /reset-password. ProtectedRoute requires authentication for /cart, /checkout, /my-orders, /orders/:id, /profile, /wishlist, /notifications, /rewards, /support, /recommendations.

| Workspace | Route paths (relative to prefix) | Guard |
| --- | --- | --- |
| /admin | index (Dashboard), orders, support, support/:ticketId, notifications, products, products/create, products/edit/:id, categories, customers, homepage, inventory, promos, rewards, staff, permissions, schedules, reports, settings, visual-search | ADMIN RoleRoute |
| /staff | index (Operations Overview), orders, inventory, products, products/create, products/edit/:id, promos, reports, support, support/:ticketId, schedule, notifications, profile | STAFF or ADMIN RoleRoute; StaffLayout/current-permission access and module-level controls |
| /staff | promotions | Redirect to /staff/promos |
| Unknown | * | Navigate to / |

Admin order drawer opens via /admin/orders?orderId=ID. Staff support and notification components are shared with Admin and passed workspace. AdminSettings is a page route; no standalone settings API mount exists in app.js. Customer guide dialog, cart variants and visual navigation persistence share existing product UI. Do not infer separate backend endpoints from UI route names.

See [Use Case specifications](use-case-specification.md) for actors and responsibility boundaries, [workflows](workflow-diagrams.md) for transactions, [final acceptance](final-system-acceptance.md) for actual tests.
