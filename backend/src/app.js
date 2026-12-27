import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { UPLOAD_ROOT, PROFILE, uploadDirectory } from "./config/storage.js";
import { bodyParsers, bodyError } from "./middlewares/body-limits.js";

// Import routes
import authRoutes from "./routes/auth.routes.js";
import categoryRoutes from "./routes/category.routes.js";
import productRoutes from "./routes/product.routes.js";
import productSizeRoutes from "./routes/productSize.routes.js";
import wishlistRoutes from "./routes/wishlist.routes.js";
import cartRoutes from "./routes/cart.routes.js";
import orderRoutes from "./routes/order.routes.js";
import staffRoutes from "./routes/staff.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import reviewRoutes from "./routes/review.routes.js";
import userRoutes from "./routes/user.routes.js";
import passwordRoutes from "./routes/password.routes.js";
import promoRoutes from "./routes/promo.routes.js";
import recommendationsRoutes from "./routes/recommendation.routes.js";
import behaviorRoutes from "./routes/behavior.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import rewardRoutes from "./routes/reward.route.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import employeeRoutes from "./routes/employee.routes.js";
import supportRoutes from "./routes/support.routes.js";
import staffScheduleRoutes from "./routes/staffSchedule.route.js";
import uploadRoutes from "./routes/upload.route.js";
import homepageContentRoutes from "./routes/homepageContent.routes.js";

import visualSearchRoutes from "./routes/visual-search.routes.js";
import visualIndexRoutes from "./routes/visual-index.routes.js";

const app = express();
app.locals.uploadDirectory = uploadDirectory;

// API health check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    service: "nexstyle-backend",
    status: "ok",
  });
});

const localOrigins = ["http://localhost:5173", "http://localhost:5174"];
const allowedOrigins = process.env.NODE_ENV === "production"
  ? (process.env.CORS_ALLOWED_ORIGINS ?? "").split(",").map(origin => origin.trim()).filter(Boolean)
  : localOrigins;

app.use(cors({ origin: allowedOrigins, credentials: true }));

app.use(cookieParser());

app.use("/uploads", express.static(UPLOAD_ROOT, { setHeaders: res => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
} }));

/**
 * IMPORTANT:
 * Upload route must be before express.json/urlencoded and before any custom body parser.
 * Multer needs to read the multipart stream itself.
 */
app.use("/api/uploads", uploadRoutes);
app.use("/api/visual-search", visualSearchRoutes);

app.use(...bodyParsers);
app.use(bodyError);

// Routes
app.use("/api/admin/visual-search", visualIndexRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/products", productRoutes);
app.use("/api/product-sizes", productSizeRoutes);
app.use("/api/wishlist", wishlistRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/staff", staffRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/users", userRoutes);
app.use("/api/password", passwordRoutes);
app.use("/api/promos", promoRoutes);
app.use("/api/recommendations", recommendationsRoutes);
app.use("/api/behaviors", behaviorRoutes);
// Local final testing must not initiate provider requests. Settlement code is unchanged.
const localIntegrations = process.env.NEXSTYLE_LOCAL_INTEGRATIONS === "1";
if (localIntegrations || PROFILE === "final-testing" || PROFILE === "manual-testing") app.post("/api/payments/vnpay/create", (_req, res) =>
  res.status(503).json({ success: false, code: "TEST_PAYMENT_DISABLED",
    message: `VNPay initiation is disabled in the local ${localIntegrations ? "original manual-testing" : PROFILE} environment. Use COD; sandbox access requires separate configuration.` }));
app.use("/api/payments", paymentRoutes);
app.use("/api/rewards", rewardRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/staff-schedules", staffScheduleRoutes);
app.use("/api/homepage-content", homepageContentRoutes);

export default app;
