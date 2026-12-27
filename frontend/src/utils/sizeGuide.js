import { compareSizes } from "./productSizes";

export const MAX_GUIDE_NOTES = 600;
export const GUIDE_TEMPLATES = {
  top: {
    label: "Tops and jackets",
    fields: [["chestWidth", "Chest width"], ["length", "Length"], ["shoulderWidth", "Shoulder width"], ["sleeveLength", "Sleeve length"]],
    instructions: "Lay the garment flat. Measure chest width across the garment just below the armholes, length from the high shoulder to the hem, shoulder width seam to seam, and sleeve length from shoulder seam to cuff.",
  },
  trousers: {
    label: "Trousers and jeans",
    fields: [["waist", "Waist"], ["hip", "Hip"], ["inseam", "Inseam"], ["length", "Garment length"]],
    instructions: "Lay the garment flat. Measure waist and hip straight across the waistband and widest hip area. Measure inseam from crotch seam to hem and garment length from the top of the waistband to the hem along the outside leg.",
  },
};

export function configuredGuideSizes(product) {
  return [...new Set((product.sizes ?? []).map(row => row.size))].map(size => ({ size })).sort(compareSizes).map(row => row.size);
}

export function isGuideMeasurement(value) {
  return Number.isFinite(value) && value > 0 && value <= 300 &&
    Math.abs(value * 100 - Math.round(value * 100)) <= 1e-8;
}

export function visibleSizeGuide(product) {
  const guide = product.sizeGuide;
  if (guide?.enabled !== true || typeof guide.template !== "string" || !Object.hasOwn(GUIDE_TEMPLATES, guide.template) ||
      !Array.isArray(guide.rows)) return null;
  const { fields } = GUIDE_TEMPLATES[guide.template];
  const rows = configuredGuideSizes(product).flatMap(size => {
    const stored = guide.rows.find(row => row?.size === size);
    const measurements = Object.fromEntries(fields.filter(([field]) => isGuideMeasurement(stored?.measurements?.[field]))
      .map(([field]) => [field, stored.measurements[field]]));
    return Object.keys(measurements).length ? [{ size, measurements }] : [];
  });
  return rows.length ? { ...guide, rows, fields: fields.filter(([field]) => rows.some(row => field in row.measurements)) } : null;
}
