import prisma from "../config/prisma.js";
import { LOW_STOCK_MAX } from "../utils/stock-status.js";
import { businessDateKey, businessDayStart, businessPeriod, DAY_MS, shiftDateKey } from "../utils/business-time.js";
import { addVnd, asVnd, lineTotalVnd, vndNumber } from "../utils/vnd-money.js";

const sumOrderRevenue = async (where) => {
  const result = await prisma.order.aggregate({
    where,
    _sum: {
      totalAmount: true,
    },
  });

  return vndNumber(result._sum.totalAmount ?? 0);
};

export const buildDailyRevenueSeries = async (days, db = prisma, now = new Date()) => {
  const today = businessDateKey(now);
  const startDate = businessDayStart(shiftDateKey(today, 1 - days));
  const endDate = businessDayStart(shiftDateKey(today, 1));

  const orders = await db.order.findMany({
    where: {
      paymentStatus: "PAID",
      createdAt: {
        gte: startDate,
        lt: endDate,
      },
    },
    select: {
      totalAmount: true,
      createdAt: true,
    },
    orderBy: {
      createdAt: "asc",
    },
  });

  const buckets = new Map();

  for (let index = days - 1; index >= 0; index -= 1) {
    const key = shiftDateKey(today, -index);
    buckets.set(key, {
      label: key.slice(5),
      revenue: asVnd(0),
    });
  }

  orders.forEach((order) => {
    const key = businessDateKey(order.createdAt);

    if (buckets.has(key)) {
      const bucket = buckets.get(key);
      bucket.revenue = addVnd(bucket.revenue, order.totalAmount ?? 0);
    }
  });

  return Array.from(buckets.values()).map((item) => ({
    ...item,
    revenue: vndNumber(item.revenue),
  }));
};

const getTopBehaviorProducts = async (actionType, take = 5) => {
  const grouped = await prisma.userBehavior.groupBy({
    by: ["productId"],
    where: {
      actionType,
    },
    _count: {
      productId: true,
    },
    orderBy: {
      _count: {
        productId: "desc",
      },
    },
    take,
  });

  const products = await prisma.product.findMany({
    where: {
      id: {
        in: grouped.map((item) => item.productId),
      },
    },
    select: {
      id: true,
      name: true,
      price: true,
      images: {
        take: 1,
      },
    },
  });

  return grouped.map((item) => {
    const product = products.find((entry) => entry.id === item.productId);

    return {
      productId: item.productId,
      productName: product?.name || "Product",
      price: vndNumber(product?.price ?? 0),
      image: product?.images?.[0]?.imageUrl || null,
      count: item._count.productId,
    };
  });
};

export const getDashboardOverviewService = async () => {
  const now = new Date();
  const today = businessPeriod("today", now);
  const lastSevenDays = {
    gte: businessDayStart(shiftDateKey(businessDateKey(now), -6)),
    lt: today.lt,
  };
  const month = businessPeriod("month", now);

  const [
    totalRevenue,
    totalOrders,
    totalCustomers,
    activeCustomersData,
    totalProducts,
    pendingOrders,
    preparingOrders,
    shippedOrders,
    completedOrders,
    cancelledOrders,
    lowStockProductsCount,
    todayRevenue,
    weekRevenue,
    monthRevenue,
    recentOrders,
    bestSellingItems,
    lowStockProducts,
    newProducts,
    newCustomers,
    topCustomersData,
    salesChart,
    mostViewedProducts,
    mostWishlistedProducts,
    mostPurchasedProducts,
  ] = await Promise.all([
    sumOrderRevenue({ paymentStatus: "PAID" }),
    prisma.order.count(),
    prisma.user.count({ where: { role: "CUSTOMER" } }),
    prisma.order.groupBy({ by: ["userId"] }),
    prisma.product.count(),
    prisma.order.count({ where: { status: "PENDING" } }),
    prisma.order.count({ where: { status: "PREPARING" } }),
    prisma.order.count({ where: { status: "SHIPPED" } }),
    prisma.order.count({ where: { status: "COMPLETED" } }),
    prisma.order.count({ where: { status: "CANCELLED" } }),
    prisma.product.count({
      where: {
        stock: {
          gt: 0,
          lte: LOW_STOCK_MAX,
        },
      },
    }),
    sumOrderRevenue({
      paymentStatus: "PAID",
      createdAt: today,
    }),
    sumOrderRevenue({
      paymentStatus: "PAID",
      createdAt: lastSevenDays,
    }),
    sumOrderRevenue({
      paymentStatus: "PAID",
      createdAt: month,
    }),
    prisma.order.findMany({
      take: 6,
      orderBy: {
        createdAt: "desc",
      },
      include: {
        user: {
          select: {
            name: true,
            email: true,
          },
        },
      },
    }),
    prisma.orderItem.groupBy({
      by: ["productId"],
      where: {
        order: {
          paymentStatus: "PAID",
        },
      },
      _sum: {
        quantity: true,
      },
      _count: {
        productId: true,
      },
      orderBy: {
        _sum: {
          quantity: "desc",
        },
      },
      take: 5,
    }),
    prisma.product.findMany({
      where: {
        stock: {
          gte: 0,
          lte: LOW_STOCK_MAX,
        },
      },
      take: 6,
      orderBy: {
        stock: "asc",
      },
      include: {
        category: true,
        images: {
          take: 1,
        },
      },
    }),
    prisma.product.findMany({
      take: 5,
      orderBy: {
        createdAt: "desc",
      },
      include: {
        category: true,
        images: {
          take: 1,
        },
      },
    }),
    prisma.user.findMany({
      where: {
        role: "CUSTOMER",
      },
      take: 5,
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
      },
    }),
    prisma.order.groupBy({
      by: ["userId"],
      where: {
        paymentStatus: "PAID",
      },
      _sum: {
        totalAmount: true,
      },
      orderBy: {
        _sum: {
          totalAmount: "desc",
        },
      },
      take: 5,
    }),
    buildDailyRevenueSeries(14, prisma, now),
    getTopBehaviorProducts("VIEW", 5),
    getTopBehaviorProducts("WISHLIST", 5),
    getTopBehaviorProducts("PURCHASE", 5),
  ]);

  const bestSellingProducts = await Promise.all(
    bestSellingItems.map(async (item) => {
      const product = await prisma.product.findUnique({
        where: {
          id: item.productId,
        },
        select: {
          id: true,
          name: true,
          price: true,
          images: {
            take: 1,
          },
        },
      });

      return {
        productId: item.productId,
        productName: product?.name || "Product",
        price: vndNumber(product?.price ?? 0),
        image: product?.images?.[0]?.imageUrl || null,
        unitsSold: item._sum.quantity || 0,
      };
    }),
  );

  const topCustomers = await Promise.all(
    topCustomersData.map(async (item) => {
      const user = await prisma.user.findUnique({
        where: {
          id: item.userId,
        },
        select: {
          id: true,
          name: true,
          email: true,
        },
      });

      return {
        id: item.userId,
        name: user?.name || "Customer",
        email: user?.email || "N/A",
        totalSpent: vndNumber(item._sum.totalAmount ?? 0),
      };
    }),
  );

  const orderStatusCounts = {
    pending: pendingOrders,
    preparing: preparingOrders,
    shipped: shippedOrders,
    completed: completedOrders,
    cancelled: cancelledOrders,
  };

  return {
    kpis: {
      totalRevenue,
      totalOrders,
      totalCustomers,
      totalProducts,
      pendingOrders,
      lowStockProducts: lowStockProductsCount,
      avgOrderValue: totalOrders > 0 ? totalRevenue / totalOrders : 0,
    },
    salesOverview: {
      todayRevenue,
      weekRevenue,
      monthRevenue,
      chart: salesChart,
    },
    orderOverview: orderStatusCounts,
    productOverview: {
      bestSellingProducts,
      lowStockProducts: lowStockProducts.map((product) => ({
        id: product.id,
        name: product.name,
        stock: product.stock,
        price: vndNumber(product.price),
        category: product.category?.name || "Uncategorized",
        image: product.images?.[0]?.imageUrl || null,
      })),
      newProducts: newProducts.map((product) => ({
        id: product.id,
        name: product.name,
        stock: product.stock,
        price: vndNumber(product.price),
        category: product.category?.name || "Uncategorized",
        image: product.images?.[0]?.imageUrl || null,
        createdAt: product.createdAt,
      })),
    },
    customerOverview: {
      newCustomers,
      activeCustomers: activeCustomersData.length,
      topCustomers,
    },
    recommendationOverview: {
      mostViewedProducts,
      mostWishlistedProducts,
      mostRecommendedProducts: mostPurchasedProducts,
    },
    recentOrders: recentOrders.map((order) => ({
      id: order.id,
      customerName: order.user?.name || order.shippingName || "Customer",
      customerEmail: order.user?.email || "N/A",
      status: order.status,
      paymentStatus: order.paymentStatus,
      totalAmount: vndNumber(order.totalAmount),
      createdAt: order.createdAt,
    })),
  };
};

// =================================================
// PHASE 2: REVENUE TRENDS
// =================================================
export const getRevenueTrendsService = async (db = prisma, now = new Date()) => {
  const thirtyDaysAgo = new Date(now.getTime() - 30 * DAY_MS);
  const sevenDaysAgo = new Date(now.getTime() - 7 * DAY_MS);

  const orders = await db.order.findMany({
    where: {
      paymentStatus: "PAID",
      createdAt: {
        gte: thirtyDaysAgo,
        lte: now,
      },
    },
    select: {
      totalAmount: true,
      createdAt: true,
    },
    orderBy: {
      createdAt: "asc",
    },
  });

  // Grouping logic for the frontend charts
  const last30Days = {};
  const last7Days = {};
  let total7Days = asVnd(0);
  let total30Days = asVnd(0);

  orders.forEach((order) => {
    // Format date as YYYY-MM-DD
    const dateStr = businessDateKey(order.createdAt);

    // 30 Days Aggregation
    last30Days[dateStr] = addVnd(last30Days[dateStr] ?? 0, order.totalAmount);
    total30Days = addVnd(total30Days, order.totalAmount);

    // 7 Days Aggregation
    if (order.createdAt >= sevenDaysAgo) {
      last7Days[dateStr] = addVnd(last7Days[dateStr] ?? 0, order.totalAmount);
      total7Days = addVnd(total7Days, order.totalAmount);
    }
  });

  return {
    summary: {
      revenueLast7Days: vndNumber(total7Days),
      revenueLast30Days: vndNumber(total30Days),
    },
    charts: {
      last7Days: Object.fromEntries(
        Object.entries(last7Days).map(([date, amount]) => [date, vndNumber(amount)]),
      ),
      last30Days: Object.fromEntries(
        Object.entries(last30Days).map(([date, amount]) => [date, vndNumber(amount)]),
      ),
    },
  };
};

// =================================================
// PHASE 4: INVENTORY ANALYTICS (Low Stock Fix)
// =================================================
export const getInventoryAnalyticsService = async (db = prisma) => {
  const [totalProducts, outOfStock, lowStock, healthyStock, totalUnitsAggr] =
    await Promise.all([
      db.product.count(),
      db.product.count({ where: { stock: 0 } }),
      db.product.count({ where: { stock: { gte: 1, lte: LOW_STOCK_MAX } } }),
      db.product.count({ where: { stock: { gt: LOW_STOCK_MAX } } }),
      db.product.aggregate({ where: { stock: { gte: 0 } }, _sum: { stock: true } }),
    ]);

  const healthyStockPercentage =
    totalProducts > 0 ? (healthyStock / totalProducts) * 100 : 0;

  return {
    totalUnits: totalUnitsAggr._sum.stock || 0,
    outOfStockItems: outOfStock,
    lowStockItems: lowStock,
    healthyStockPercentage: Math.round(healthyStockPercentage * 100) / 100, // Round to 2 decimals
  };
};

// =================================================
// PHASE 3: SALES BY CATEGORY
// =================================================
export const getSalesByCategoryService = async (db = prisma) => {
  // Fetch all order items from PAID orders, including category data
  const orderItems = await db.orderItem.findMany({
    where: {
      order: {
        paymentStatus: "PAID",
      },
    },
    include: {
      product: {
        include: {
          category: true,
        },
      },
    },
  });

  const categoryData = {};

  // Group by category name and aggregate revenue and units
  orderItems.forEach((item) => {
    const categoryName = item.product.category.name;

    if (!categoryData[categoryName]) {
      categoryData[categoryName] = { revenue: asVnd(0), unitsSold: 0 };
    }

    categoryData[categoryName].revenue = addVnd(
      categoryData[categoryName].revenue,
      lineTotalVnd(item.price, item.quantity),
    );
    categoryData[categoryName].unitsSold += item.quantity;
  });

  // Convert the object into an array for easy charting on the frontend
  return Object.keys(categoryData).map((category) => ({
    category,
    revenue: vndNumber(categoryData[category].revenue),
    unitsSold: categoryData[category].unitsSold,
  }));
};

// =================================================
// PHASE 5: STAFF DASHBOARD
// =================================================
export const getStaffDashboardService = async () => {
  const today = businessPeriod("today");

  const [pendingOrders, preparingOrders, completedToday, cancelledToday] =
    await Promise.all([
      prisma.order.count({ where: { status: "PENDING" } }),
      prisma.order.count({ where: { status: "PREPARING" } }),
      prisma.order.count({
        where: {
          status: "COMPLETED",
          updatedAt: today,
        },
      }),
      prisma.order.count({
        where: {
          status: "CANCELLED",
          updatedAt: today,
        },
      }),
    ]);

  return {
    pendingOrders,
    preparingOrders,
    completedToday,
    cancelledToday,
  };
};

// =================================================
// PHASE 6: CUSTOMER ANALYTICS
// =================================================
export const getCustomerAnalyticsService = async () => {
  // 1. Total Customers (Only count actual customers, not staff/admins)
  const totalCustomers = await prisma.user.count({
    where: { role: "CUSTOMER" },
  });

  // 2. Active Customers (Customers who have placed at least 1 order)
  const activeCustomersData = await prisma.order.groupBy({
    by: ["userId"],
  });
  const activeCustomers = activeCustomersData.length;

  // 3. Top 5 Customers (Ranked by Total Amount Spent on PAID orders)
  const topCustomersData = await prisma.order.groupBy({
    by: ["userId"],
    where: {
      paymentStatus: "PAID",
    },
    _sum: {
      totalAmount: true,
    },
    orderBy: {
      _sum: {
        totalAmount: "desc",
      },
    },
    take: 5,
  });

  // Fetch the actual user names and emails for the top spenders
  const topCustomers = await Promise.all(
    topCustomersData.map(async (data) => {
      const user = await prisma.user.findUnique({
        where: { id: data.userId },
        select: { name: true, email: true },
      });
      return {
        id: data.userId,
        name: user?.name || "Unknown User",
        email: user?.email || "N/A",
        totalSpent: vndNumber(data._sum.totalAmount ?? 0),
      };
    }),
  );

  // 4. Total Reward Points Issued
  const pointsAggregation = await prisma.user.aggregate({
    where: { role: "CUSTOMER" },
    _sum: {
      points: true,
    },
  });

  return {
    totalCustomers,
    activeCustomers,
    topCustomers,
    totalRewardPointsIssued: pointsAggregation._sum.points || 0,
  };
};

