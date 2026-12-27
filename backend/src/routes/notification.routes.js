import express from 'express';

import { getMyNotifications, markNotificationRead, markAllNotificationsRead, sendNotification, broadcastNotification,notifyStaff } from '../controllers/notification.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/role.middleware.js';

const router = express.Router();

// Customer
router.get('/', authenticate, getMyNotifications);
router.patch('/:id/read', authenticate, markNotificationRead);
router.patch("/read-all", authenticate, markAllNotificationsRead);

// Staff / Admin
router.post("/send", authenticate, authorize("STAFF", "ADMIN"), sendNotification);
router.post("/broadcast", authenticate, authorize("STAFF", "ADMIN"), broadcastNotification);
router.post("/notify-staff", authenticate, authorize("ADMIN"), notifyStaff);

export default router;