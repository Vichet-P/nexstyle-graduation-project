import {
  createStaffService,
  getAllStaffService,
  updateStaffService,
  toggleStaffStatusService,
  resetStaffPasswordService,
  getAllPermissionsService,
  assignPermissionService,
  getStaffPermissionsService,
  removePermissionService,
} from "../services/employee.service.js";

// =================================================
// ERROR HANDLER
// =================================================
const handleEmployeeError = (res, error) => {
  console.error("[Employee Controller]", error);

  const messages = {
    EMAIL_EXISTS: "Email already exists.",
    STAFF_NOT_FOUND: "Employee not found.",
    INVALID_ROLE: "Only staff/admin accounts can be modified.",
    INVALID_ROLE_RESET: "Cannot reset customer passwords from this endpoint.",
    SELF_DISABLE: "You cannot disable your own admin account.",
    SELF_ROLE_CHANGE: "You cannot change your own admin role.",
  };

  if (error.code === "P2002") {
    return res.status(400).json({
      success: false,
      message: "Email already exists.",
    });
  }

  if (messages[error.message]) {
    return res.status(400).json({
      success: false,
      message: messages[error.message],
    });
  }

  return res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
};

// =================================================
// CREATE STAFF
// =================================================
export const createStaff = async (req, res) => {
  try {
    const { role } = req.body;

    if (role && !["ADMIN", "STAFF"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role.",
      });
    }

    if (!req.body.name || !req.body.email || !req.body.password) {
      return res.status(400).json({
        success: false,
        message: "Name, email, and password are required.",
      });
    }

    if (req.body.password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters.",
      });
    }

    const staff = await createStaffService(req.body);

    return res.status(201).json({
      success: true,
      staff,
    });
  } catch (error) {
    return handleEmployeeError(res, error);
  }
};

// =================================================
// GET ALL STAFF
// =================================================
export const getAllStaff = async (req, res) => {
  try {
    const staff = await getAllStaffService();

    return res.status(200).json({
      success: true,
      staff,
    });
  } catch (error) {
    return handleEmployeeError(res, error);
  }
};

// =================================================
// UPDATE STAFF
// =================================================
export const updateStaff = async (req, res) => {
  try {
    if (isNaN(Number(req.params.id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid Employee ID format.",
      });
    }

    const { role } = req.body;

    if (role && !["ADMIN", "STAFF"].includes(role)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role.",
      });
    }

    if (Number(req.params.id) === req.user.id && role && role !== req.user.role) {
      throw new Error("SELF_ROLE_CHANGE");
    }

    const staff = await updateStaffService(req.params.id, req.body);

    return res.status(200).json({
      success: true,
      staff,
    });
  } catch (error) {
    return handleEmployeeError(res, error);
  }
};

// =================================================
// ENABLE / DISABLE STAFF
// =================================================
export const toggleStaffStatus = async (req, res) => {
  try {
    if (isNaN(Number(req.params.id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid Employee ID format.",
      });
    }

    const { isActive } = req.body;

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be a boolean value.",
      });
    }

    if (Number(req.params.id) === req.user.id && isActive === false) {
      throw new Error("SELF_DISABLE");
    }

    const staff = await toggleStaffStatusService(req.params.id, isActive);

    return res.status(200).json({
      success: true,
      staff,
    });
  } catch (error) {
    return handleEmployeeError(res, error);
  }
};

// =================================================
// RESET PASSWORD
// =================================================
export const resetStaffPassword = async (req, res) => {
  try {
    if (isNaN(Number(req.params.id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid Employee ID format.",
      });
    }

    const { newPassword } = req.body;

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters.",
      });
    }

    const staff = await resetStaffPasswordService(req.params.id, newPassword);

    return res.status(200).json({
      success: true,
      message: "Password updated successfully",
      staff,
    });
  } catch (error) {
    return handleEmployeeError(res, error);
  }
};

// =================================================
// GET ALL PERMISSIONS
// =================================================

export const getAllPermissions = async (req, res) => {
  try {
    const permissions = await getAllPermissionsService();

    return res.status(200).json({
      success: true,
      permissions,
    });
  } catch (error) {
    console.error("[Get Permissions]", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// =================================================
// ASSIGN PERMISSION
// =================================================

export const assignPermission = async (req, res) => {
  try {
    const { userId, permissionId } = req.body;

    if (!userId || !permissionId) {
      return res.status(400).json({
        success: false,
        message: "userId and permissionId are required",
      });
    }

    const permission = await assignPermissionService(userId, permissionId);

    return res.status(201).json({
      success: true,
      permission,
    });
  } catch (error) {
    console.error("[Assign Permission]", error);

    const messages = {
      STAFF_NOT_FOUND: "Employee not found.",
      INVALID_ROLE: "Cannot assign permission to customer.",
    };

    return res.status(400).json({
      success: false,
      message: messages[error.message] || error.message,
    });
  }
};

// =================================================
// GET STAFF PERMISSIONS
// =================================================

export const getStaffPermissions = async (req, res) => {
  try {
    if (isNaN(Number(req.params.id))) {
      return res.status(400).json({
        success: false,
        message: "Invalid Employee ID format.",
      });
    }

    const permissions = await getStaffPermissionsService(req.params.id);

    return res.status(200).json({
      success: true,
      permissions,
    });
  } catch (error) {
    console.error("[Get Staff Permissions]", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// =================================================
// REMOVE PERMISSION
// =================================================

export const removePermission = async (req, res) => {
  try {
    const { userId, permissionId } = req.body;

    await removePermissionService(userId, permissionId);

    return res.status(200).json({
      success: true,
      message: "Permission removed successfully",
    });
  } catch (error) {
    console.error("[Remove Permission]", error);

    const messages = {
      PERMISSION_NOT_FOUND: "Permission assignment not found.",
    };

    return res.status(400).json({
      success: false,
      message: messages[error.message] || error.message,
    });
  }
};
