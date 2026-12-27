import { useCallback, useMemo, useState } from "react";
import { toast } from "react-toastify";

import { cartApi } from "../api/cartApi";
import { CartContext } from "./CartContext";

const emptyCart = {
  items: [],
  subtotal: 0,
  totalItems: 0,
};

export function CartProvider({ children }) {
  const [cart, setCart] = useState(emptyCart);
  const [loading, setLoading] = useState(false);

  const setCartFromResponse = useCallback((data) => {
    setCart(data?.cart || emptyCart);
    return data?.cart || emptyCart;
  }, []);

  const fetchCart = useCallback(async () => {
    setLoading(true);

    try {
      const data = await cartApi.getCart();
      return setCartFromResponse(data);
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not load cart.");
      setCart(emptyCart);
      return emptyCart;
    } finally {
      setLoading(false);
    }
  }, [setCartFromResponse]);

  const addToCart = useCallback(
    async ({ productId, productSizeId, size, quantity }) => {
      try {
        await cartApi.addToCart({
          productId,
          ...(productSizeId == null ? { size } : { productSizeId }),
          quantity,
        });

        await fetchCart();
        toast.success("Added to cart.");
      } catch (error) {
        toast.error(error.response?.data?.message || "Could not add to cart.");
        throw error;
      }
    },
    [fetchCart],
  );

  const updateCartItem = useCallback(
    async (itemId, quantity) => {
      try {
        await cartApi.updateCartItem(itemId, quantity);
        await fetchCart();
      } catch (error) {
        toast.error(error.response?.data?.message || "Could not update cart.");
        throw error;
      }
    },
    [fetchCart],
  );

  const removeCartItem = useCallback(
    async (itemId) => {
      try {
        await cartApi.removeCartItem(itemId);
        await fetchCart();
        toast.success("Item removed.");
      } catch (error) {
        toast.error(error.response?.data?.message || "Could not remove item.");
        throw error;
      }
    },
    [fetchCart],
  );

  const clearCart = useCallback(async () => {
    try {
      await cartApi.clearCart();
      setCart(emptyCart);
      toast.success("Cart cleared.");
    } catch (error) {
      toast.error(error.response?.data?.message || "Could not clear cart.");
      throw error;
    }
  }, []);

  const resetCart = useCallback(() => {
    setCart(emptyCart);
  }, []);

  const value = useMemo(
    () => ({
      cart,
      loading,
      cartCount: Number(cart.totalItems || 0),
      fetchCart,
      addToCart,
      updateCartItem,
      removeCartItem,
      clearCart,
      resetCart,
      setCart,
      setCartFromResponse,
    }),
    [
      cart,
      loading,
      fetchCart,
      addToCart,
      updateCartItem,
      removeCartItem,
      clearCart,
      resetCart,
      setCartFromResponse,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}