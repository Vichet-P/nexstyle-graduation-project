import express from "express";
import multer from "multer";
import path from "node:path";
import { createRateLimit } from "../middlewares/security-limits.js";
import { MAX_IMAGE_BYTES } from "../config/visual-search.js";
import { searchByImage } from "../controllers/visual-search.controller.js";

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 0, parts: 2, headerPairs: 50 },
  fileFilter: (_req, file, done) => done(
    ![".jpg", ".jpeg", ".png", ".webp"].includes(path.extname(file.originalname).toLowerCase()) ||
    /[:\x00]/.test(file.originalname) ? new Error("INVALID_IMAGE_TYPE") : null, true),
}).single("image");
let active = 0;
router.post("/", createRateLimit({ limit: 12, windowMs: 5 * 60000 }), (req, res, next) => {
  if (active >= 3) return res.status(503).json({ success: false, message: "Visual search is busy. Please try again shortly." });
  if (!req.is("multipart/form-data")) return res.status(415).json({ success: false, message: "Upload one image using multipart/form-data." });
  active++;
  let released = false;
  const release = () => { if (!released) { released = true; active--; } clearTimeout(timer); };
  const timer = setTimeout(() => { if (!req.complete) { res.status(408).json({ success: false, message: "Image upload timed out." }); req.destroy(); } }, 15000);
  res.once("close", release); res.once("finish", release);
  upload(req, res, error => {
    clearTimeout(timer);
    if (error) return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ success: false, message: "Upload one JPEG, PNG or WebP image, at most 5 MB." });
    next();
  });
}, searchByImage);
export default router;
