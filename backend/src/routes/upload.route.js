import express from "express";

import {
  uploadMultipleImages,
  uploadSingleImage,
} from "../controllers/upload.controller.js";

import { authorize } from "../middlewares/role.middleware.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { requirePermission } from "../middlewares/permission.middleware.js";
import { uploadImage } from "../middlewares/upload.middleware.js";

const router = express.Router();

const handleSingleUpload = (req, res, next) => {
  uploadImage.single("image")(req, res, (error) => {
    if (error) {
      return next(error);
    }

    return next();
  });
};

const handleMultipleUpload = (req, res, next) => {
  uploadImage.array("images", 10)(req, res, (error) => {
    if (error) {
      return next(error);
    }

    return next();
  });
};

const handleUploadError = (error, req, res, next) => {
  // Do not expose parser or filesystem errors to clients.

  if (error.message === "INVALID_UPLOAD_FOLDER") {
    return res.status(400).json({
      success: false,
      message: "Invalid upload folder.",
    });
  }

  if (error.message === "INVALID_IMAGE_TYPE") {
    return res.status(400).json({
      success: false,
      message: "Only JPG, PNG, and WEBP images are allowed.",
    });
  }

  if (error.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({
      success: false,
      message: "Image must be under 5MB.",
    });
  }

  if (error.code?.startsWith("LIMIT_")) return res.status(400).json({ success: false, message: "Upload limits exceeded." });
  return res.status(500).json({ success: false, message: "Image upload failed." });
};

const requireFolderUploadPermission = (req, res, next) => {
  if (req.params.folder === "homepage") return authorize("ADMIN")(req, res, next);
  if (req.params.folder === "profiles") {
    return next();
  }

  return requirePermission("MANAGE_PRODUCTS")(req, res, next);
};

router.post(
  "/single/:folder",
  authenticate,
  requireFolderUploadPermission,
  handleSingleUpload,
  uploadSingleImage,
);

router.post(
  "/multiple/:folder",
  authenticate,
  requireFolderUploadPermission,
  handleMultipleUpload,
  uploadMultipleImages,
);

router.use(handleUploadError);

export default router;
