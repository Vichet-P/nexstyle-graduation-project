import { createContext, useContext } from "react";

export const VisualSearchContext = createContext(null);
export const useVisualSearch = () => useContext(VisualSearchContext);
