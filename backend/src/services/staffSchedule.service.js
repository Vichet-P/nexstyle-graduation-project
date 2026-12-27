import prisma from "../config/prisma.js";
import { parseBusinessTimestamp } from "../utils/business-time.js";

function parseWorkDate(value) {
  const date = parseBusinessTimestamp(value);
  if (!date) throw new Error("INVALID_WORK_DATE");
  return date;
}

const scheduleInclude = {
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isActive: true,
    },
  },
};

const ensureSchedulableStaff = async (userId) => {
  const staff = await prisma.user.findUnique({
    where: {
      id: Number(userId),
    },
  });

  if (!staff) {
    throw new Error("STAFF_NOT_FOUND");
  }

  if (!["STAFF", "ADMIN"].includes(staff.role)) {
    throw new Error("INVALID_ROLE");
  }

  return staff;
};

export const createStaffScheduleService = async ({
  userId,
  workDate,
  shift,
}) => {
  await ensureSchedulableStaff(userId);

  return prisma.staffSchedule.create({
    data: {
      userId: Number(userId),
      workDate: parseWorkDate(workDate),
      shift,
    },

    include: scheduleInclude,
  });
};

// ========================================
// GET ALL SCHEDULES
// ========================================

export const getAllSchedulesService = async () => {
  return prisma.staffSchedule.findMany({
    include: scheduleInclude,

    orderBy: {
      workDate: "asc",
    },
  });
};

// ========================================
// GET STAFF SCHEDULES
// ========================================

export const getStaffSchedulesService = async (staffId) => {
  return prisma.staffSchedule.findMany({
    where: {
      userId: Number(staffId),
    },

    include: scheduleInclude,

    orderBy: {
      workDate: "asc",
    },
  });
};

// ========================================
// UPDATE SCHEDULE
// ========================================

export const updateStaffScheduleService = async (
  scheduleId,
  { userId, workDate, shift },
) => {
  const schedule = await prisma.staffSchedule.findUnique({
    where: {
      id: Number(scheduleId),
    },
  });

  if (!schedule) {
    throw new Error("SCHEDULE_NOT_FOUND");
  }

  if (userId) {
    await ensureSchedulableStaff(userId);
  }

  return prisma.staffSchedule.update({
    where: {
      id: Number(scheduleId),
    },

    data: {
      ...(userId ? { userId: Number(userId) } : {}),
      ...(workDate ? { workDate: parseWorkDate(workDate) } : {}),
      ...(shift ? { shift } : {}),
    },

    include: scheduleInclude,
  });
};

// ========================================
// DELETE SCHEDULE
// ========================================

export const deleteStaffScheduleService = async (scheduleId) => {
  const schedule = await prisma.staffSchedule.findUnique({
    where: {
      id: Number(scheduleId),
    },
  });

  if (!schedule) {
    throw new Error("SCHEDULE_NOT_FOUND");
  }

  return prisma.staffSchedule.delete({
    where: {
      id: Number(scheduleId),
    },
  });
};
