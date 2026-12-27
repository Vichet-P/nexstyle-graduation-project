import path from "node:path";
import { visualSearchService } from "../services/visual-search.service.js";

export async function searchByImage(req, res) {
  try {
    if (!req.file?.buffer) throw new Error("IMAGE_REQUIRED");
    const data = await visualSearchService(req.file.buffer, path.extname(req.file.originalname).toLowerCase(), req.query.limit ?? 8);
    if (!res.destroyed) res.json({ success: true, ...data });
  } catch (error) {
    const invalid = ["INVALID_IMAGE_TYPE", "INVALID_IMAGE_SIZE", "IMAGE_REQUIRED", "INVALID_LIMIT"].includes(error.message);
    if (!res.destroyed) res.status(invalid ? 400 : 503).json({ success: false,
      code: invalid ? error.message : "VISUAL_SEARCH_UNAVAILABLE",
      message: invalid ? "Choose one valid JPEG, PNG or WebP image (up to 5 MB and 16 megapixels), with a result limit from 1 to 24."
        : "Visual search is temporarily unavailable or busy. Please try again shortly; keyword search is still available." });
  } finally { if (req.file) delete req.file.buffer; }
}
