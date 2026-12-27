import { BUSINESS_TIME_ZONE } from "../../utils/businessTime";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { FiChevronDown, FiChevronLeft, FiChevronRight, FiHeart, FiImage, FiMinus, FiPlus, FiShoppingBag, FiStar } from "react-icons/fi";
import ProductCard from "../../components/product/ProductCard";
import SizeGuideDialog from "../../components/product/SizeGuideDialog";
import { behaviorApi } from "../../api/behaviorApi";
import { productApi } from "../../api/productApi";
import { recommendationApi } from "../../api/recommendationApi";
import { reviewApi } from "../../api/reviewApi";
import { useAuth, useCart, useWishlist } from "../../hooks";
import { formatCurrency } from "../../utils/formatCurrency";
import { compareSizes } from "../../utils/productSizes";
import { COLOR_HEX } from "../../utils/productVariants";
import { cartVariantSelection, productPhotos, shoppingVariants, variantStock } from "../../utils/customerVariants";

const getPriceInfo = (product) => {
  const price = Number(product?.price || 0);

  const salePrice = Number(
    product?.salePrice || product?.discountPrice || product?.finalPrice || 0,
  );

  const originalPrice = Number(
    product?.originalPrice || product?.compareAtPrice || 0,
  );

  const displayPrice = salePrice > 0 ? salePrice : price;

  const comparePrice =
    originalPrice > displayPrice ? originalPrice : salePrice > 0 ? price : 0;

  const discountPercent =
    Number(product?.discountPercent || product?.discountPercentage || 0) ||
    (comparePrice > displayPrice
      ? Math.round(((comparePrice - displayPrice) / comparePrice) * 100)
      : 0);

  return {
    displayPrice,
    comparePrice,
    discountPercent,
    hasDiscount: discountPercent > 0,
  };
};


const errorMessage = (error, fallback) => error.response?.data?.message
  || Object.values(error.response?.data?.errors || {}).join(" ") || fallback;
const formatDate = value => value && Number.isFinite(new Date(value).getTime())
  ? new Intl.DateTimeFormat("vi-VN", { timeZone: BUSINESS_TIME_ZONE, dateStyle: "medium" }).format(new Date(value)) : "";
function Stars({ value }) {
  return <span className="sf-detail-stars" aria-label={`${Number(value).toFixed(1)} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map(star => <FiStar key={star} aria-hidden="true" className={star <= Math.round(value) ? "is-filled" : ""} />)}
  </span>;
}
function Feedback({ feedback }) {
  return feedback ? <p className="sf-detail-feedback" role={feedback.error ? "alert" : "status"}>{feedback.message}</p> : null;
}
function ProductGallery({ product, colorId }) {
  const images = productPhotos(product, colorId);
  const [selected, setSelected] = useState(0), [failed, setFailed] = useState([]);
  const markFailed = image => setFailed(current => current.includes(image) ? current : [...current, image]);
  const current = images[selected];
  return <section className="sf-detail-gallery" aria-label="Product gallery">
    <div className="sf-detail-photo">
      {current && !failed.includes(current)
        ? <img key={current} src={current} alt={`${product.name} — image ${selected + 1}`} onError={() => markFailed(current)} />
        : <div className="sf-detail-image-fallback" role="status"><FiImage aria-hidden="true" /><p>Image unavailable</p><span>{product.name}</span></div>}
      {images.length > 1 && <>
        <button className="sf-detail-photo-prev" type="button" aria-label="Previous image" onClick={() => setSelected(index => (index - 1 + images.length) % images.length)}><FiChevronLeft aria-hidden="true" /></button>
        <button className="sf-detail-photo-next" type="button" aria-label="Next image" onClick={() => setSelected(index => (index + 1) % images.length)}><FiChevronRight aria-hidden="true" /></button>
        <span className="sf-detail-image-count" aria-live="polite">{selected + 1} / {images.length}</span>
      </>}
    </div>
    {images.length > 1 && <div className="sf-detail-thumbnails" role="group" aria-label="Product photographs">
      {images.map((image, index) => <button key={`${image}-${index}`} type="button" aria-label={`View image ${index + 1}`} aria-pressed={selected === index} onClick={() => setSelected(index)}>
        {!failed.includes(image) ? <img src={image} alt="" loading="lazy" onError={() => markFailed(image)} /> : <FiImage aria-hidden="true" />}
      </button>)}
    </div>}
  </section>;
}
function RelatedProducts({ product }) {
  const [result, setResult] = useState({ status: "loading", products: [] }), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let ignore = false;
    recommendationApi.getRelatedProducts(product.id, { limit: 4 }).then(data => {
      if (!ignore) setResult({ status: "ready", products: (data.products || []).filter(item => Number(item.id) !== Number(product.id)).slice(0, 4) });
    }).catch(() => { if (!ignore) setResult({ status: "error", products: [] }); });
    return () => { ignore = true; };
  }, [product.id, attempt]);
  if (result.status === "ready" && !result.products.length) return null;
  return <section className="sf-detail-section sf-detail-related" aria-labelledby="related-heading">
    <div className="sf-detail-section-heading"><h2 id="related-heading">You may also like</h2>
      <Link className="sf-text-link" to={product.categoryId ? `/products?category=${product.categoryId}` : "/products"}>Explore the collection</Link></div>
    {result.status === "loading" ? <p role="status">Finding related pieces…</p> : result.status === "error"
      ? <div role="status"><p>Related products could not load.</p><button className="sf-text-link" onClick={() => { setResult({ status: "loading", products: [] }); setAttempt(value => value + 1); }}>Try related products again</button></div>
      : <div className="sf-detail-related-grid">{result.products.map(item => <ProductCard key={item.id} product={item} />)}</div>}
  </section>;
}
function ProductView({ product }) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth(), { addToCart } = useCart(), { toggleWishlist, isWishlisted } = useWishlist();
  const { colors, sizeOnly, sizeOnlyInStock } = shoppingVariants(product);
  const [selectedColor, setSelectedColor] = useState(undefined);
  const visibleSizes = !colors.length || (selectedColor === null && sizeOnlyInStock)
    ? sizeOnly : colors.find(color => color.id === selectedColor)?.sizes ?? [];
  const sizes = [...visibleSizes].sort(compareSizes);
  const [selectedVariant, setSelectedVariant] = useState(() => colors.length ? null :
    sizeOnly.find(variant => variantStock(variant.stock) > 0 && cartVariantSelection(product, variant)));
  const [quantity, setQuantity] = useState(1);
  const [cartPending, setCartPending] = useState(false), [wishlistPending, setWishlistPending] = useState(false);
  const [cartFeedback, setCartFeedback] = useState(null), [wishlistFeedback, setWishlistFeedback] = useState(null);
  const [reviews, setReviews] = useState({ status: "loading", reviews: [], averageRating: 0, reviewCount: 0 });
  const [reviewAttempt, setReviewAttempt] = useState(0), [reviewForm, setReviewForm] = useState({ rating: 5, comment: "" });
  const [reviewPending, setReviewPending] = useState(false), [reviewFeedback, setReviewFeedback] = useState(null);
  const locks = useRef({ cart: false, wishlist: false, review: false }), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    let ignore = false;
    reviewApi.getProductReviews(product.id, { page: 1, limit: 5 }).then(data => {
      if (!ignore) setReviews({ status: "ready", reviews: data.reviews || [], averageRating: Number(data.averageRating || 0), reviewCount: Number(data.reviewCount || 0) });
    }).catch(() => { if (!ignore) setReviews(current => ({ ...current, status: "error" })); });
    return () => { ignore = true; };
  }, [product.id, reviewAttempt]);
  const refreshReviews = () => { setReviews(current => ({ ...current, status: "loading" })); setReviewAttempt(value => value + 1); };
  const selection = sizes.includes(selectedVariant) ? cartVariantSelection(product, selectedVariant) : null;
  const selectedSize = selection ? selectedVariant.size : null;
  const selectedStock = selection ? variantStock(selectedVariant.stock) : null;
  const available = product.isActive !== false && sizes.some(variant => variantStock(variant.stock) > 0);
  const canPurchase = available && selectedStock > 0 && quantity >= 1 && quantity <= selectedStock;
  const wishlisted = isWishlisted(product.id), { displayPrice, comparePrice } = getPriceInfo(product);
  const hasRating = reviews.status === "ready" && reviews.reviewCount > 0;
  const selectColor = colorId => {
    if (locks.current.cart || selectedColor === colorId) return;
    setSelectedColor(colorId);
    setSelectedVariant(null);
    setQuantity(1);
    setCartFeedback(null);
  };
  const selectSize = variant => {
    if (locks.current.cart || !(variantStock(variant.stock) > 0)) return;
    setSelectedVariant(variant);
    setQuantity(current => Math.min(current, variant.stock));
    setCartFeedback(null);
  };
  const handleCart = async () => {
    if (locks.current.cart) return;
    if (!isAuthenticated) { navigate("/login"); return; }
    if (!canPurchase) { setCartFeedback({ error: true, message: "Please choose an available size and quantity." }); return; }
    locks.current.cart = true; setCartPending(true); setCartFeedback(null);
    try {
      await addToCart({ productId: product.id, ...selection, quantity });
      behaviorApi.trackBehavior({ productId: product.id, actionType: "CART" }).catch(() => {});
      if (mounted.current) setCartFeedback({ message: `Added to your bag — size ${selectedSize}, quantity ${quantity}.` });
    } catch (error) {
      if (mounted.current) setCartFeedback({ error: true, message: errorMessage(error, "Could not add this item. Please try again.") });
    } finally { locks.current.cart = false; if (mounted.current) setCartPending(false); }
  };
  const handleWishlist = async () => {
    if (locks.current.wishlist) return;
    if (!isAuthenticated) { navigate("/login"); return; }
    locks.current.wishlist = true; setWishlistPending(true); setWishlistFeedback(null);
    try {
      const added = await toggleWishlist(product);
      if (added) behaviorApi.trackBehavior({ productId: product.id, actionType: "WISHLIST" }).catch(() => {});
      if (mounted.current) setWishlistFeedback({ message: added ? "Saved to your wishlist." : "Removed from your wishlist." });
    } catch (error) {
      if (mounted.current) setWishlistFeedback({ error: true, message: errorMessage(error, "Could not update your wishlist. Please try again.") });
    } finally { locks.current.wishlist = false; if (mounted.current) setWishlistPending(false); }
  };
  const handleReview = async event => {
    event.preventDefault();
    if (locks.current.review) return;
    if (!isAuthenticated) { navigate("/login"); return; }
    if (!Number.isInteger(reviewForm.rating) || reviewForm.rating < 1 || reviewForm.rating > 5 || reviewForm.comment.trim().length > 500) {
      setReviewFeedback({ error: true, message: "Choose 1–5 stars and keep your comment within 500 characters." }); return;
    }
    locks.current.review = true; setReviewPending(true); setReviewFeedback(null);
    try {
      await reviewApi.createReview({ productId: product.id, rating: reviewForm.rating, comment: reviewForm.comment.trim() });
      if (mounted.current) {
        setReviewForm({ rating: 5, comment: "" }); setReviewFeedback({ message: "Thank you. Your review was submitted." });
        // Use authoritative aggregates, not an average calculated from a rounded prior rating.
        refreshReviews();
      }
    } catch (error) {
      if (mounted.current) setReviewFeedback({ error: true, message: errorMessage(error, "Could not submit your review. Please try again.") });
    } finally { locks.current.review = false; if (mounted.current) setReviewPending(false); }
  };
  return <div className="sf-detail"><div className="sf-container">
    <div className="sf-detail-layout">
      <ProductGallery key={selectedColor ?? (selectedColor === null ? "shared" : "all")} product={product} colorId={selectedColor} />
      <div className="sf-detail-info">
        <nav aria-label="Breadcrumb" className="sf-detail-breadcrumb"><Link to="/">Home</Link><FiChevronRight aria-hidden="true" /><Link to="/products">All products</Link>
          {product.category?.name && <><FiChevronRight aria-hidden="true" /><Link to={`/products?category=${product.categoryId || product.category.id}`}>{product.category.name}</Link></>}</nav>
        {(product.brand || product.category?.name) && <p className="sf-eyebrow">{product.brand || product.category.name}</p>}
        <h1>{product.name}</h1>
        <div className="sf-detail-price"><span>{formatCurrency(displayPrice)}</span>{comparePrice > displayPrice && <><del>{formatCurrency(comparePrice)}</del><span className="sf-detail-sale">Sale</span></>}</div>
        {hasRating ? <a className="sf-detail-rating-link" href="#customer-reviews"><Stars value={reviews.averageRating} /><span>{reviews.averageRating.toFixed(1)} · {reviews.reviewCount} review{reviews.reviewCount === 1 ? "" : "s"}</span></a>
          : <a className="sf-detail-rating-link" href="#customer-reviews">{reviews.status === "loading" ? "Loading reviews…" : reviews.status === "error" ? "Reviews unavailable" : "No reviews yet"}</a>}
        <div className="sf-detail-variants">
          {colors.length > 0 && <fieldset className="sf-detail-colors">
            <legend>Color</legend>
            <div className="sf-detail-sizes">
              {colors.map(color => <button type="button" key={color.id} aria-pressed={selectedColor === color.id}
                disabled={cartPending} onClick={() => selectColor(color.id)}>
                {COLOR_HEX.test(color.hex) && <span className="sf-detail-swatch" style={{ backgroundColor: color.hex }} aria-hidden="true" />}
                {color.name}{!color.inStock && <small> · Sold out</small>}
              </button>)}
              {sizeOnlyInStock && <button type="button" aria-pressed={selectedColor === null}
                disabled={cartPending} onClick={() => selectColor(null)}>No color specified</button>}
            </div>
          </fieldset>}
          {colors.length > 0 && selectedColor === null && sizeOnlyInStock &&
            <p className="sf-detail-availability">The color for these units isn’t specified.</p>}
          <div className="sf-detail-size-picker"><fieldset><legend>Size{selectedSize && <span> — {selectedSize}</span>}</legend>
            {sizes.length ? <div className="sf-detail-sizes">{sizes.map(size => <button key={size.id || size.size} type="button" aria-label={`Size ${size.size}`} aria-pressed={size === selectedVariant}
              disabled={!(variantStock(size.stock) > 0) || !cartVariantSelection(product, size) || product.isActive === false || cartPending} onClick={() => selectSize(size)}>{size.size}</button>)}</div>
              : <p>{colors.length && selectedColor === undefined ? "Choose a color to see its sizes." : "No size options are currently available."}</p>}
          </fieldset>
          <SizeGuideDialog product={product} />
          </div>
          <p className="sf-detail-availability">{product.isActive === false ? "Currently unavailable" : !sizes.length ? "" : !available ? "Sold out" : selectedStock > 0 ? `${selectedStock} available in size ${selectedSize}` : "Choose an available size"}</p>
        </div>
        <div className="sf-detail-quantity"><span id="quantity-label">Quantity</span><div role="group" aria-labelledby="quantity-label">
          <button type="button" aria-label="Decrease quantity" disabled={quantity <= 1 || !available || cartPending} onClick={() => setQuantity(current => Math.max(1, current - 1))}><FiMinus aria-hidden="true" /></button>
          <output aria-live="polite" aria-label="Selected quantity">{quantity}</output>
          <button type="button" aria-label="Increase quantity" disabled={!available || quantity >= selectedStock || cartPending} onClick={() => setQuantity(current => Math.min(current + 1, selectedStock))}><FiPlus aria-hidden="true" /></button>
        </div></div>
        <div className="sf-detail-purchase">
          <button type="button" className="sf-button" onClick={handleCart} disabled={!canPurchase || cartPending} aria-busy={cartPending}><FiShoppingBag aria-hidden="true" />{cartPending ? "Adding to bag…" : "Add to cart"}</button>
          <button type="button" className="sf-detail-wishlist" onClick={handleWishlist} disabled={wishlistPending} aria-busy={wishlistPending} aria-pressed={wishlisted} aria-label={wishlisted ? "Remove from wishlist" : "Add to wishlist"}><FiHeart aria-hidden="true" /></button>
        </div>
        <Feedback feedback={cartFeedback} /><Feedback feedback={wishlistFeedback} />
        <div className="sf-detail-accordions">
          <details open><summary>Product details<FiChevronDown aria-hidden="true" /></summary><p>{product.description || "No product description is available."}</p></details>
          {(product.brand || product.category?.name || product.gender) && <details><summary>Product information<FiChevronDown aria-hidden="true" /></summary><dl>
            {product.brand && <div><dt>Brand</dt><dd>{product.brand}</dd></div>}{product.category?.name && <div><dt>Category</dt><dd>{product.category.name}</dd></div>}{product.gender && <div><dt>Gender</dt><dd>{product.gender}</dd></div>}
          </dl></details>}
        </div>
      </div>
    </div>
    <section id="customer-reviews" className="sf-detail-section" aria-labelledby="reviews-heading">
      <div className="sf-detail-section-heading"><h2 id="reviews-heading">Customer Reviews</h2>
        {hasRating && <div className="sf-detail-review-summary"><Stars value={reviews.averageRating} /><span>{reviews.averageRating.toFixed(1)} / 5 · {reviews.reviewCount} review{reviews.reviewCount === 1 ? "" : "s"}</span></div>}
      </div>
      <div className="sf-detail-reviews">
        <div className="sf-detail-review-list" aria-busy={reviews.status === "loading"}>
          {reviews.status === "loading" ? <p role="status">Loading customer reviews…</p> : reviews.status === "error" ? <div role="alert"><p>Reviews could not load.</p><button type="button" className="sf-text-link" onClick={refreshReviews}>Try reviews again</button></div>
            : !reviews.reviews.length ? <p>No reviews yet. Share your experience with this piece.</p> : <>
              {reviews.reviews.map(review => <article key={review.id}><div className="sf-detail-review-heading"><div><h3>{review.user?.name || "Customer"}</h3><Stars value={review.rating} /></div><time dateTime={review.createdAt}>{formatDate(review.createdAt)}</time></div><p>{review.comment || "No comment provided."}</p></article>)}
              {reviews.reviewCount > reviews.reviews.length && <p className="sf-detail-review-count">Showing the latest {reviews.reviews.length} of {reviews.reviewCount} reviews.</p>}
            </>}
        </div>
        <div className="sf-detail-review-write">
          {isAuthenticated ? <form onSubmit={handleReview} aria-label="Write a review"><h3>Write a review</h3><p>Share your experience.</p>
            <fieldset disabled={reviewPending}><legend>Rating</legend><div className="sf-detail-rating-options">{[1, 2, 3, 4, 5].map(rating => <button key={rating} type="button" aria-label={`${rating} ${rating === 1 ? "star" : "stars"}`} aria-pressed={reviewForm.rating === rating} onClick={() => setReviewForm(current => ({ ...current, rating }))}><FiStar aria-hidden="true" className={rating <= reviewForm.rating ? "is-filled" : ""} /></button>)}</div></fieldset>
            <label htmlFor="review-comment">Your review <span>(optional)</span></label><textarea id="review-comment" rows={4} maxLength={500} value={reviewForm.comment} disabled={reviewPending} onChange={event => setReviewForm(current => ({ ...current, comment: event.target.value }))} aria-describedby="review-limit" />
            <p id="review-limit" className="sf-detail-review-count">{reviewForm.comment.length} / 500 characters</p>
            <button className="sf-button" type="submit" disabled={reviewPending}>{reviewPending ? "Submitting…" : "Submit review"}</button><Feedback feedback={reviewFeedback} />
          </form> : <><h3>Share your thoughts</h3><p>Sign in to write a review.</p><Link className="sf-text-link" to="/login">Sign in to review</Link></>}
        </div>
      </div>
    </section>
    <RelatedProducts product={product} />
  </div></div>;
}
function ProductLoader({ id }) {
  const [result, setResult] = useState({ status: "loading", product: null }), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let ignore = false;
    window.scrollTo({ top: 0, behavior: "instant" });
    productApi.getProductById(id).then(data => {
      // A lazy destination can retain this component briefly after the URL changes.
      if (ignore || window.location.pathname.replace(/\/+$/, "") !== `/products/${id}`) return;
      const product = data.product || data;
      if (!product?.id) { setResult({ status: "missing", product: null }); return; }
      setResult({ status: "ready", product });
      behaviorApi.trackBehavior({ productId: Number(id), actionType: "VIEW" }).catch(() => {});
    }).catch(error => { if (!ignore) setResult({ status: error.response?.status === 404 ? "missing" : "error", product: null }); });
    return () => { ignore = true; };
  }, [id, attempt]);
  if (result.status === "ready") return <ProductView product={result.product} />;
  return <div className="sf-detail"><div className="sf-container">
    {result.status === "loading" ? <div className="sf-detail-skeleton" role="status" aria-label="Loading product"><div /><div><span /><span /><span /><span /></div><p className="sr-only">Loading product…</p></div>
      : <div className="sf-detail-message" role={result.status === "error" ? "alert" : "status"}><h1>{result.status === "missing" ? "Product not found" : "This product could not load."}</h1>
        <p>{result.status === "missing" ? "This piece may no longer be available. Explore the current collection." : "Please try again in a moment."}</p>
        {result.status === "error" && <button className="sf-button" onClick={() => { setResult({ status: "loading", product: null }); setAttempt(value => value + 1); }}>Try product again</button>}
        <Link className="sf-text-link" to="/products">Back to products</Link></div>}
  </div></div>;
}
export default function ProductDetail() {
  const { id } = useParams();
  // Reset transient selection on navigation; stale fetches cannot populate the next product.
  return <ProductLoader key={id} id={id} />;
}