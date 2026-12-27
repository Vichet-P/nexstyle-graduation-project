import prisma from "../config/prisma.js";

const mapCustomerStats = (customer, paidTotalsByUserId) => ({
  id: customer.id,
  name: customer.name,
  email: customer.email,
  phone: customer.phone,
  avatar: customer.avatar,
  address: customer.address,
  points: customer.points,
  isActive: customer.isActive,
  createdAt: customer.createdAt,
  updatedAt: customer.updatedAt,
  orderCount: customer._count?.orders || 0,
  reviewCount: customer._count?.reviews || 0,
  wishlistCount: customer._count?.wishlist || 0,
  supportCount: customer._count?.supportMessages || 0,
  totalSpent: paidTotalsByUserId.get(customer.id) || 0,
});

export const getAdminCustomersService = async () => {
  const customers = await prisma.user.findMany({
    where: {
      role: "CUSTOMER",
    },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      avatar: true,
      address: true,
      points: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          orders: true,
          reviews: true,
          wishlist: true,
          supportMessages: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  const paidTotals = await prisma.order.groupBy({
    by: ["userId"],
    where: {
      paymentStatus: "PAID",
      user: {
        role: "CUSTOMER",
      },
    },
    _sum: {
      totalAmount: true,
    },
  });

  const paidTotalsByUserId = new Map(
    paidTotals.map((item) => [
      item.userId,
      Number(item._sum.totalAmount || 0),
    ]),
  );

  return customers.map((customer) =>
    mapCustomerStats(customer, paidTotalsByUserId),
  );
};

export const updateCustomerStatusService = async (customerId, isActive) => {
  try {
    return await prisma.user.update({
      where: {
        id: Number(customerId),
        role: "CUSTOMER",
      },
      data: {
        isActive,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        avatar: true,
        address: true,
        points: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  } catch (error) {
    if (error.code === "P2025") {
      throw new Error("CUSTOMER_NOT_FOUND");
    }

    throw error;
  }
};

// GET PROFILE
export const getProfileService = async (userId) => {
  const profile = await prisma.user.findUnique({
    where: {
      id: Number(userId),
    },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      avatar: true,
      address: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });

  if (!profile) {
    throw new Error("USER_NOT_FOUND");
  }

  return profile;
};


// UPDATE PROFILE
export const updateProfileService = async (userId, data) => {
  try {
    const updateData = {};

    if (data.name !== undefined) {
      updateData.name = data.name.trim();
    }

    if (data.phone !== undefined) {
      updateData.phone = String(data.phone || "").trim() || null;
    }

    if (data.avatar !== undefined) {
      const avatar =
        data.avatar === null ? "" : String(data.avatar || "").trim();

      updateData.avatar = avatar || null;
    }

    if (data.address !== undefined) {
      updateData.address = String(data.address || "").trim() || null;
    }

    return await prisma.user.update({
      where: {
        id: Number(userId),
      },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        avatar: true,
        address: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
  } catch (error) {
    if (error.code === "P2025") {
      throw new Error("USER_NOT_FOUND");
    }

    throw error;
  }
};
