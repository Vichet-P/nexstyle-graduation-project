import express from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";
import { createRateLimit } from "../middlewares/security-limits.js";
import { indexAdminHandlers } from "../controllers/visual-index.controller.js";

export function createVisualIndexRouter(manager) {
  const router = express.Router(), handlers = indexAdminHandlers(manager);
  router.use(authenticate, authorize("ADMIN"));
  router.get("/", handlers.status);
  router.post("/refresh", createRateLimit({ limit: 6, windowMs: 60000 }), handlers.refresh);
  return router;
}
export default createVisualIndexRouter();
