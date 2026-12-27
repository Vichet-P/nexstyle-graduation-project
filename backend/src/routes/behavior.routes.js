import express from "express";

import { trackBehavior } from "../controllers/behavior.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";

const router = express.Router();

router.post("/", authenticate, trackBehavior);

export default router;