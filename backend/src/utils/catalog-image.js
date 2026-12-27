import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { MAX_IMAGE_BYTES } from "../config/visual-search.js";

import { uploadDirectory } from "../config/storage.js";

export const fingerprint = bytes => createHash("sha256").update(bytes).digest("hex");
export async function readCatalogImage(imageUrl, root = uploadDirectory("products")) {
  if (typeof imageUrl !== "string") throw new Error("UNSUPPORTED_CATALOG_IMAGE");
  let pathname = imageUrl;
  if (/^https?:\/\//i.test(imageUrl)) {
    const url = new URL(imageUrl);
    if (!["localhost", "127.0.0.1"].includes(url.hostname) || url.port !== "5000" ||
        url.username || url.password || url.search || url.hash) throw new Error("EXTERNAL_CATALOG_IMAGE");
    pathname = url.pathname;
  }
  const prefix = "/uploads/products/";
  if (!pathname.startsWith(prefix)) throw new Error("UNSUPPORTED_CATALOG_IMAGE");
  const name = decodeURIComponent(pathname.slice(prefix.length));
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*\.(jpg|jpeg|png|webp)$/i.test(name)) throw new Error("UNSAFE_IMAGE_PATH");
  const realRoot = await fs.realpath(root), realFile = await fs.realpath(path.join(realRoot, name));
  const relative = path.relative(realRoot, realFile);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("UNSAFE_IMAGE_PATH");
  const handle = await fs.open(realFile, "r");
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size < 12 || stat.size > MAX_IMAGE_BYTES) throw new Error("INVALID_IMAGE_SIZE");
    // Bounded read even if a local file grows between stat and read.
    const buffer = Buffer.alloc(MAX_IMAGE_BYTES + 1);
    let length = 0;
    while (length < buffer.length) {
      const result = await handle.read(buffer, length, buffer.length - length, null);
      if (!result.bytesRead) break;
      length += result.bytesRead;
    }
    if (length > MAX_IMAGE_BYTES) throw new Error("INVALID_IMAGE_SIZE");
    const bytes = buffer.subarray(0, length);
    return { bytes, fingerprint: fingerprint(bytes), extension: path.extname(name).toLowerCase() };
  } finally { await handle.close(); }
}
