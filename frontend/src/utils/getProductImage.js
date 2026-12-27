export const getProductImage = (product) => {
  return product?.images?.find((image) => image?.imageUrl)?.imageUrl || null;
};
