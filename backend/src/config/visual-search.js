import path from "node:path";
import { BACKEND_ROOT, VISUAL_RUNTIME } from "./storage.js";
export { BACKEND_ROOT } from "./storage.js";

export const RUNTIME_DIR = VISUAL_RUNTIME;
export const MODEL_DIR = path.join(BACKEND_ROOT, ".visual-search/model");
export const INDEX_PATH = path.join(RUNTIME_DIR, "catalog-index.json");
// An index is reusable only within this explicitly versioned embedding pipeline.
export const EMBEDDING_PIPELINE = Object.freeze({
  transformers: "4.3.0", onnxRuntimeNode: "1.30.0", sharp: "0.35.5", libvips: "8.18.7",
});
export const MODEL = Object.freeze({
  id: "Xenova/clip-vit-base-patch32",
  revision: "6ef1ebc8b0766a7a8d11b146462c99cdf74dd22d",
  dtype: "q8", dimensions: 512, license: "MIT",
  preprocessing: "clip-auto-processor-exif-rgb-v1",
  preprocessingConfigSha256: "6f638fb9401a6d6296feff533ee7efe657b787c49f954f82f5906b36ef2a1b1f",
  pipeline: EMBEDDING_PIPELINE,
});
export const MODEL_KEY = JSON.stringify(MODEL);
export const MODEL_FILES = {
  "config.json": "493ef57ff783e42d1530c91b53469b7fdf8db8a9c1408e86998fcb7899a4f495",
  "preprocessor_config.json": "6f638fb9401a6d6296feff533ee7efe657b787c49f954f82f5906b36ef2a1b1f",
  "onnx/vision_model_quantized.onnx": "583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299",
};
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_INDEX_IMAGES = 2000;
export const MAX_INDEX_BYTES = 20 * 1024 * 1024;
export const AVAILABLE_PRODUCT = { isActive: true, stock: { gt: 0 }, sizes: { some: { stock: { gt: 0 } } } };
