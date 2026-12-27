// Dedicated process: native decoding/inference cannot block Express's event loop.
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { embeddingRuntimeVersions, assertEmbeddingRuntime } from "./visual-pipeline.js";
import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import { MODEL_DIR, MODEL_FILES, MAX_IMAGE_BYTES } from "../config/visual-search.js";
import { validateImageContent } from "./image-content.js";
import { normalizeVector } from "./visual-vectors.js";
import { restrictSharpDecoders } from "./sharp-decoders.js";

let components, busy = false;
async function load() {
  if (components) return components;
  const started = performance.now();
  for (const [file, expected] of Object.entries(MODEL_FILES)) {
    const bytes = await fs.readFile(path.join(MODEL_DIR, file));
    if (createHash("sha256").update(bytes).digest("hex") !== expected) throw new Error("MODEL_INTEGRITY_ERROR");
  }
  const sharp = (await import("sharp")).default;
  const require = createRequire(import.meta.url);
  assertEmbeddingRuntime(embeddingRuntimeVersions(require, createRequire(require.resolve("@huggingface/transformers")), sharp));
  restrictSharpDecoders(sharp);
  sharp.cache(false); sharp.concurrency(1);
  const { AutoProcessor, CLIPVisionModelWithProjection, RawImage, env } = await import("@huggingface/transformers");
  env.allowRemoteModels = false; env.useBrowserCache = false;
  const processor = await AutoProcessor.from_pretrained(MODEL_DIR, { local_files_only: true });
  const model = await CLIPVisionModelWithProjection.from_pretrained(MODEL_DIR, {
    local_files_only: true, dtype: "q8", device: "cpu",
    session_options: { intraOpNumThreads: 2, interOpNumThreads: 1, executionMode: "sequential" },
  });
  components = { sharp, processor, model, RawImage, initMs: performance.now() - started };
  return components;
}
process.on("disconnect", () => process.exit(0));
process.on("message", async message => {
  if (busy) return;
  busy = true;
  let peak = process.memoryUsage().rss;
  const sample = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss); }, 25);
  const started = performance.now();
  try {
    const bytes = Buffer.from(message.bytes);
    if (bytes.length > MAX_IMAGE_BYTES) throw new Error("INVALID_IMAGE_SIZE");
    const detected = validateImageContent(bytes);
    if (message.extension !== detected.extension && !(message.extension === ".jpeg" && detected.extension === ".jpg"))
      throw new Error("INVALID_IMAGE_TYPE");
    const { sharp, processor, model, RawImage, initMs } = await load();
    let decoded;
    try {
      const image = sharp(bytes.subarray(0, detected.byteLength ?? bytes.length), { limitInputPixels: 16000000, failOn: "warning" });
      const metadata = await image.metadata();
      if (!metadata.width || !metadata.height || metadata.width > 12000 || metadata.height > 12000 ||
          metadata.width * metadata.height > 16000000 || (metadata.pages || 1) > 1) throw new Error("INVALID_IMAGE_TYPE");
      decoded = await image.rotate().removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
    } catch { throw new Error("INVALID_IMAGE_TYPE"); }
    const t = performance.now();
    const input = await processor(new RawImage(new Uint8ClampedArray(decoded.data), decoded.info.width, decoded.info.height, decoded.info.channels));
    const output = await model(input);
    const embedding = normalizeVector(output.image_embeds.data);
    peak = Math.max(peak, process.memoryUsage().rss);
    process.send?.({ id: message.id, embedding, metrics: { initMs, inferenceMs: performance.now() - t,
      elapsedMs: performance.now() - started, rssMiB: peak / 2 ** 20 } });
  } catch (error) {
    const code = ["INVALID_IMAGE_TYPE", "INVALID_IMAGE_SIZE"].includes(error.message) ? error.message : "VISUAL_SEARCH_UNAVAILABLE";
    process.send?.({ id: message.id, error: code });
  } finally { clearInterval(sample); busy = false; }
});
