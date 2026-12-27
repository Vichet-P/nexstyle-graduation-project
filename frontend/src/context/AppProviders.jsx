import { AuthProvider } from "./AuthProvider.jsx";
import { CartProvider } from "./CartProvider.jsx";
import { NotificationProvider } from "./NotificationProvider.jsx";
import { WishlistProvider } from "./WishlistProvider.jsx";
import { VisualSearchProvider } from "./VisualSearchProvider.jsx";

export function AppProviders({ children }) {
  return (
    <AuthProvider>
      <CartProvider>
        <WishlistProvider>
          <NotificationProvider>
            <VisualSearchProvider>{children}</VisualSearchProvider>
          </NotificationProvider>
        </WishlistProvider>
      </CartProvider>
    </AuthProvider>
  );
}
