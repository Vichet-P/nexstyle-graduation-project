import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FiArrowRight, FiHeart } from "react-icons/fi";

import AccountLayout from "../../components/account/AccountLayout";
import ProductCard from "../../components/product/ProductCard";
import { wishlistApi } from "../../api/wishlistApi";
import { useWishlist } from "../../hooks";

export default function Wishlist() {
  const { wishlistItems, setWishlistItems } = useWishlist();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let ignore = false;
    wishlistApi.getWishlist().then(data => {
      if (ignore) return;
      if (!Array.isArray(data.wishlist)) throw new Error("Invalid wishlist response");
      setWishlistItems(data.wishlist);
      setError("");
    }).catch(error => {
      if (!ignore) setError(error.response?.data?.message || "Your wishlist could not be loaded. Please try again.");
    }).finally(() => { if (!ignore) setLoading(false); });
    return () => { ignore = true; };
  }, [setWishlistItems, attempt]);

  const retry = () => {
    setLoading(true);
    setError("");
    setAttempt(value => value + 1);
  };
  const count = wishlistItems.length;
  const visibleItems = wishlistItems.filter(item => item.product);

  return (
    <AccountLayout section="My Wishlist">
      <section className="sf-wishlist" aria-labelledby="wishlist-heading">
        <header className="sf-wishlist-heading">
          <h2 id="wishlist-heading">My Wishlist</h2>
          <p>Your favorite pieces, saved for another look.</p>
        </header>
        <div className="sf-wishlist-toolbar">
          <p role="status" aria-live="polite" aria-atomic="true">
            {loading ? "Loading your saved pieces…" : error && !count ? "Wishlist unavailable" :
              `${error ? "Last loaded: " : ""}${count} saved ${count === 1 ? "item" : "items"}`}
          </p>
          {!loading && count > 0 && <Link to="/products" className="sf-text-link">Continue shopping<FiArrowRight aria-hidden="true" /></Link>}
        </div>

        {loading ? <div className="sf-wishlist-grid sf-wishlist-skeleton" aria-hidden="true">
          {Array.from({ length: 3 }, (_, index) => <div key={index}><div /><span /><span /></div>)}
        </div> : <>
          {error && <div className="sf-wishlist-error">
            <p role="alert">{error}{count > 0 && " Your last loaded items are shown below."}</p>
            <button type="button" className="sf-button sf-button--secondary" onClick={retry}>Try again</button>
          </div>}
          {count === 0 && !error ? <div className="sf-wishlist-empty">
            <FiHeart aria-hidden="true" />
            <h3>Your wishlist is empty.</h3>
            <p>Save pieces you love using the heart on a product. Find them here whenever you are ready.</p>
            <Link to="/products" className="sf-button">Continue shopping<FiArrowRight aria-hidden="true" /></Link>
          </div> : count > 0 && <>
            {visibleItems.length < count && <p className="sf-wishlist-unavailable" role="status">Some saved product details are unavailable. Please try again later.</p>}
            <div className="sf-wishlist-grid">
              {visibleItems.map(item => <div className="sf-wishlist-item" key={item.id || item.productId || item.product.id}>
                <ProductCard product={item.product} />
                {/* ProductCard prefers the brand label. Keep the actual category available too. */}
                {item.product.brand && item.product.category?.name && item.product.brand !== item.product.category.name &&
                  <p className="sf-wishlist-category">Category: {item.product.category.name}</p>}
              </div>)}
            </div>
          </>}
        </>}
      </section>
    </AccountLayout>
  );
}
