import {
  createStaffScheduleService,
  getAllSchedulesService,
  getStaffSchedulesService,
  updateStaffScheduleService,
  deleteStaffScheduleService,
} from "../services/staffSchedule.service.js";

const ERROR_MESSAGES = {
  STAFF_NOT_FOUND: "Employee not found.",
  INVALID_ROLE: "Only staff/admin can have schedules.",
  SCHEDULE_NOT_FOUND: "Schedule not found.",
  INVALID_WORK_DATE: "Enter a valid work date.",
};

// ========================================
// CREATE
// ========================================

export const createStaffSchedule = async (req, res) => {
  try {
    const { userId, workDate, shift } = req.body;

    if (!userId || !workDate || !shift) {
      return res.status(400).json({
        success: false,
        message: "userId, workDate and shift are required.",
      });
    }

    const schedule = await createStaffScheduleService({
      userId,
      workDate,
      shift,
    });

    return res.status(201).json({
      success: true,
      schedule,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: ERROR_MESSAGES[error.message] || "Internal server error",
    });
  }
};

// ========================================
// GET ALL
// ========================================

export const getAllSchedules = async (req, res) => {
  try {
    const schedules = await getAllSchedulesService();

    return res.status(200).json({
      success: true,
      schedules,
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// ========================================
// GET STAFF SCHEDULES
// ========================================

export const getStaffSchedules = async (req, res) => {
  try {
    if (isNaN(Number(req.params.id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid Employee ID format.",
      });
    }

    const schedules = await getStaffSchedulesService(req.params.id);

    return res.status(200).json({
      success: true,
      schedules,
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// ========================================
// UPDATE
// ========================================

export const updateStaffSchedule = async (req, res) => {
  try {
    if (isNaN(Number(req.params.id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid Schedule ID format.",
      });
    }

    const { userId, workDate, shift } = req.body;

    if (!userId && !workDate && !shift) {
      return res.status(400).json({
        success: false,
        message: "At least one schedule field is required.",
      });
    }

    const schedule = await updateStaffScheduleService(req.params.id, {
      userId,
      workDate,
      shift,
    });

    return res.status(200).json({
      success: true,
      schedule,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: ERROR_MESSAGES[error.message] || "Internal server error",
    });
  }
};

// ========================================
// GET MY SCHEDULES
// ========================================

export const getMyStaffSchedules = async (req, res) => {
  try {
    const schedules = await getStaffSchedulesService(req.user.id);

    return res.status(200).json({
      success: true,
      schedules,
    });
  } catch {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// ========================================
// DELETE
// ========================================

export const deleteStaffSchedule = async (req, res) => {
  try {
    if (isNaN(Number(req.params.id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid Schedule ID format.",
      });
    }

    await deleteStaffScheduleService(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Schedule deleted successfully.",
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: ERROR_MESSAGES[error.message] || "Internal server error",
    });
  }
};
