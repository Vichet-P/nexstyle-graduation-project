import { useCallback, useMemo, useState } from "react";
import { toast } from "react-toastify";

import { wishlistApi } from "../api/wishlistApi";
import { WishlistContext } from "./WishlistContext";

export function WishlistProvider({ children }) {
  const [wishlistItems, setWishlistItems] = useState([]);
  const [loading, setLoading] = useState(false);

  const wishlistCount = wishlistItems.length;

  const wishlistProductIds = useMemo(() => {
    return wishlistItems.map((item) => item.productId || item.product?.id);
  }, [wishlistItems]);

  const isWishlisted = useCallback(
    (productId) => {
      return wishlistProductIds.includes(productId);
    },
    [wishlistProductIds],
  );

  const fetchWishlist = useCallback(async () => {
    setLoading(true);

    try {
      const data = await wishlistApi.getWishlist();
      const items = data.wishlist || [];

      setWishlistItems(items);
      return items;
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not load wishlist.");
      setWishlistItems([]);
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  const addToWishlist = useCallback(async (product) => {
    await wishlistApi.addToWishlist(product.id);

    setWishlistItems((current) => {
      const exists = current.some(
        (item) => Number(item.productId || item.product?.id) === Number(product.id),
      );

      if (exists) return current;

      return [
        ...current,
        {
          id: `local-${product.id}`,
          productId: product.id,
          product,
        },
      ];
    });
  }, []);

  const removeFromWishlist = useCallback(async (productId) => {
    await wishlistApi.removeFromWishlist(productId);

    setWishlistItems((current) =>
      current.filter(
        (item) =>
          Number(item.productId || item.product?.id) !== Number(productId),
      ),
    );
  }, []);

  const toggleWishlist = useCallback(
    async (product) => {
      const exists = isWishlisted(product.id);

      if (exists) {
        await removeFromWishlist(product.id);
        toast.success("Removed from wishlist.");
        return false;
      }

      await addToWishlist(product);
      toast.success("Added to wishlist.");
      return true;
    },
    [addToWishlist, removeFromWishlist, isWishlisted],
  );

  const value = useMemo(
    () => ({
      wishlistItems,
      wishlistCount,
      wishlistProductIds,
      loading,
      fetchWishlist,
      addToWishlist,
      removeFromWishlist,
      toggleWishlist,
      isWishlisted,
      setWishlistItems,
    }),
    [
      wishlistItems,
      wishlistCount,
      wishlistProductIds,
      loading,
      fetchWishlist,
      addToWishlist,
      removeFromWishlist,
      toggleWishlist,
      isWishlisted,
    ],
  );

  return (
    <WishlistContext.Provider value={value}>
      {children}
    </WishlistContext.Provider>
  );
}