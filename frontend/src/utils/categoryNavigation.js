import { parsePath } from "react-router-dom";

export const categoryProductsPath = id => "/products?category=" + encodeURIComponent(String(id));

export function categoryIdFromProductsPath(to) {
  if (!to) return null;
  const { pathname, search } = parsePath(to);
  if (pathname?.replace(/\/+$/, "") !== "/products") return null;
  return new URLSearchParams(search).get("category");
}
