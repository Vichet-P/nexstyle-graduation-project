import prisma from "../config/prisma.js";

export const requirePermission = (permissionName) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      // ADMIN BYPASS
      if (req.user.role === "ADMIN") {
        return next();
      }

      if(req.user.role !== "STAFF") {
        return res.status(403).json({
          success: false,
          message: "Access denied: staff access required",
        });
      }

      const permissions = await prisma.staffPermission.findMany({
        where: {
          userId: req.user.id,
        },
        include: {
          permission: true,
        },
      });

      const hasPermission = permissions.some(
        (p) => p.permission.name === permissionName,
      );

      if (!hasPermission) {
        return res.status(403).json({
          success: false,
          message: `Missing permission: ${permissionName}`,
        });
      }

      next();
    } catch (error) {
      console.error("[Permission Middleware]", error);

      return res.status(500).json({
        success: false,
        message: "Permission verification failed",
      });
    }
  };
};

export const requireAnyPermission = (permissionNames = [], capabilities = {}) => {
  const capabilityEntries = Object.entries(capabilities);
  const exposeCapabilities = (res, hasPermission) => {
    if (capabilityEntries.length) {
      res.locals.permissionCapabilities = Object.fromEntries(
        capabilityEntries.map(([key, name]) => [key, hasPermission(name)]),
      );
    }
  };

  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      // ADMIN bypass
      if (req.user.role === "ADMIN") {
        exposeCapabilities(res, () => true);
        return next();
      }

      // Only STAFF can use assigned staff permissions
      if (req.user.role !== "STAFF") {
        return res.status(403).json({
          success: false,
          message: "Access denied: staff access required",
        });
      }

      const permissions = await prisma.staffPermission.findMany({
        where: {
          userId: req.user.id,
        },
        include: {
          permission: true,
        },
      });

      const granted = new Set(permissions.map((assignment) => assignment.permission.name));
      const hasPermission = (name) => granted.has(name);

      if (!permissionNames.some(hasPermission)) {
        return res.status(403).json({
          success: false,
          message: `Missing permission: ${permissionNames.join(" or ")}`,
        });
      }

      exposeCapabilities(res, hasPermission);
      return next();
    } catch (error) {
      console.error("[Permission Middleware]", error);

      return res.status(500).json({
        success: false,
        message: "Permission verification failed",
      });
    }
  };
};

