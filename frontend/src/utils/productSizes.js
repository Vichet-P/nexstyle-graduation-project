// Sort labels for display only; preserve the original size value in cart payloads.
const sizeCollator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const sizePosition = label => {
  const size = String(label).trim().toUpperCase();
  if (/^X*S$/.test(size)) return [0, 1 - (size.length - 1)];
  if (size === "M") return [0, 2];
  if (size === "L") return [0, 3];
  if (/^X+L$/.test(size)) return [0, 3 + size.length - 1];
  if (/^\d+XL$/.test(size)) return [0, 3 + Number(size.slice(0, -2))];
  if (/^\d+(\.\d+)?$/.test(size)) return [1, Number(size)];
  return [2, 0];
};
export const compareSizes = (left, right) => {
  const a = sizePosition(left.size), b = sizePosition(right.size);
  return a[0] - b[0] || a[1] - b[1] || sizeCollator.compare(String(left.size), String(right.size));
};
