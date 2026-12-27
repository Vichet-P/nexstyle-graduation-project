// All size writers acquire the parent lock before touching size rows.
export async function lockInventoryProduct(tx, productId) {
  const [product] = await tx.$queryRaw`SELECT id FROM Product WHERE id = ${productId} FOR UPDATE`;
  return Boolean(product);
}
