import bcrypt from "bcrypt";
import prisma from "../config/prisma.js";

const DEFAULT_PERMISSIONS = [
  { name: "MANAGE_PRODUCTS", description: "Manage product catalog entries, photographs, colors and size guides." },
  { name: "MANAGE_PROMOTIONS", description: "Manage public promotions, schedules and usage limits." },
  {
    name: "MANAGE_ORDERS",
    description: "View orders and update order processing status.",
  },
  {
    name: "MANAGE_SUPPORT",
    description: "View and reply to customer support conversations.",
  },
  {
    name: "VIEW_INVENTORY",
    description: "View stock levels and inventory health.",
  },
  {
    name: "MANAGE_INVENTORY",
    description: "Update product stock counts.",
  },
  {
    name: "VIEW_NOTIFICATIONS",
    description: "Legacy catalog entry. Staff feeds use account ownership and operational module grants.",
  },
  {
    name: "VIEW_REPORTS",
    description: "Access dashboard reports and analytics.",
  },
];

const ensureDefaultPermissions = async () => {
  await Promise.all(
    DEFAULT_PERMISSIONS.map((permission) =>
      prisma.permission.upsert({
        where: {
          name: permission.name,
        },
        update: {
          description: permission.description,
        },
        create: permission,
      }),
    ),
  );
};

// =================================================
// CREATE STAFF
// =================================================

export const createStaffService = async ({
  name,
  email,
  password,
  phone,
  role = "STAFF",
}) => {
  const cleanEmail = email.trim().toLowerCase();

  const existingUser = await prisma.user.findUnique({
    where: {
      email: cleanEmail,
    },
  });

  if (existingUser) {
    throw new Error("EMAIL_EXISTS");
  }

  const hashedPassword = await bcrypt.hash(password, 12);

  return prisma.user.create({
    data: {
      name: name.trim(),
      email: cleanEmail,
      phone: phone?.trim() || null,
      password: hashedPassword,
      role,
    },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });
};

// =================================================
// GET ALL STAFF
// =================================================

export const getAllStaffService = async () => {
  return prisma.user.findMany({
    where: {
      role: {
        in: ["ADMIN", "STAFF"],
      },
    },

    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
    },

    orderBy: {
      createdAt: "desc",
    },
  });
};

// =================================================
// UPDATE STAFF PROFILE
// =================================================

export const updateStaffService = async (staffId, data) => {
  const staff = await prisma.user.findUnique({
    where: {
      id: Number(staffId),
    },
  });

  if (!staff) {
    throw new Error("STAFF_NOT_FOUND");
  }

  if (staff.role === "CUSTOMER") {
    throw new Error("INVALID_ROLE");
  }

  return prisma.user.update({
    where: {
      id: Number(staffId),
    },

    data: {
      name: data.name?.trim(),
      email: data.email?.trim().toLowerCase(),
      phone: data.phone?.trim() || null,
      role: data.role,
    },

    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });
};

// =================================================
// ENABLE / DISABLE STAFF
// =================================================

export const toggleStaffStatusService = async (staffId, isActive) => {
  const staff = await prisma.user.findUnique({
    where: {
      id: Number(staffId),
    },
  });

  if (!staff) {
    throw new Error("STAFF_NOT_FOUND");
  }

  if (staff.role === "CUSTOMER") {
    throw new Error("INVALID_ROLE");
  }

  return prisma.user.update({
    where: {
      id: Number(staffId),
    },

    data: {
      isActive,
    },

    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });
};

// =================================================
// RESET PASSWORD
// =================================================

export const resetStaffPasswordService = async (staffId, newPassword) => {
  const staff = await prisma.user.findUnique({
    where: {
      id: Number(staffId),
    },
  });

  if (!staff) {
    throw new Error("STAFF_NOT_FOUND");
  }

  if (staff.role === "CUSTOMER") {
    throw new Error("INVALID_ROLE_RESET");
  }

  const hashedPassword = await bcrypt.hash(newPassword, 12);

  return prisma.user.update({
    where: {
      id: Number(staffId),
    },

    data: {
      password: hashedPassword,
    },

    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
  });
};

export const getAllPermissionsService = async () => {
  await ensureDefaultPermissions();

  return prisma.permission.findMany({
    orderBy: {
      name: "asc",
    },
  });
};

export const assignPermissionService = async (userId, permissionId) => {
  const staff = await prisma.user.findUnique({
    where: {
      id: Number(userId),
    },
  });

  if (!staff) {
    throw new Error("STAFF_NOT_FOUND");
  }

  if (staff.role === "CUSTOMER") {
    throw new Error("INVALID_ROLE");
  }

  const existingPermission = await prisma.staffPermission.findFirst({
    where: {
      userId: Number(userId),
      permissionId: Number(permissionId),
    },
    include: {
      permission: true,
    },
  });

  if (existingPermission) {
    return existingPermission;
  }

  return prisma.staffPermission.create({
    data: {
      userId: Number(userId),
      permissionId: Number(permissionId),
    },

    include: {
      permission: true,
    },
  });
};

export const getStaffPermissionsService = async (userId) => {
  return prisma.staffPermission.findMany({
    where: {
      userId: Number(userId),
    },

    include: {
      permission: true,
    },
  });
};

export const removePermissionService = async (userId, permissionId) => {
  const relation = await prisma.staffPermission.findFirst({
    where: {
      userId: Number(userId),
      permissionId: Number(permissionId),
    },
  });

  if (!relation) {
    throw new Error("PERMISSION_NOT_FOUND");
  }

  await prisma.staffPermission.delete({
    where: {
      id: relation.id,
    },
  });

  return true;
};
