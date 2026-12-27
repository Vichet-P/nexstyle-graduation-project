import fs from "node:fs";
import path from "node:path";
import { EMBEDDING_PIPELINE } from "../config/visual-search.js";

// Resolve manifests from the actual worker's dependency tree; no native imports at startup.
function packageVersion(require, name) {
  let directory = path.dirname(require.resolve(name));
  while (true) {
    const manifest = path.join(directory, "package.json");
    if (fs.existsSync(manifest)) {
      const metadata = JSON.parse(fs.readFileSync(manifest, "utf8"));
      if (metadata.name === name) return metadata.version;
    }
    const parent = path.dirname(directory);
    if (parent === directory) throw new Error("EMBEDDING_PIPELINE_MISMATCH");
    directory = parent;
  }
}
export function embeddingRuntimeVersions(require, transformerRequire, sharp) {
  if (require.resolve("sharp") !== transformerRequire.resolve("sharp")) throw new Error("EMBEDDING_PIPELINE_MISMATCH");
  return { transformers: packageVersion(require, "@huggingface/transformers"),
    onnxRuntimeNode: packageVersion(transformerRequire, "onnxruntime-node"),
    sharp: sharp.versions.sharp, libvips: sharp.versions.vips };
}
export function assertEmbeddingRuntime(actual) {
  if (Object.entries(EMBEDDING_PIPELINE).some(([key, version]) => actual?.[key] !== version))
    throw new Error("EMBEDDING_PIPELINE_MISMATCH");
}
