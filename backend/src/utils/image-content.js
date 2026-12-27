import { inflateSync } from "node:zlib";

const invalid = () => { throw new Error("INVALID_IMAGE_TYPE"); };
const dimensions = (width, height) => {
  if (!width || !height || width > 12000 || height > 12000 || width * height > 16000000) invalid();
};
const crc32 = buffer => {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

// Bounded container/content validation, not an antivirus or full raster re-encoder.
export const validateImageContent = buffer => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12 || buffer.length > 5 * 1024 * 1024) invalid();
  if (buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) {
    let offset = 8, header = false, ended = false, width, height, depth, channels, interlaced;
    const compressed = [];
    while (offset + 12 <= buffer.length) {
      const length = buffer.readUInt32BE(offset), end = offset + 12 + length;
      if (end > buffer.length) invalid();
      const type = buffer.toString("ascii", offset + 4, offset + 8);
      const data = buffer.subarray(offset + 8, end - 4);
      if (crc32(buffer.subarray(offset + 4, end - 4)) !== buffer.readUInt32BE(end - 4)) invalid();
      if (!header && type !== "IHDR") invalid();
      if (type === "IHDR") {
        if (header || length !== 13) invalid();
        dimensions(data.readUInt32BE(0), data.readUInt32BE(4));
        const depths = { 0: [1,2,4,8,16], 2: [8,16], 3: [1,2,4,8], 4: [8,16], 6: [8,16] };
        if (!depths[data[9]]?.includes(data[8]) || data[10] || data[11] || data[12] > 1) invalid();
        width = data.readUInt32BE(0); height = data.readUInt32BE(4); depth = data[8];
        channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[data[9]]; interlaced = data[12];
        header = true;
      } else if (type === "IDAT") compressed.push(data);
      else if (type === "IEND") { if (length || !compressed.length || end !== buffer.length) invalid(); ended = true; break; }
      offset = end;
    }
    if (!ended) invalid();
    try {
      const pixels = inflateSync(Buffer.concat(compressed), { maxOutputLength: 64 * 1024 * 1024 });
      const passes = interlaced ? [[0,0,8,8],[4,0,8,8],[0,4,4,8],[2,0,4,4],[0,2,2,4],[1,0,2,2],[0,1,1,2]] : [[0,0,1,1]];
      let position = 0;
      for (const [x,y,dx,dy] of passes) {
        const columns = Math.max(0, Math.ceil((width-x)/dx)), rows = Math.max(0, Math.ceil((height-y)/dy));
        if (!columns || !rows) continue;
        const stride = Math.ceil(columns * channels * depth / 8) + 1;
        for (let row = 0; row < rows; row++) {
          if (position + stride > pixels.length || pixels[position] > 4) invalid();
          position += stride;
        }
      }
      if (position !== pixels.length) invalid();
    }
    catch { invalid(); }
    return { extension: ".png", mime: "image/png" };
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2, frame = false, scan = false;
    while (offset < buffer.length) {
      if (buffer[offset++] !== 0xff) invalid();
      while (buffer[offset] === 0xff) offset++;
      const marker = buffer[offset++];
      if (marker === 0xd9) {
        if (!frame || !scan) invalid();
        // Some cameras append preview images after EOI. Store only the complete
        // primary JPEG, discarding all trailing bytes (including polyglot content).
        return { extension: ".jpg", mime: "image/jpeg", byteLength: offset };
      }
      if (offset + 2 > buffer.length) invalid();
      const length = buffer.readUInt16BE(offset);
      if (length < 2 || offset + length > buffer.length) invalid();
      if ([0xc0, 0xc1, 0xc2].includes(marker)) {
        if (length < 8) invalid();
        dimensions(buffer.readUInt16BE(offset + 5), buffer.readUInt16BE(offset + 3));
        frame = true;
      }
      offset += length;
      if (marker === 0xda) {
        if (!frame) invalid();
        scan = true;
        while (offset < buffer.length) {
          if (buffer[offset] !== 0xff) { offset++; continue; }
          const next = buffer[offset + 1];
          if (next === 0 || (next >= 0xd0 && next <= 0xd7)) { offset += 2; continue; }
          break;
        }
      }
    }
    invalid();
  }
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") {
    if (buffer.readUInt32LE(4) + 8 !== buffer.length) invalid();
    let offset = 12, image = false;
    while (offset + 8 <= buffer.length) {
      const type = buffer.toString("ascii", offset, offset + 4), size = buffer.readUInt32LE(offset + 4);
      const data = buffer.subarray(offset + 8, offset + 8 + size);
      if (offset + 8 + size > buffer.length) invalid();
      if (type === "VP8 ") {
        if (size < 10 || !data.subarray(3, 6).equals(Buffer.from([0x9d, 1, 0x2a])) || (data[0] & 1)) invalid();
        dimensions(data.readUInt16LE(6) & 0x3fff, data.readUInt16LE(8) & 0x3fff); image = true;
      } else if (type === "VP8L") {
        if (size < 6 || data[0] !== 0x2f || (data[4] & 0xe0)) invalid();
        const bits = data.readUInt32LE(1);
        dimensions((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1); image = true;
      } else if (type === "VP8X") {
        if (size !== 10) invalid();
        dimensions(data.readUIntLE(4, 3) + 1, data.readUIntLE(7, 3) + 1);
        // Animated containers need a full frame decoder; fail closed.
        if (data[0] & 2) invalid();
      } else if (!["ALPH", "ICCP", "EXIF", "XMP "].includes(type)) invalid();
      offset += 8 + size + (size & 1);
    }
    if (!image || offset !== buffer.length) invalid();
    return { extension: ".webp", mime: "image/webp" };
  }
  invalid();
};
