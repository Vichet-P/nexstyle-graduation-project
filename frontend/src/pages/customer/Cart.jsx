import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { FiArrowLeft, FiArrowRight, FiChevronRight, FiImage, FiMinus, FiPlus, FiShoppingBag, FiTrash2 } from "react-icons/fi";
import { cartApi } from "../../api/cartApi";
import { productApi } from "../../api/productApi";
import { useCart } from "../../hooks";
import { formatCurrency } from "../../utils/formatCurrency";
import { cartColorName, cartItemPhoto, requiresVariantReselection, variantForCartItem, variantStock } from "../../utils/customerVariants";

const EMPTY_ITEMS = [];
const messageFor = (error, fallback) => error.response?.data?.message || fallback;
const readCart = data => {
  if (!data?.cart || !Array.isArray(data.cart.items)) throw new Error("Invalid cart response");
  return data.cart;
};

function useVariantAvailability(items) {
  const key = useMemo(() => JSON.stringify([...new Set(items.map(item => Number(item.productId)).filter(id => Number.isSafeInteger(id) && id > 0))].sort((a, b) => a - b)), [items]);
  const [attempt, setAttempt] = useState(0);
  const requestKey = key + ":" + attempt;
  const [result, setResult] = useState({ key: null, products: {} });
  useEffect(() => {
    let ignore = false;
    const ids = JSON.parse(key), products = {};
    let cursor = 0;
    const worker = async () => {
      while (!ignore && cursor < ids.length) {
        const id = ids[cursor++];
        try {
          const data = await productApi.getProductById(id);
          products[id] = { status: "ready", product: data.product || data };
        } catch (error) { products[id] = { status: error.response?.status === 404 ? "missing" : "error" }; }
      }
    };
    // Refresh each product once, even if several variants share the same cart.
    Promise.all(Array.from({ length: Math.min(3, ids.length) }, worker)).then(() => {
      if (!ignore) setResult({ key: requestKey, products });
    });
    return () => { ignore = true; };
  }, [key, requestKey]);
  return { loading: result.key !== requestKey, products: result.products, retry: () => setAttempt(value => value + 1) };
}

function availabilityFor(item, availability) {
  if (requiresVariantReselection(item)) return { unavailable: true, message: "This item needs a new selection. Remove it and choose an available variant on the product page." };
  if (availability.loading) return { checking: true, message: "Checking variant availability…" };
  const result = availability.products[item.productId];
  if (result?.status === "missing" || result?.product?.isActive === false) return { unavailable: true, message: "This product is no longer available. Remove it before checkout." };
  if (!result || result.status === "error" || !Array.isArray(result.product?.sizes)) return { error: true, message: "Size availability could not be checked." };
  const variant = variantForCartItem(item, result.product);
  if (!variant) return { unavailable: true, message: "This selection is no longer available. Remove it before checkout." };
  const stock = variantStock(variant.stock);
  if (stock === null) return { error: true, variant, message: "Variant availability could not be checked." };
  if (!stock) return { unavailable: true, variant, message: "This selection is sold out. Remove it before checkout." };
  const insufficient = Number(item.quantity) > stock;
  return { stock, variant, insufficient, message: insufficient ? `Only ${stock} available for this selection. Reduce the quantity before checkout.` : "" };
}

function CartPhoto({ item, source }) {
  const [failed, setFailed] = useState(null);
  return <Link to={`/products/${item.productId}`} className="sf-cart-photo" aria-label={`View ${item.name}`}>
    {source && source !== failed ? <img src={source} alt="" onError={() => setFailed(source)} />
      : <span><FiImage aria-hidden="true" />Image unavailable</span>}
  </Link>;
}

export default function Cart() {
  const { cart, setCart } = useCart();
  const items = cart.items || EMPTY_ITEMS;
  const [status, setStatus] = useState("loading"), [loadError, setLoadError] = useState("");
  const [pending, setPending] = useState(null), [feedback, setFeedback] = useState(null);
  const [needsSync, setNeedsSync] = useState(false);
  const operation = useRef(false), mounted = useRef(true), focusAfter = useRef(null), pageRef = useRef(null);
  const availability = useVariantAvailability(items);
  const itemAvailability = items.map(item => availabilityFor(item, availability));
  const availabilityError = itemAvailability.some(item => item.error);
  const invalidItems = itemAvailability.some(item => item.unavailable || item.insufficient);
  const busy = status === "loading" || Boolean(pending);
  const locked = busy || needsSync || status === "error";
  const canCheckout = items.length > 0 && !locked && !availability.loading && !availabilityError && !invalidItems;

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    let ignore = false;
    cartApi.getCart().then(data => {
      const next = readCart(data);
      if (!ignore) { setCart(next); setStatus("ready"); }
    }).catch(error => {
      if (!ignore) { setLoadError(messageFor(error, "Your shopping bag could not load.")); setStatus("error"); }
    });
    return () => { ignore = true; };
  }, [setCart]);
  useEffect(() => {
    if (!pending && focusAfter.current !== null) {
      const next = pageRef.current?.querySelectorAll(".sf-cart-remove")[focusAfter.current]
        || pageRef.current?.querySelector("[data-empty-action]") || pageRef.current?.querySelector("h1");
      next?.focus({ preventScroll: true }); focusAfter.current = null;
    }
  }, [pending, items]);

  const refresh = async () => {
    if (operation.current) return;
    operation.current = true; setStatus("loading"); setLoadError("");
    try {
      const next = readCart(await cartApi.getCart());
      if (mounted.current) { setCart(next); setNeedsSync(false); setFeedback(null); setStatus("ready"); availability.retry(); }
    } catch (error) {
      if (mounted.current) { setLoadError(messageFor(error, "Your shopping bag could not refresh.")); setStatus("error"); }
    } finally { operation.current = false; }
  };
  const mutate = async (kind, item, quantity) => {
    if (operation.current || locked) return;
    if (kind === "update") {
      const current = availabilityFor(item, availability);
      if (!Number.isInteger(quantity) || quantity < 1 || !current.stock || quantity > current.stock || quantity === Number(item.quantity)) return;
    }
    operation.current = true; setPending({ kind, id: item?.id }); setFeedback(null);
    let saved = false;
    try {
      if (kind === "update") await cartApi.updateCartItem(item.id, quantity);
      else if (kind === "remove") await cartApi.removeCartItem(item.id);
      else await cartApi.clearCart();
      saved = true;
      // Do not use the provider's failure-to-empty refresh path here. Publish only a confirmed server snapshot.
      const next = readCart(await cartApi.getCart());
      if (mounted.current) {
        if (kind !== "update") focusAfter.current = Math.min(Math.max(items.findIndex(row => row.id === item?.id), 0), Math.max(next.items.length - 1, 0));
        setCart(next); setNeedsSync(false);
        setFeedback({ message: kind === "update" ? "Quantity updated." : kind === "remove" ? "Item removed from your bag." : "Your bag has been cleared." });
      }
    } catch (error) {
      const uncertain = saved || !error.response || error.response.status >= 500;
      if (mounted.current) {
        setNeedsSync(uncertain);
        setFeedback({ error: true, message: saved ? "Your change was saved, but the bag could not refresh. Refresh your bag before continuing."
          : uncertain ? "We could not confirm the change. Refresh your bag before trying again."
            : messageFor(error, "The bag could not be updated. Please try again.") });
        if (!uncertain) availability.retry();
      }
    } finally { operation.current = false; if (mounted.current) setPending(null); }
  };

  return <div ref={pageRef} className="sf-cart"><div className="sf-container">
    <nav className="sf-cart-breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><FiChevronRight aria-hidden="true" /><span aria-current="page">Shopping bag</span></nav>
    <header className="sf-cart-heading"><h1 tabIndex={-1}>Shopping Bag</h1><p role="status">{status === "loading" ? "Updating your bag…" : status === "error" && !items.length ? "Bag unavailable" : `${cart.totalItems} ${Number(cart.totalItems) === 1 ? "item" : "items"}`}</p></header>
    {loadError && <div className="sf-cart-notice" role="alert"><p>{loadError}{items.length > 0 && " Your last loaded bag is shown below."}</p><button type="button" className="sf-text-link" onClick={refresh} disabled={busy}>Try loading your bag again</button></div>}
    {feedback && <div className="sf-cart-feedback" role={feedback.error ? "alert" : "status"}><p>{feedback.message}</p>{needsSync && <button type="button" className="sf-text-link" onClick={refresh} disabled={busy}>Refresh bag</button>}</div>}
    {status === "loading" && !items.length ? <div className="sf-cart-skeleton" role="status" aria-label="Loading shopping bag"><div>{[0, 1, 2].map(index => <div key={index}><span /><span /></div>)}</div><aside /><span className="sr-only">Loading your shopping bag…</span></div>
      : !items.length ? status === "ready" ? <section className="sf-cart-empty"><FiShoppingBag aria-hidden="true" /><h2>Your bag is empty</h2><p>Explore the collection and find your next favorite piece.</p><Link className="sf-button" to="/products" data-empty-action>Continue shopping<FiArrowRight aria-hidden="true" /></Link></section>
        : <div className="sf-cart-error-action"><Link className="sf-text-link" to="/products">Continue shopping</Link></div>
      : <div className="sf-cart-layout">
        <section aria-label="Items in your shopping bag" aria-busy={busy}>
          <div className="sf-cart-list-labels" aria-hidden="true"><span>Product</span><span>Line total</span></div>
          <div className="sf-cart-items">{items.map((item, index) => {
            const check = itemAvailability[index], quantity = Number(item.quantity);
            const itemBusy = pending && (pending.id === item.id || pending.kind === "clear");
            const name = item.name || item.product?.name || "Product unavailable";
            const color = cartColorName(item);
            const identity = color ? `${name}, ${color}, size ${item.size}` : `${name}, size ${item.size}`;
            const source = cartItemPhoto(item, availability.products[item.productId]?.product, check.variant);
            return <article key={item.id} className="sf-cart-item" data-cart-item={item.id} aria-label={identity} aria-busy={Boolean(itemBusy)}>
              <CartPhoto item={item} source={source} />
              <div className="sf-cart-item-details"><Link to={`/products/${item.productId}`} className="sf-cart-product-name"><h2>{name}</h2></Link>
                <p className="sf-cart-size">{color && <>Color: {color} · </>}Size: {item.size}</p>
                <p className="sf-cart-unit-price"><span>{formatCurrency(item.price)} <span>each</span></span>{Number(item.regularPrice) > Number(item.price) && <del>{formatCurrency(item.regularPrice)}</del>}</p>
                <div className="sf-cart-item-actions"><div className="sf-cart-stepper" role="group" aria-label={`Quantity for ${identity}`}>
                  <button type="button" aria-label={`Decrease quantity for ${identity}`} disabled={locked || quantity <= 1 || !check.stock}
                    onClick={() => mutate("update", item, Math.min(quantity - 1, check.stock))}><FiMinus aria-hidden="true" /></button>
                  <output aria-label="Quantity">{quantity}</output>
                  <button type="button" aria-label={`Increase quantity for ${identity}`} disabled={locked || !check.stock || quantity >= check.stock}
                    onClick={() => mutate("update", item, quantity + 1)}><FiPlus aria-hidden="true" /></button>
                </div><button type="button" className="sf-cart-remove" aria-label={`Remove ${identity}`} disabled={locked} onClick={() => mutate("remove", item)}><FiTrash2 aria-hidden="true" /><span>{itemBusy && pending.kind === "remove" ? "Removing…" : "Remove"}</span></button></div>
                {itemBusy && pending.kind === "update" && <p className="sf-cart-item-message" role="status">Updating quantity…</p>}
                {check.message && <p className={"sf-cart-item-message" + (!check.checking ? " is-warning" : "")}>{check.message}</p>}
              </div>
              <p className="sf-cart-line-total"><span>Line total</span>{formatCurrency(item.lineTotal)}</p>
            </article>;
          })}</div>
          {availabilityError && <button type="button" className="sf-text-link" onClick={availability.retry} disabled={busy || availability.loading}>Retry variant availability</button>}
          <div className="sf-cart-list-footer"><Link to="/products" className="sf-text-link"><FiArrowLeft aria-hidden="true" />Continue shopping</Link><button type="button" className="sf-text-link" disabled={locked} onClick={() => mutate("clear")}>{pending?.kind === "clear" ? "Clearing bag…" : "Clear bag"}</button></div>
        </section>
        <aside className="sf-cart-summary" aria-labelledby="bag-summary-heading" aria-busy={busy}>
          <h2 id="bag-summary-heading">Order summary</h2>
          <dl><div><dt>Items</dt><dd>{cart.totalItems}</dd></div><div><dt>Subtotal</dt><dd>{formatCurrency(cart.subtotal)}</dd></div><div className="sf-cart-total"><dt>Bag total</dt><dd>{formatCurrency(cart.subtotal)}</dd></div></dl>
          <p className="sf-cart-summary-note">Delivery options, promotions and reward vouchers are confirmed at checkout.</p>
          {canCheckout ? <Link className="sf-button sf-cart-checkout" to="/checkout">Proceed to Checkout<FiArrowRight aria-hidden="true" /></Link>
            : <button type="button" className="sf-button sf-cart-checkout" disabled>Proceed to Checkout<FiArrowRight aria-hidden="true" /></button>}
          {!canCheckout && <p className="sf-cart-summary-note" role="status">{busy ? "Please wait while your bag updates." : needsSync || status === "error" ? "Refresh your bag before continuing." : availability.loading ? "Checking your selected variants…" : availabilityError ? "Retry the availability check before continuing." : "Review the unavailable items or quantities before checkout."}</p>}
        </aside>
      </div>}
  </div></div>;
}
