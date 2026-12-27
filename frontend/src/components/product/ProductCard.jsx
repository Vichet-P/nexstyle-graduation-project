import { useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { FiHeart, FiImage, FiPlus, FiStar, FiX } from "react-icons/fi";

import { behaviorApi } from "../../api/behaviorApi";
import { productApi } from "../../api/productApi";
import { useAuth, useCart, useWishlist } from "../../hooks";
import { formatCurrency } from "../../utils/formatCurrency";
import { getProductImage } from "../../utils/getProductImage";
import { compareSizes } from "../../utils/productSizes";
import { cartVariantSelection, shoppingVariants, variantStock } from "../../utils/customerVariants";

const available = product => product?.isActive !== false && (Array.isArray(product?.sizes)
  ? product.sizes.some(variant => variantStock(variant.stock) > 0)
  : Number(product?.stock || 0) > 0);

const priceInfo = product => {
  const price = Number(product.price || 0);
  const sale = Number(product.salePrice || product.discountPrice || product.finalPrice || 0);
  const original = Number(product.originalPrice || product.compareAtPrice || 0);
  const display = sale > 0 ? sale : price;
  const compare = original > display ? original : sale > 0 && price > display ? price : 0;
  return { display, compare };
};

const ratingInfo = product => {
  const ratings = (Array.isArray(product.reviews) ? product.reviews : [])
    .map(review => Number(review.rating)).filter(value => Number.isFinite(value) && value >= 1 && value <= 5);
  const count = Number(product.reviewCount ?? product._count?.reviews ?? ratings.length);
  const average = Number(product.averageRating ?? (ratings.length ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length : 0));
  return Number.isInteger(count) && count > 0 && Number.isFinite(average) && average >= 1 && average <= 5
    ? { count, average } : null;
};

export default function ProductCard({ product }) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { addToCart } = useCart();
  const { toggleWishlist, isWishlisted } = useWishlist();
  const wishlisted = isWishlisted(product.id);
  const [failedImage, setFailedImage] = useState(null);
  const [previewRequested, setPreviewRequested] = useState(false);
  const [previewReady, setPreviewReady] = useState(null);
  const [previewFailed, setPreviewFailed] = useState(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [variantProduct, setVariantProduct] = useState(null);
  const [loadingSizes, setLoadingSizes] = useState(false);
  const [sizeError, setSizeError] = useState("");
  const [submittingCart, setSubmittingCart] = useState(false);
  const [submittingWishlist, setSubmittingWishlist] = useState(false);
  const [feedback, setFeedback] = useState(null);
  // Ref locks also block two clicks in the same render, before disabled state commits.
  const cartLock = useRef(false), wishlistLock = useRef(false), sizeLock = useRef(false);
  const mounted = useRef(true), quickButton = useRef(null), restoreFocus = useRef(false);
  const pickerId = useId();
  const cardRef = useRef(null), pickerRef = useRef(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  useEffect(() => {
    // Restore focus only after the closing render has re-enabled the trigger.
    if (!pickerOpen && !submittingCart && restoreFocus.current) {
      restoreFocus.current = false;
      quickButton.current?.focus({ preventScroll: true });
    }
  }, [pickerOpen, submittingCart]);
  useEffect(() => {
    if (!pickerOpen) return;
    const frame = requestAnimationFrame(() => pickerRef.current?.querySelector("button")?.focus({ preventScroll: true }));
    const dismiss = event => { if (!cardRef.current?.contains(event.target)) setPickerOpen(false); };
    document.addEventListener("pointerdown", dismiss);
    return () => { cancelAnimationFrame(frame); document.removeEventListener("pointerdown", dismiss); };
  }, [pickerOpen]);
  const currentProduct = variantProduct || product;
  const options = variantProduct ? shoppingVariants(variantProduct) : null;
  const colorChoiceRequired = Boolean(options?.colors.length);
  const sizes = options && !colorChoiceRequired ? [...options.sizeOnly].sort(compareSizes) : null;
  const inStock = product.isActive !== false && currentProduct.isActive !== false &&
    (options?.inStock ?? available(currentProduct));
  const productImage = getProductImage(product);
  const secondImage = product.images?.find(image => image?.imageUrl && image.imageUrl !== productImage)?.imageUrl;
  const { display, compare } = priceInfo(product);
  const rating = ratingInfo(product);
  const label = product.brand || product.category?.name;
  const unavailableLabel = product.isActive === false || currentProduct.isActive === false ? "Unavailable" : "Sold out";

  const requestPreview = () => {
    if (secondImage && window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 768px) and (prefers-reduced-motion: no-preference)").matches) {
      setPreviewRequested(true);
    }
  };

  const closePicker = () => {
    restoreFocus.current = true;
    setPickerOpen(false);
  };

  const loadSizes = async () => {
    if (sizeLock.current) return;
    sizeLock.current = true;
    setLoadingSizes(true);
    setSizeError("");
    try {
      // Catalog lists omit sizes. Fetch only after an explicit quick-add action.
      const data = await productApi.getProductById(product.id);
      const detail = data.product || data;
      if (Number(detail.id) !== Number(product.id) || !Array.isArray(detail.sizes)) throw new Error("INCOMPLETE_VARIANTS");
      if (mounted.current) setVariantProduct(detail);
    } catch {
      if (mounted.current) setSizeError("Sizes could not load. Try again or view the product.");
    } finally {
      sizeLock.current = false;
      if (mounted.current) setLoadingSizes(false);
    }
  };

  const openPicker = () => {
    if (!inStock || cartLock.current) return;
    if (colorChoiceRequired) { navigate(`/products/${product.id}`); return; }
    if (!isAuthenticated) { navigate("/login"); return; }
    setPickerOpen(true);
    setFeedback(null);
    if (!variantProduct) loadSizes();
  };

  const handleWishlist = async () => {
    if (wishlistLock.current) return;
    if (!isAuthenticated) { navigate("/login"); return; }
    wishlistLock.current = true;
    setSubmittingWishlist(true);
    try {
      const added = await toggleWishlist(product);
      if (added) behaviorApi.trackBehavior({ productId: product.id, actionType: "WISHLIST" }).catch(() => {});
      if (mounted.current) setFeedback({ text: added ? "Saved to your wishlist." : "Removed from your wishlist." });
    } catch (error) {
      if (mounted.current) setFeedback({ error: true, text: error.response?.data?.message || "Wishlist could not update. Please try again." });
    } finally {
      wishlistLock.current = false;
      if (mounted.current) setSubmittingWishlist(false);
    }
  };

  const handleAddToCart = async variant => {
    if (cartLock.current) return;
    if (!isAuthenticated) { navigate("/login"); return; }
    if (!inStock || !sizes?.includes(variant) || !(variantStock(variant.stock) > 0)) return;
    const selection = cartVariantSelection(variantProduct, variant);
    if (!selection) return;
    cartLock.current = true;
    setSubmittingCart(true);
    setFeedback(null);
    try {
      await addToCart({ productId: product.id, ...selection, quantity: 1 });
      behaviorApi.trackBehavior({ productId: product.id, actionType: "CART" }).catch(() => {});
      if (mounted.current) { setFeedback({ text: "Size " + variant.size + " added to your bag." }); closePicker(); }
    } catch (error) {
      // CartProvider supplies the existing toast; retain actionable inline feedback too.
      if (mounted.current) setFeedback({ error: true, text: error.response?.data?.message || "Could not add this size. Please try again." });
    } finally {
      cartLock.current = false;
      if (mounted.current) setSubmittingCart(false);
    }
  };

  return (
    <article ref={cardRef} className="sf-product-card" aria-label={product.name}
      onKeyDown={event => { if (pickerOpen && event.key === "Escape") { event.stopPropagation(); closePicker(); } }}>
      <div className="sf-product-media" onPointerEnter={requestPreview}>
        <Link to={`/products/${product.id}`} className="sf-product-image-link" aria-label={"View " + product.name}>
          {productImage && failedImage !== productImage ? <img src={productImage} alt={product.name} loading="lazy"
            onError={() => setFailedImage(productImage)} className="sf-product-image" /> :
            <span className="sf-product-fallback"><FiImage aria-hidden="true" /><span>Photo unavailable</span></span>}
          {previewRequested && secondImage && previewFailed !== secondImage && <img src={secondImage} alt="" aria-hidden="true"
            onLoad={() => setPreviewReady(secondImage)} onError={() => setPreviewFailed(secondImage)}
            className={"sf-product-image sf-product-secondary" + (previewReady === secondImage ? " is-ready" : "")} />}
        </Link>
        {(!inStock || compare > display || product.isFeatured) && <span className="sf-product-badge">
          {!inStock ? unavailableLabel : compare > display ? "Sale" : "Featured"}
        </span>}
        <button type="button" onClick={handleWishlist} disabled={submittingWishlist} className="sf-product-heart"
          aria-pressed={wishlisted} aria-label={(wishlisted ? "Remove " : "Save ") + product.name + (wishlisted ? " from wishlist" : " to wishlist")}
          aria-busy={submittingWishlist}>
          <FiHeart aria-hidden="true" fill={wishlisted ? "currentColor" : "none"} />
        </button>
        <button ref={quickButton} type="button" className="sf-product-quick" onClick={pickerOpen ? closePicker : openPicker}
          disabled={!inStock || submittingCart} aria-expanded={pickerOpen} aria-controls={pickerId}
          aria-label={(inStock ? "Quick add " : unavailableLabel + ": ") + product.name}>
          {inStock && <FiPlus aria-hidden="true" />}<span>{!inStock ? unavailableLabel : pickerOpen ? (colorChoiceRequired ? "Close options" : "Close sizes") : "Quick add"}</span>
        </button>
      {pickerOpen && <div ref={pickerRef} id={pickerId} className="sf-product-picker" role="group"
        aria-label={(colorChoiceRequired ? "Choose color and size for " : "Choose a size for ") + product.name}
        onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== quickButton.current) setPickerOpen(false); }}
        onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); closePicker(); } }}>
        <div className="sf-product-picker-heading"><p>{colorChoiceRequired ? product.name : "Choose a size"}</p><button type="button" onClick={closePicker} aria-label="Close size selection"><FiX aria-hidden="true" /></button></div>
        {loadingSizes ? <p role="status">Loading sizes…</p> : sizeError ? <div role="alert"><p>{sizeError}</p><button type="button" className="sf-product-retry" onClick={loadSizes}>Try again</button></div> :
          colorChoiceRequired ? null :
          sizes?.length ? <div className="sf-product-sizes">
            {sizes.map(item => <button key={item.id ?? item.size} type="button" disabled={!inStock || !(variantStock(item.stock) > 0) || !cartVariantSelection(variantProduct, item) || submittingCart}
              aria-label={"Size " + item.size + (Number(item.stock) > 0 && inStock ? ", add to bag" : ", unavailable")}
              onClick={() => handleAddToCart(item)}>{item.size}</button>)}
          </div> : <p role="status">No available sizes.</p>}
        {submittingCart && <p role="status">Adding to your bag…</p>}
        <p className="sf-product-feedback" role={feedback?.error ? "alert" : "status"}>{feedback?.text}</p>
        <Link to={`/products/${product.id}`} className="sf-product-details-link">{colorChoiceRequired && inStock ? "Choose color and size" : "View product details"}</Link>
      </div>}
      </div>
      <div className="sf-product-info">
        <p className="sf-product-label">{label || "\u00a0"}</p>
        <Link to={`/products/${product.id}`} className="sf-product-name"><h3>{product.name}</h3></Link>
        <div className="sf-product-price"><span><span className="sr-only">{compare > display ? "Sale price: " : "Price: "}</span>{formatCurrency(display)}</span>
          {compare > display && <del><span className="sr-only">Original price: </span>{formatCurrency(compare)}</del>}
        </div>
        <div className="sf-product-rating">
          {rating && <span aria-label={rating.average.toFixed(1) + " out of 5 stars, " + rating.count + " reviews"}>
            <FiStar aria-hidden="true" />{rating.average.toFixed(1)} <span>({rating.count})</span>
          </span>}
        </div>
        <p className="sf-product-feedback" role={!pickerOpen && feedback?.error ? "alert" : "status"}>{!pickerOpen && feedback?.text}</p>
      </div>
    </article>
  );
}
