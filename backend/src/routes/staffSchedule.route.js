import express from "express";

import {
  createStaffSchedule,
  getAllSchedules,
  getMyStaffSchedules,
  getStaffSchedules,
  updateStaffSchedule,
  deleteStaffSchedule,
} from "../controllers/staffSchedule.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/role.middleware.js";

const router = express.Router();

router.use(authenticate);

router.get("/me", getMyStaffSchedules);

router.use(authorize("ADMIN"));

router.post("/", createStaffSchedule);

router.get("/", getAllSchedules);

router.get("/:id", getStaffSchedules);

router.patch("/:id", updateStaffSchedule);

router.delete("/:id", deleteStaffSchedule);

export default router;
