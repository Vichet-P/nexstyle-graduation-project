import { isStockQuantity } from "../../../utils/stockStatus.js";

const integer = new Intl.NumberFormat();
export const maxStock = 2147483647;
export const quantity = value => isStockQuantity(value) ? integer.format(value) : "Unavailable";
export const validStock = value => value.trim() !== "" && Number.isInteger(Number(value))
  && Number(value) >= 0 && Number(value) <= maxStock;
