import prisma from "../config/prisma.js";
import { classifyStock } from "../utils/stock-status.js";
import { addVnd, asVnd, vndNumber } from "../utils/vnd-money.js";

import { businessDateKey, businessPeriod } from "../utils/business-time.js";

const inventoryStatusLabels = {
  OUT_OF_STOCK: "Out of Stock",
  LOW_STOCK: "Low Stock",
  IN_STOCK: "In Stock",
  UNAVAILABLE: "Unavailable",
};

export const getReportDataService = async (type, options = {}, db = prisma) => {
  // 1. INVENTORY REPORT
  if (type === "inventory") {
    const products = await db.product.findMany({
      include: { category: true },
      orderBy: { stock: "asc" },
    });
    return products.map((p) => ({
      ID: p.id,
      Name: p.name,
      Category: p.category?.name || "Uncategorized",
      Price: vndNumber(p.price),
      Stock: p.stock,
      Status: inventoryStatusLabels[classifyStock(p.stock)],
    }));
  }

  // 2. SALES REPORT
  if (type === "sales") {
    const period = ["today", "month", "year"].includes(options.period)
      ? businessPeriod(options.period, options.now)
      : null;
    const orders = await db.order.findMany({
      where: {
        paymentStatus: "PAID",
        ...(period ? { createdAt: period } : {}),
      },
      include: { user: true },
      orderBy: { createdAt: "desc" },
    });

    const rows = orders.map((o) => ({
      OrderID: o.id,
      Customer: o.user.name,
      Payment: o.paymentMethod,
      Total_VND: vndNumber(o.totalAmount),
      Date: businessDateKey(o.createdAt),
    }));

    const totalAmount = rows.reduce(
      (sum, row) => addVnd(sum, row.Total_VND),
      asVnd(0),
    );

    return [
      ...rows,
      {
        OrderID: "TOTAL",
        Customer: `${orders.length} paid orders`,
        Payment: "",
        Total_VND: vndNumber(totalAmount),
        Date: "",
      },
    ];
  }

  // 3. CUSTOMER REPORT
  if (type === "customers") {
    const users = await db.user.findMany({
      where: { role: "CUSTOMER" },
      orderBy: { points: "desc" },
    });
    return users.map((u) => ({
      ID: u.id,
      Name: u.name,
      Email: u.email,
      Phone: u.phone || "N/A",
      RewardPoints: u.points,
      JoinedDate: businessDateKey(u.createdAt),
    }));
  }

  throw new Error("INVALID_REPORT_TYPE");
};
