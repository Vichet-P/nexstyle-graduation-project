import {
  addToWishlistService,
  getWishlistService,
  removeFromWishlistService,
  checkWishlistService,
} from "../services/wishlist.service.js";

const parseProductId = (req) => Number(req.params.productId);

const ERROR_MAP = {
  PRODUCT_NOT_FOUND:  { status: 404, message: "Product not found" },
  ALREADY_IN_WISHLIST: { status: 409, message: "Product already in wishlist" },
  NOT_IN_WISHLIST:    { status: 404, message: "Product not found in wishlist" },
};

const handleError = (res, error) => {
  const mapped = ERROR_MAP[error.message];
  if (mapped) return res.status(mapped.status).json({ success: false, message: mapped.message });
  console.error(error);
  return res.status(500).json({ success: false, message: "Internal server error" });
};

export const addToWishlist = async (req, res) => {
  try {
    const wishlist = await addToWishlistService(req.user.id, parseProductId(req));
    res.status(201).json({ success: true, wishlist });
  } catch (error) {
    handleError(res, error);
  }
};

export const getWishlist = async (req, res) => {
  try {
    const wishlist = await getWishlistService(req.user.id);
    res.status(200).json({ success: true, wishlist });
  } catch (error) {
    handleError(res, error);
  }
};

export const removeFromWishlist = async (req, res) => {
  try {
    await removeFromWishlistService(req.user.id, parseProductId(req));
    res.status(200).json({ success: true, message: "Removed from wishlist" });
  } catch (error) {
    handleError(res, error);
  }
};

export const checkWishlist = async (req, res) => {
  try {
    const wishlisted = await checkWishlistService(req.user.id, parseProductId(req));
    res.status(200).json({ success: true, wishlisted });
  } catch (error) {
    handleError(res, error);
  }
};