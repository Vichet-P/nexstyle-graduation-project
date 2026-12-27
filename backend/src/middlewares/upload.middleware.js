import fs from "node:fs/promises";
import { randomUUID } from "node:crypto";
import multer from "multer";
import path from "node:path";
import { validateImageContent } from "../utils/image-content.js";

const folders = new Set(["profiles", "products", "categories", "homepage"]);
const extensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 10, fields: 10, fieldSize: 64 * 1024, parts: 20 },
  fileFilter: (req, file, done) => {
    if (!folders.has(req.params.folder)) return done(new Error("INVALID_UPLOAD_FOLDER"));
    if (!extensions.has(path.extname(file.originalname).toLowerCase()) ||
        /[:\x00]/.test(file.originalname)) return done(new Error("INVALID_IMAGE_TYPE"));
    done(null, true);
  },
});
let active = 0;
const handle = middleware => (req, res, next) => {
  if (!folders.has(req.params.folder)) return next(new Error("INVALID_UPLOAD_FOLDER"));
  if (active >= 4) return res.status(503).json({ success: false, message: "Uploads busy. Please retry." });
  active++;
  middleware(req, res, error => {
    if (error) { active--; return next(error); }
    const created = [];
    const save = async () => {
      const files = req.file ? [req.file] : req.files || [];
      // Validate the entire batch before creating any file.
      const checked = files.map(file => {
        const detected = validateImageContent(file.buffer);
        const extension = path.extname(file.originalname).toLowerCase();
        if (extension !== detected.extension && !(extension === ".jpeg" && detected.extension === ".jpg"))
          throw new Error("INVALID_IMAGE_TYPE");
        return { file, detected };
      });
      if (!checked.length) return;
      const directory = req.app.locals.uploadDirectory(req.params.folder);
      await fs.mkdir(directory, { recursive: true });
      for (const { file, detected } of checked) {
        const filename = randomUUID() + detected.extension, target = path.join(directory, filename);
        const handle = await fs.open(target, "wx");
        created.push(target);
        try { await handle.writeFile(file.buffer.subarray(0, detected.byteLength ?? file.buffer.length)); } finally { await handle.close(); }
        file.filename = filename; file.path = target; file.mimetype = detected.mime;
        delete file.buffer;
      }
    };
    save().then(() => { active--; next(); }, async failure => {
      // Only files exclusively created by this request can be removed.
      await Promise.all(created.map(file => fs.unlink(file).catch(() => {})));
      active--; next(failure);
    });
  });
};
export const uploadImage = {
  single: field => handle(parser.single(field)),
  array: (field, count) => handle(parser.array(field, count)),
};
