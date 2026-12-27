// Unit fixtures model effective, customer-owned purchase rows and daily behavioral
// signals. The MySQL integration tests exercise the actual SQL eligibility predicates.
import { Prisma } from "@prisma/client";

export function signalReader(getProducts, getBehaviors, record) {
  return async (strings, ...values) => {
    const query = Prisma.sql(strings, ...values);
    if (query.sql.includes("SELECT s.productId")) {
      const userId = Number(query.values[0]);
      record({ kind: "behaviors", model: "behavior", userId, sql: query.sql });
      const seen = new Set();
      const rows = getBehaviors().filter(b => b.userId === userId)
        .sort((a, b) => b.createdAt - a.createdAt).filter(b => {
          if (b.actionType === "PURCHASE") return true;
          const day = new Date(b.createdAt.getTime() + 7 * 3600000).toISOString().slice(0, 10);
          const key = [b.product.id, b.actionType, day].join(":");
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }).slice(0, 150);
      return rows.map(b => ({
        productId: b.product.id, actionType: b.actionType, createdAt: b.createdAt,
        categoryId: b.product.categoryId, brand: b.product.brand, gender: b.product.gender, price: b.product.price,
      }));
    }
    if (!query.sql.includes("SUM(purchases)")) throw new Error("Unexpected recommendation query");
    return getProducts().filter(p => query.values.includes(p.id)).map(p => ({
      productId: p.id, purchases: p._count?.orderItems ?? 0, interactions: p._count?.userBehaviors ?? 0,
    }));
  };
}
