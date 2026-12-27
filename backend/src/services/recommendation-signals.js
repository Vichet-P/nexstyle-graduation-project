import { Prisma } from "@prisma/client";

// The same purchase predicate feeds both preference and popularity. Recorded
// returns/cancellations are excluded even if a historical order still says PAID.
// Legacy paid orders without allocation classification remain eligible.
const eligiblePurchase = Prisma.sql`
  u.role = 'CUSTOMER'
  AND o.paymentStatus = 'PAID'
  AND o.status IN ('PREPARING', 'SHIPPED', 'COMPLETED')
  AND (o.paymentMethod <> 'COD' OR o.status = 'COMPLETED')
  AND o.inventoryAllocationState IN ('COMMITTED', 'LEGACY_UNKNOWN')
  AND o.cancellationReason IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM OrderLifecycleEvent e
    WHERE e.orderId = o.id AND e.kind IN ('CANCELLED', 'EXPIRED', 'RETURN_CONFIRMED')
  )
`;

// One contribution per action/product/customer/Vietnam calendar day. Group in
// MySQL before applying the history limit so replayed rows cannot crowd it out.
// Raw PURCHASE events are retained for reports but never used by the ranker.
const behaviorDay = Prisma.sql`DATE(DATE_ADD(b.createdAt, INTERVAL 7 HOUR))`;
const behavioralAction = Prisma.sql`b.actionType IN ('VIEW', 'CLICK', 'CART', 'WISHLIST')`;

export async function readPreferenceSignals(db, userId) {
  const rows = await db.$queryRaw`
    SELECT s.productId, s.actionType, s.createdAt, p.categoryId, p.brand, p.gender, p.price
    FROM (
      SELECT b.productId, b.actionType, MAX(b.createdAt) AS createdAt, 0 AS orderId
      FROM UserBehavior b JOIN User u ON u.id = b.userId
      WHERE b.userId = ${Number(userId)} AND u.role = 'CUSTOMER' AND ${behavioralAction}
      GROUP BY b.productId, b.actionType, ${behaviorDay}
      UNION ALL
      SELECT i.productId, 'PURCHASE', COALESCE(o.paidAt, o.createdAt), o.id
      FROM OrderItem i JOIN \`Order\` o ON o.id = i.orderId JOIN User u ON u.id = o.userId
      WHERE o.userId = ${Number(userId)} AND ${eligiblePurchase}
      GROUP BY i.productId, o.id, o.paidAt, o.createdAt
    ) s JOIN Product p ON p.id = s.productId
    ORDER BY s.createdAt DESC, s.productId ASC, s.actionType ASC, s.orderId DESC
    LIMIT 150
  `;
  return rows.map(({ productId, actionType, createdAt, categoryId, brand, gender, price }) => ({
    actionType, createdAt, product: { id: productId, categoryId, brand, gender, price },
  }));
}

// Batch aggregate the candidate set. A purchase is one order/product, not
// quantity or variant line count. A raw purchase event adds no extra popularity.
export async function withRecommendationPopularity(db, products) {
  if (!products.length) return products;
  const ids = Prisma.join(products.map(product => product.id));
  const rows = await db.$queryRaw`
    SELECT productId, SUM(purchases) AS purchases, SUM(interactions) AS interactions
    FROM (
      SELECT i.productId, COUNT(DISTINCT o.id) AS purchases, 0 AS interactions
      FROM OrderItem i JOIN \`Order\` o ON o.id = i.orderId JOIN User u ON u.id = o.userId
      WHERE i.productId IN (${ids}) AND ${eligiblePurchase}
      GROUP BY i.productId
      UNION ALL
      SELECT b.productId, 0, COUNT(DISTINCT b.userId, b.actionType, ${behaviorDay})
      FROM UserBehavior b JOIN User u ON u.id = b.userId
      WHERE b.productId IN (${ids}) AND u.role = 'CUSTOMER' AND ${behavioralAction}
      GROUP BY b.productId
    ) s GROUP BY productId
  `;
  const byId = new Map(rows.map(row => [row.productId, row]));
  return products.map(product => ({
    ...product,
    _count: {
      ...product._count,
      orderItems: Number(byId.get(product.id)?.purchases ?? 0),
      userBehaviors: Number(byId.get(product.id)?.interactions ?? 0),
    },
  }));
}
