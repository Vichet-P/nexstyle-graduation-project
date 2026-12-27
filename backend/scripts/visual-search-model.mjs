import fs from "node:fs/promises";
import path from "node:path";
import { createReadStream, createWriteStream } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { MODEL, MODEL_DIR, MODEL_FILES } from "../src/config/visual-search.js";

async function hash(file) {
  const digest = createHash("sha256");
  for await (const chunk of createReadStream(file)) digest.update(chunk);
  return digest.digest("hex");
}
for (const [name, expected] of Object.entries(MODEL_FILES)) {
  const target = path.join(MODEL_DIR, name);
  if (await hash(target).then(value => value === expected, () => false)) { console.log("Verified cached " + name); continue; }
  await fs.mkdir(path.dirname(target), { recursive: true });
  const temporary = target + "." + randomUUID() + ".tmp";
  try {
    const response = await fetch("https://huggingface.co/" + MODEL.id + "/resolve/" + MODEL.revision + "/" + name,
      { signal: AbortSignal.timeout(180000) });
    if (!response.ok) throw new Error("MODEL_DOWNLOAD_FAILED");
    await pipeline(Readable.fromWeb(response.body), createWriteStream(temporary, { flags: "wx" }));
    if (await hash(temporary) !== expected) throw new Error("MODEL_CHECKSUM_MISMATCH");
    await fs.rename(temporary, target);
    console.log("Downloaded and verified " + name);
  } catch (error) { await fs.unlink(temporary).catch(() => {}); throw error; }
}
console.log(JSON.stringify({ model: MODEL, directory: MODEL_DIR }));
