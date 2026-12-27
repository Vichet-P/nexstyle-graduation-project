import { Prisma } from "@prisma/client";
import { withProductLock } from "./productColor.service.js";

const templates = {
  top: ["chestWidth", "length", "shoulderWidth", "sleeveLength"],
  trousers: ["waist", "hip", "inseam", "length"],
};
const invalid = message => Object.assign(new Error(message), { code: "INVALID_SIZE_GUIDE" });
const hasOnly = (value, keys) => value !== null && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).every(key => keys.includes(key));

function validateGuide(input, sizes) {
  if (!hasOnly(input, ["enabled", "template", "rows", "notes"]) ||
      typeof input.enabled !== "boolean" || typeof input.template !== "string" || !Object.hasOwn(templates, input.template) ||
      !Array.isArray(input.rows) || input.rows.length > sizes.size ||
      typeof input.notes !== "string" || input.notes.length > 600) {
    throw invalid("Choose a measurement template, use the product’s configured sizes, and keep notes within 600 characters.");
  }

  const fields = templates[input.template];
  const seen = new Set();
  const rows = input.rows.map(row => {
    if (!hasOnly(row, ["size", "measurements"]) || typeof row.size !== "string" || row.size.length > 191 ||
        !sizes.has(row.size) || seen.has(row.size)) {
      throw invalid("Use each configured product size at most once. Reload the product if its sizes changed.");
    }
    seen.add(row.size);
    if (!hasOnly(row.measurements, fields) || !Object.keys(row.measurements).length) {
      throw invalid("Enter at least one measurement for each row you save, using the selected template.");
    }
    for (const value of Object.values(row.measurements)) {
      if (typeof value !== "number" || !Number.isFinite(value) || value <= 0 || value > 300 ||
          Math.abs(value * 100 - Math.round(value * 100)) > 1e-8) {
        throw invalid("Enter measurements greater than 0 and up to 300 cm, with at most two decimal places.");
      }
    }
    return { size: row.size, measurements: row.measurements };
  });

  if (input.enabled && !rows.length) throw invalid("Enter at least one measurement before enabling the size guide.");
  return { enabled: input.enabled, template: input.template, rows, notes: input.notes.trim() };
}

export function saveProductSizeGuide(productId, input) {
  return withProductLock(productId, async tx => {
    const variants = await tx.productSize.findMany({ where: { productId }, select: { size: true } });
    const guide = input === null ? Prisma.DbNull : validateGuide(input, new Set(variants.map(row => row.size)));
    return tx.product.update({ where: { id: productId }, data: { sizeGuide: guide }, select: { sizeGuide: true } });
  });
}
