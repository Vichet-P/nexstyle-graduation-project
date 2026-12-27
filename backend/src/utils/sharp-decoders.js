// Sharp's documented native-loader allowlist supplements image-container validation.
// CLIP receives in-memory JPEG/PNG/WebP and raw RGB only; no file/URL decoder is needed.
export function restrictSharpDecoders(sharp) {
  sharp.block({ operation: ["VipsForeignLoad"] });
  sharp.unblock({ operation: [
    "VipsForeignLoadJpegBuffer",
    "VipsForeignLoadPngBuffer",
    "VipsForeignLoadWebpBuffer",
  ] });
  return sharp;
}
