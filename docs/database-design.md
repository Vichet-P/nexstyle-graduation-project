# Database design and entity relationships

## 1. Logical and physical scope

MySQL 8.0.44 with Prisma 6.19.3. Authoritative source: [schema.prisma](../backend/prisma/schema.prisma). There are 27 Prisma models, all with Int auto-increment surrogate primary keys named id. No separate administrator, staff or customer table exists. User.role distinguishes roles, and StaffPermission links grants.

Step 12A verified the original ecommerce_recommendation schema with 33 completed migrations, no pending/failed migrations, schema-compatible generated Prisma Client. Two retained historical archive tables sit outside the Prisma application models (nexstyle_product_price_backup_20261102 and nexstyle_reward_save30k_backup_20261105). They are preserved recovery/history data. Prisma's own _prisma_migrations ledger is metadata. Physical diff identified those two extra archive tables and a unique-index naming difference on SupportAttachment.storageKey. Two historic migration checksums differ substantively, two further differences are line endings. Do not alter or "normalize" the database or ledger. [Acceptance evidence](final-system-acceptance.md#4-current-release-environment-migration-and-configuration).

### Relationship diagram, catalog and commerce

Mermaid erDiagram source. A line starts from referenced parent to child. Crow's-foot cardinalities denote actual FK nullability and uniqueness. Categories, products, orders and users can exist with no dependent records. Order's line count is an application checkout invariant rather than a minimum enforced by foreign keys. Diagram fields are key attributes, with every scalar field described in the dictionary.

~~~mermaid
erDiagram
  CATEGORY ||--o{ PRODUCT : categorizes
  PRODUCT ||--o{ PRODUCT_COLOR : has
  PRODUCT ||--o{ PRODUCT_SIZE : has
  PRODUCT_COLOR ||--o{ PRODUCT_SIZE : specifies
  PRODUCT ||--o{ PRODUCT_IMAGE : contains
  PRODUCT_COLOR o|--o{ PRODUCT_IMAGE : optional_color
  USER ||--o| CART : owns
  CART ||--o{ CART_ITEM : contains
  PRODUCT ||--o{ CART_ITEM : selected_product
  PRODUCT_SIZE o|--o{ CART_ITEM : selected_variant
  USER ||--o{ WISHLIST : owns
  PRODUCT ||--o{ WISHLIST : saved_product
  USER ||--o{ ORDER : places
  PROMO_CODE o|--o{ ORDER : applied_promotion
  ORDER ||--o{ ORDER_ITEM : contains
  PRODUCT ||--o{ ORDER_ITEM : purchased_product
  PRODUCT_SIZE o|--o{ ORDER_ITEM : purchased_variant
  ORDER ||--o{ PAYMENT_TRANSACTION : receives
  ORDER ||--o{ ORDER_LIFECYCLE_EVENT : tracks
  USER ||--o{ REVIEW : writes
  PRODUCT ||--o{ REVIEW : receives
  USER ||--o{ USER_BEHAVIOR : performs
  PRODUCT ||--o{ USER_BEHAVIOR : concerns

  USER {
    int id PK
    string email UK
    enum role
    int points
    boolean isActive
  }
  CATEGORY {
    int id PK
    string name
  }
  PRODUCT {
    int id PK
    int categoryId FK
    decimal price
    int stock
    json sizeGuide
  }
  PRODUCT_COLOR {
    int id PK
    int productId FK
    string key
    string name
    string hex
  }
  PRODUCT_SIZE {
    int id PK
    int productId FK
    int colorId FK
    string size
    int stock
  }
  PRODUCT_IMAGE {
    int id PK
    int productId FK
    int colorId FK
    string imageUrl
  }
  CART {
    int id PK
    int userId FK,UK
  }
  CART_ITEM {
    int id PK
    int cartId FK
    int productId FK
    int productSizeId FK
    int quantity
    string size
  }
  WISHLIST {
    int id PK
    int userId FK
    int productId FK
  }
  ORDER {
    int id PK
    int userId FK
    int promoCodeId FK
    decimal totalAmount
    enum status
    enum paymentStatus
    datetime paidAt
    datetime completedAt
  }
  ORDER_ITEM {
    int id PK
    int orderId FK
    int productId FK
    int productSizeId FK
    string size
    string colorName
    decimal price
    int quantity
  }
  PROMO_CODE {
    int id PK
    string code UK
    decimal discountValue
    int usageCount
  }
  PAYMENT_TRANSACTION {
    int id PK
    int orderId FK
    string transactionNo UK
    decimal amount
  }
  ORDER_LIFECYCLE_EVENT {
    int id PK
    int orderId FK
    int actorId
    enum kind
    datetime createdAt
  }
  REVIEW {
    int id PK
    int userId FK
    int productId FK
    int rating
  }
  USER_BEHAVIOR {
    int id PK
    int userId FK
    int productId FK
    enum actionType
    datetime createdAt
  }
~~~

### Relationship diagram, account, rewards and operations

The reconstruction note below distinguishes application-level links from actual database FK edges. RewardOption and PromoCode/RewardRedemption are separate entities. The reward option is copied to an issued voucher at redemption; there is no FK from RewardRedemption to RewardOption or PromoCode. Notification.entityId and OrderLifecycleEvent.actorId are scalar metadata, not foreign keys.

~~~mermaid
erDiagram
  USER ||--o{ PASSWORD_RESET_CODE : owns
  USER ||--o{ REWARD_REDEMPTION : redeems
  USER ||--o{ NOTIFICATION : receives
  USER o|--o{ SUPPORT_MESSAGE : owns
  SUPPORT_MESSAGE ||--o{ SUPPORT_REPLY : contains
  USER o|--o{ SUPPORT_REPLY : operator_author
  SUPPORT_MESSAGE o|--o{ SUPPORT_ATTACHMENT : legacy_initial_attachment
  SUPPORT_REPLY o|--o{ SUPPORT_ATTACHMENT : legacy_reply_attachment
  USER ||--o{ STAFF_SCHEDULE : scheduled
  USER ||--o{ STAFF_PERMISSION : granted
  PERMISSION ||--o{ STAFF_PERMISSION : assigned
  USER {
    int id PK
    string email UK
    enum role
    int points
  }
  PASSWORD_RESET_CODE {
    int id PK
    int userId FK
    string code
    datetime expiresAt
  }
  REWARD_OPTION {
    int id PK
    string code UK
    int requiredPoints
    decimal discountValue
  }
  REWARD_REDEMPTION {
    int id PK
    int userId FK
    int pointsUsed
    string promoCode
    decimal discountValue
  }
  NOTIFICATION {
    int id PK
    int userId FK
    enum type
    string entityType
    int entityId
    boolean isRead
  }
  SUPPORT_MESSAGE {
    int id PK
    int userId FK
    string subject
    text message
    enum status
  }
  SUPPORT_REPLY {
    int id PK
    int supportMessageId FK
    int staffId FK
    text message
  }
  SUPPORT_ATTACHMENT {
    int id PK
    int ticketId FK
    int replyId FK
    string storageKey UK
  }
  STAFF_SCHEDULE {
    int id PK
    int userId FK
    datetime workDate
    string shift
  }
  STAFF_PERMISSION {
    int id PK
    int userId FK
    int permissionId FK
  }
  PERMISSION {
    int id PK
    string name UK
  }
  HOMEPAGE_CONTENT {
    int id PK
    string section
    string status
    int displayOrder
    datetime startAt
    datetime endAt
  }
~~~

Manual drawing: join diagrams at User. RewardOption and HomepageContent remain independent nodes. RewardRedemption.promoCode → PromoCode.code is a logical lookup association, with no schema-enforced FK or unique redemption code constraint. Draw it with a dashed connector and label "code matching, ownership verified in service". Do the same for Notification entity metadata and optional lifecycle actor. Do not add a Cart→Order FK or a size guide table. Inactive support attachment structure can be gray or in a separate retained-schema package.

## 2. Entity dictionary

Notation: all entities have id Int PK auto-increment. Attribute names below are exact schema scalar fields excluding that common id. '?' means nullable, 't' means DateTime, 's' String, 'i' Int, 'b' Boolean, 'd18' Decimal(18,0), 'd24' Decimal(24,6). 'text' means Prisma @db.Text. Standard Prisma MySQL String defaults to VARCHAR(191) unless annotated. Relational navigation properties are represented in the FK table. A field ending in Id without an FK entry is scalar metadata. Unique constraints and explicit indexes are listed separately from implicit FK enforcement indexes.

| Entity / use | Scalars (besides id) | Constraints, explicit indexes and purpose |
| --- | --- | --- |
| User | name:s, email:s, password:s?, phone:s?, avatar:s?, address:s?, isActive:b, role:Role, provider:s?, points:i, createdAt:t, updatedAt:t | UQ email. role CUSTOMER default, active true, points 0. bcrypt hash optional for schema legacy/provider compatibility; no OAuth route currently implemented. |
| Category | name:s, description:s?, imageUrl:s?, createdAt:t, updatedAt:t | Required category parent for Product. No explicit unique category-name index. |
| Product | name:s, brand:s?, gender:s?, isFeatured:b, description:text, price:d18, discountPrice:d18?, stock:i, sizeGuide:Json?, categoryId:i, isActive:b, createdAt:t, updatedAt:t | Parent stock maintained by service, not SQL computed column. Optional guide JSON validates against distinct configured sizes. Archive sets isActive false. |
| ProductColor | productId:i, key:s, name:s?, hex:Char(7)? | UQ (productId,key), UQ (productId,id) composite FK target. Reserved key unspecified per product; named key stable, name and hex mutable. |
| ProductImage | productId:i, imageUrl:s, colorId:i?, createdAt:t | IDX (productId,colorId). Composite FK ensures color belongs to product. Null means shared media. |
| ProductSize | productId:i, size:s, stock:i, createdAt:t, colorId:i | UQ (productId,colorId,size), UQ (productId,id). Exact purchasable variant, color required including unspecified. Stock nonnegative validation at service, parent aggregate atomic. |
| Wishlist | userId:i, productId:i, createdAt:t | UQ (userId,productId), many-to-many bridge. |
| Cart | userId:i, createdAt:t, updatedAt:t | UQ userId, one cart per user at most. Registration creates one. |
| CartItem | cartId:i, productId:i, quantity:i, size:s, createdAt:t, productSizeId:i? | UQ (cartId,productSizeId), IDX (productId,productSizeId). Nullable variant for unresolved legacy rows, must reselect. Unique index permits multiple NULL values in MySQL. |
| Order | inventoryAllocationState:enum, promotionAllocationState:enum, cartConsumptionState:enum, reservationExpiresAt:t? @db.DateTime(3), cancellationReason:enum?, userId:i, subtotalAmount:d18, discountAmount:d18, shippingFee:d18, totalAmount:d18, status:OrderStatus, paymentMethod:PaymentMethod, paymentStatus:PaymentStatus, transactionId:s?, paidAt:t?, completedAt:t?, promoCodeId:i?, promoCodeSnapshot:s?, deliveryMethod:s?, shippingName:s?, shippingPhone:s?, shippingAddress:text?, contactMethod:s?, contactValue:s?, note:text?, createdAt:t, updatedAt:t | IDX (inventoryAllocationState,reservationExpiresAt,id) as Order_allocation_expiry_idx, IDX (status,completedAt). Amount and quote snapshots. Default PENDING, legacy allocation flags default LEGACY_UNKNOWN. Current checkout explicitly sets states. |
| OrderItem | orderId:i, productId:i, quantity:i, price:d18, size:s, createdAt:t, productSizeId:i?, colorName:s? | IDX (productId,productSizeId). Historical saved unit price, purchased size/color. Composite FK enforces product ownership when variant known. |
| PaymentTransaction | orderId:i, transactionNo:s, amount:d18, bankCode:s?, responseCode:s, paymentMethod:PaymentMethod, createdAt:t | UQ transactionNo, IDX orderId, IDX (paymentMethod,responseCode,createdAt,id) named PaymentTransaction_reconciliation_idx. Durable receipt and reconciliation record. |
| OrderLifecycleEvent | orderId:i, actorId:i?, kind:OrderLifecycleEventKind, note:text?, createdAt:t @db.DateTime(3) | IDX (orderId,createdAt) named OrderLifecycleEvent_order_time_idx. ActorId scalar, order FK restricted deletion. Audit allocation/payment/promo/cancel/expiry/return/legacy events. No generic COMPLETE event; Order.completedAt records that. |
| Review | userId:i, productId:i, rating:i, comment:s?, createdAt:t | UQ (userId,productId). Review rating/comment validation in controller/service. |
| PromoCode | code:s, discountType:s, discountValue:d24, minimumOrderAmount:d18, usageLimit:i?, usageCount:i, startDate:t, endDate:t, isActive:b, createdAt:t, updatedAt:t | UQ code. Discount type service validates PERCENT/FIXED_AMOUNT/FREE_SHIPPING. Optional unlimited capacity, legacy usageLimit=0 interpreted unlimited in checkout. |
| Notification | userId:i, title:s, message:s, type:NotificationType, actionUrl:s?, entityType:s?, entityId:i?, isRead:b, createdAt:t | Owner relation; entityType/id are polymorphic metadata. Classified visibility enforced by service, not DB role column. |
| HomepageContent | section:s, status:s, title:s, eyebrow:s?, description:text?, imageUrl:text?, ctaLabel:s?, ctaLink:text?, secondaryCtaLabel:s?, secondaryCtaLink:text?, displayOrder:i, isActive:b, startAt:t?, endAt:t?, createdAt:t, updatedAt:t | IDX (section,isActive), (section,status,isActive), displayOrder, (startAt,endAt). Public content checks published/active/time windows. |
| UserBehavior | userId:i, productId:i, actionType:BehaviorType, createdAt:t | IDX userId, IDX productId. Raw append history. Current ranking groups by day and derives purchases from saved orders. |
| RewardOption | name:s, code:s, requiredPoints:i, discountType:s, discountValue:d24, isActive:b, createdAt:t, updatedAt:t | UQ code; authoritative enabled tier definition. No relation to past redemption, allowing deletion without deleting vouchers. |
| PasswordResetCode | userId:i, code:s, expiresAt:t, createdAt:t | IDX userId. HMAC digest in current writer, expiry and one-time consumption. |
| RewardRedemption | userId:i, pointsUsed:i, promoCode:s, discountValue:d24, createdAt:t | No UQ promoCode or declared FK to PromoCode. Service issuance creates both rows atomically and matches code/current issuance to authenticated owner. |
| SupportMessage | submissionKey:Char(64)?, userId:i?, name:s, email:s, subject:s, message:text, status:SupportStatus, priority:SupportPriority, isRead:b, isReadByStaff:b, staffReply:text?, repliedAt:t?, createdAt:t, updatedAt:t | UQ submissionKey retained from attachment migration, unused in text flow. Initial message and ticket aggregate. Optional userId for historical tickets, current submission authenticated. Legacy staffReply retained. |
| SupportReply | submissionKey:Char(64)?, supportMessageId:i, staffId:i?, message:text, createdAt:t | UQ submissionKey retained and unused, IDX supportMessageId and staffId. Null staffId denotes customer follow-up; operator identified by User.role. |
| SupportAttachment (retained, inactive) | ticketId:i?, replyId:i?, filename:s, storageKey:Char(36), mimeType:VarChar(32), byteSize:i, createdAt:t | UQ storageKey, IDX ticketId and replyId. Optional FKs Restrict update/delete. No attachment functionality in active JSON support routes. Prisma exposes two nullable parents. Migration 20261215000000_support_attachments declares physical CHECK SupportAttachment_one_message enforcing exactly one non-null parent. Preserve structure. |
| StaffSchedule | userId:i, workDate:t, shift:s, createdAt:t | IDX userId. workDate business calendar interpreted UTC+7; multiple shifts per date possible, no composite unique day/shift rule in schema. |
| Permission | name:s, description:s? | UQ name. Eight catalog definitions observed in prior acceptance. |
| StaffPermission | userId:i, permissionId:i | UQ (userId,permissionId). Association between User and Permission. Service limits assignment to permitted staff. |

Default timestamp semantics: createdAt commonly defaults to now(), updatedAt uses Prisma @updatedAt. Explicit state, issuance and business schedule timestamps have the relevant application rules. The schema does not contain a stored recommendation profile, visual embedding table, product sold counter, separate payment status table, staff entity or Refund model. Revenue, order counts and popularity are queries over stored entities.

## 3. Complete FK and cardinality mapping for UML reconstruction

Parent multiplicity is the number of referenced parent rows for one child. Child multiplicity is the number of children per parent. Add the indicated FK attributes to child class in a UML class diagram and label ends accordingly. The composite keys are declared unique even when id alone is primary, so the database enforces matching product ownership.

| Referencing child | FK columns → referenced parent columns | Parent / child multiplicity | Special constraint |
| --- | --- | --- | --- |
| Product | categoryId → Category.id | 1 / 0..* | Required |
| ProductColor | productId → Product.id | 1 / 0..* | Product-scoped unique key |
| ProductSize | productId → Product.id | 1 / 0..* | Required |
| ProductSize | (productId,colorId) → ProductColor.(productId,id) | 1 / 0..* | Restrict delete |
| ProductImage | productId → Product.id | 1 / 0..* | Required |
| ProductImage | (productId,colorId) → ProductColor.(productId,id) | 0..1 / 0..* | Nullable color, Restrict delete |
| Wishlist | userId → User.id | 1 / 0..* | Unique user/product pair |
| Wishlist | productId → Product.id | 1 / 0..* | Same pair |
| Cart | userId → User.id | 1 / 0..1 | Unique userId |
| CartItem | cartId → Cart.id | 1 / 0..* | Required |
| CartItem | productId → Product.id | 1 / 0..* | Required |
| CartItem | (productId,productSizeId) → ProductSize.(productId,id) | 0..1 / 0..* | Restrict delete, nullable legacy |
| Order | userId → User.id | 1 / 0..* | Required |
| Order | promoCodeId → PromoCode.id | 0..1 / 0..* | Optional, snapshot separate |
| OrderItem | orderId → Order.id | 1 / 0..* | Nonempty enforced in checkout |
| OrderItem | productId → Product.id | 1 / 0..* | Required |
| OrderItem | (productId,productSizeId) → ProductSize.(productId,id) | 0..1 / 0..* | Restrict delete, legacy nullable |
| PaymentTransaction | orderId → Order.id | 1 / 0..* | Unique transactionNo independent |
| OrderLifecycleEvent | orderId → Order.id | 1 / 0..* | Restrict delete |
| Review | userId → User.id | 1 / 0..* | Unique user/product pair |
| Review | productId → Product.id | 1 / 0..* | Same pair |
| Notification | userId → User.id | 1 / 0..* | User-owned record |
| UserBehavior | userId → User.id | 1 / 0..* | Named fk_user_behavior_user |
| UserBehavior | productId → Product.id | 1 / 0..* | Named fk_user_behavior_product |
| PasswordResetCode | userId → User.id | 1 / 0..* | Account-scoped reset |
| RewardRedemption | userId → User.id | 1 / 0..* | Owner |
| SupportMessage | userId → User.id | 0..1 / 0..* | Nullable historical owner |
| SupportReply | supportMessageId → SupportMessage.id | 1 / 0..* | Ticket conversation |
| SupportReply | staffId → User.id | 0..1 / 0..* | Named StaffSupportReplies relation |
| SupportAttachment | ticketId → SupportMessage.id | 0..1 / 0..* | Restrict delete and update, inactive |
| SupportAttachment | replyId → SupportReply.id | 0..1 / 0..* | Restrict delete and update, inactive |
| StaffSchedule | userId → User.id | 1 / 0..* | Role validation in service |
| StaffPermission | userId → User.id | 1 / 0..* | Unique pair |
| StaffPermission | permissionId → Permission.id | 1 / 0..* | Unique pair |

### Enumerations (exact schema)

| Enum | Values |
| --- | --- |
| Role | CUSTOMER, STAFF, ADMIN |
| OrderStatus | PENDING, PREPARING, SHIPPED, COMPLETED, CANCELLED |
| PaymentMethod | COD, VNPAY, KHQR, VISA (last two retained only, checkout rejects) |
| PaymentStatus | PENDING, PAID, FAILED |
| InventoryAllocationState | LEGACY_UNKNOWN, NONE, RESERVED, COMMITTED, RELEASED, RETURN_PENDING |
| PromotionAllocationState | LEGACY_UNKNOWN, NONE, HELD, CONSUMED, RELEASED |
| CartConsumptionState | LEGACY_UNKNOWN, CONSUMED |
| OrderCancellationReason | CUSTOMER, STAFF, RESERVATION_EXPIRED |
| OrderLifecycleEventKind | ALLOCATION_ACQUIRED, PAYMENT_SETTLED, PROMOTION_CONSUMED, CANCELLED, EXPIRED, RETURN_CONFIRMED, LEGACY_CLASSIFIED |
| SupportStatus | OPEN, IN_PROGRESS, RESOLVED, CLOSED |
| SupportPriority | LOW, NORMAL, HIGH, URGENT |
| NotificationType | GENERAL, ORDER_CREATED, ORDER_PAID, ORDER_CANCELLED, ORDER_STATUS_UPDATED, SUPPORT_CREATED, SUPPORT_REPLIED, LOW_STOCK |
| BehaviorType | VIEW, CLICK, WISHLIST, PURCHASE, CART |

## 4. Key domain invariants and evolution

- Existing color migration preserved ProductSize.id and mapped old sizes to one reserved unspecified color per product. New named color/size rows have separate stock. CartItem/OrderItem preserve nullable historical variant references. Current writes require server-resolved exact variant. Repeated same variant merges cart line, different colors of same size coexist. Shared images colorId=null.
- ProductSize mutation and parent stock recalculation use one transaction and product row lock. Matrix allocate mode preserves per-size totals and complete baseline. Order lifecycle allocation alters exact variant and parent stock with guarded locking. No implicit reconciliation of historical discrepancy.
- Order snapshot uses purchased variant ID, colorName, size and unit price, and promotion code snapshot. Parent product metadata can change later. A promo slot is acquired at order creation, consumed by COD shipment or verified VNPay receipt, released only if held and cancellation rules allow. Capture/return review preserves historical accounting and avoids automatic financial refund.
- RewardRedemption.promoCode is a logical association. A unique PromoCode.code plus service matching one redemption and current issuance enforces owner-only use. Tier deletion does not remove issued terms. Earned points = floor(totalAmount / 100,000), awarded on eligible COD paid completion or verified VNPay settlement. No independent points ledger table.
- Support replies lock ticket and set read/status state, with related application alerts in same transaction. Closed tickets reject appends; operator status endpoint accepts the enumerated statuses. Deprecated attachment submission keys are not used to deduplicate text.
- Reports use actual timestamps and recorded audit events, never infer historical completions. The index on (status,completedAt) supports the Staff Overview query.

Migration history: 20261124000000_align_money_decimal and 20261124000100_add_commerce_lifecycle stabilize transaction fields. Later additions 20261208000000_add_product_color_variants, 20261209000000_add_product_size_guide, 20261215000000_support_attachments and 20261218000000_add_order_completed_at were verified deployed to original in Step 12A. Do not use schema synchronization to remove the two archive tables or rename historical index records. [Migration directory](../backend/prisma/migrations/).
