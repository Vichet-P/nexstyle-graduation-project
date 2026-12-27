import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "react-toastify";
import { FiArrowLeft, FiArrowRight, FiChevronRight, FiImage, FiShoppingBag } from "react-icons/fi";
import { orderApi } from "../../api/orderApi";
import { paymentApi } from "../../api/paymentApi";
import { promoApi } from "../../api/promoApi";
import { rewardApi } from "../../api/rewardApi";
import { useCart } from "../../hooks";
import { formatCurrency } from "../../utils/formatCurrency";
import { cartColorName, cartItemPhoto, requiresVariantReselection, variantForCartItem, variantStock } from "../../utils/customerVariants";

const money = value => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value)) && Number(value) >= 0;
const errorMessage = (error, fallback) => error.response?.data?.message || fallback;
const readPreview = response => {
  const data = response.checkout || response.preview || response;
  if (!Array.isArray(data.items) || ![data.subtotal, data.shippingFee, data.discount, data.total].every(money)
    || data.items.some(item => !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1 || !money(item.price) || !money(item.lineTotal))) {
    throw new Error("Checkout totals could not be confirmed. Please refresh checkout.");
  }
  return data;
};
const readPromo = response => {
  const data = response.data || response.promo || response;
  if (!data.code || !money(data.discountAmount) || !money(data.newTotal)) throw new Error("Promotion total could not be confirmed. Please try again.");
  return data;
};
const previewKey = data => JSON.stringify([data.subtotal, data.shippingFee, data.discount, data.total,
  data.items.map(item => [item.id, item.productId, item.productSizeId, cartColorName(item), item.size, item.quantity, item.price, item.lineTotal])]);
const promoKey = data => JSON.stringify([data.code, data.discountAmount, data.newTotal]);
const unavailable = item => {
  if (requiresVariantReselection(item)) return "Remove this item and choose an available variant before checkout.";
  if (item.product?.isActive === false) return "This product is no longer available.";
  const variant = variantForCartItem(item, item.product);
  const stock = variantStock(Object.hasOwn(item, "variantStock") ? item.variantStock : variant?.stock);
  if (!variant || stock === null) return "Availability for this selection could not be confirmed.";
  if (stock < Number(item.quantity)) return "This selection does not have enough stock.";
  return "";
};

function Choice({ name, value, current, onChange, title, description }) {
  return <label className="sf-checkout-choice">
    <input type="radio" name={name} value={value} checked={current === value} onChange={() => onChange(value)} />
    <span><strong>{title}</strong>{description && <span>{description}</span>}</span>
  </label>;
}
function SummaryPhoto({ item }) {
  const src = cartItemPhoto(item, item.product, variantForCartItem(item, item.product));
  const [failed, setFailed] = useState(null);
  return <div className="sf-checkout-photo">{src && failed !== src
    ? <img src={src} alt="" onError={() => setFailed(src)} />
    : <span><FiImage aria-hidden="true" />Image unavailable</span>}</div>;
}

export default function Checkout() {
  const navigate = useNavigate();
  const { fetchCart } = useCart();
  const [preview, setPreview] = useState(null);
  const [status, setStatus] = useState("loading");
  const [previewError, setPreviewError] = useState("");
  const [rewardVouchers, setRewardVouchers] = useState([]);
  const [rewardError, setRewardError] = useState("");
  const [rewardLoading, setRewardLoading] = useState(false);
  const [form, setForm] = useState({ paymentMethod: "COD", deliveryMethod: "DELIVERY", shippingName: "", shippingPhone: "", shippingAddress: "", saveAddressToProfile: false, contactMethod: "PHONE", contactValue: "", note: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [promoCode, setPromoCode] = useState("");
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [selectedRewardCode, setSelectedRewardCode] = useState("");
  const [promoFeedback, setPromoFeedback] = useState(null);
  const [applyingPromo, setApplyingPromo] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const operation = useRef(false), mounted = useRef(true), initialized = useRef(false);
  const noticeRef = useRef(null), formRef = useRef(null);
  const items = preview?.items || [];
  const busy = status === "loading" || applyingPromo || submitting;
  const blocked = busy || uncertain;
  const stockInvalid = items.some(item => unavailable(item));
  const vouchers = rewardVouchers.filter(voucher => voucher.status === "ACTIVE");
  const customer = preview?.customer || {};
  // The promotion endpoint supplies the discounted merchandise total. Retain the existing delivery-fee composition; never calculate the discount in the browser.
  const total = appliedPromo ? Number(appliedPromo.newTotal) + Number(preview.shippingFee) : preview?.total;
  const discount = appliedPromo?.discountAmount ?? preview?.discount;
  const unconfirmedCode = Boolean(promoCode.trim()) && !appliedPromo;
  const canPlace = !blocked && status === "ready" && items.length > 0 && !stockInvalid && !unconfirmedCode;
  const change = (key, value) => { setForm(previous => ({ ...previous, [key]: value })); setFieldErrors(previous => ({ ...previous, [key]: "" })); };

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    let ignore = false;
    Promise.allSettled([orderApi.checkoutPreview(), rewardApi.getMyVouchers()]).then(([checkout, rewards]) => {
      if (ignore) return;
      if (checkout.status === "fulfilled") {
        try {
          const next = readPreview(checkout.value); setPreview(next); setStatus("ready");
          if (!initialized.current) {
            const profile = next.customer || {};
            setForm(previous => ({ ...previous, shippingName: profile.name || "", shippingPhone: profile.phone || "", shippingAddress: profile.address || "", contactValue: profile.phone || "" }));
            initialized.current = true;
          }
        } catch (error) { setPreviewError(error.message); setStatus("error"); }
      } else { setPreviewError(errorMessage(checkout.reason, "Checkout details could not be loaded.")); setStatus("error"); }
      if (rewards.status === "fulfilled") setRewardVouchers(rewards.value.vouchers || []);
      else setRewardError("Your reward vouchers could not load. You can retry or continue without a voucher.");
    });
    return () => { ignore = true; };
  }, []);
  useEffect(() => { if (notice) noticeRef.current?.focus({ preventScroll: true }); }, [notice]);

  const refreshPreview = async () => {
    if (operation.current || uncertain) return;
    operation.current = true; setStatus("loading"); setPreviewError(""); setNotice("");
    try {
      const next = readPreview(await orderApi.checkoutPreview());
      if (!mounted.current) return;
      setPreview(next); setStatus("ready"); setAppliedPromo(null);
      if (promoCode.trim()) setPromoFeedback({ error: true, message: "Apply your code again to confirm it against the refreshed bag." });
      // Preserve edited delivery/contact fields when refreshing, including after an initial load failure.
    } catch (error) { if (mounted.current) { setPreviewError(errorMessage(error, error.message || "Checkout could not refresh.")); setStatus("error"); } }
    finally { operation.current = false; }
  };
  const retryRewards = async () => {
    if (rewardLoading) return;
    setRewardLoading(true);
    try { const data = await rewardApi.getMyVouchers(); if (mounted.current) { setRewardVouchers(data.vouchers || []); setRewardError(""); } }
    catch { if (mounted.current) setRewardError("Your reward vouchers could not load. Please try again."); }
    finally { if (mounted.current) setRewardLoading(false); }
  };
  const removePromo = () => { if (operation.current || blocked) return; setAppliedPromo(null); setPromoCode(""); setSelectedRewardCode(""); setPromoFeedback(null); };
  const applyPromo = async codeInput => {
    if (operation.current || blocked || status !== "ready") return;
    const code = String(codeInput ?? promoCode).trim().toUpperCase();
    if (!code) { setPromoFeedback({ error: true, message: "Enter a promotion code first." }); return; }
    operation.current = true; setApplyingPromo(true); setPromoFeedback(null); setAppliedPromo(null);
    try {
      const data = readPromo(await promoApi.applyPromo({ code, cartTotal: preview.subtotal }));
      if (!mounted.current) return;
      setAppliedPromo(data); setPromoCode(data.code);
      setSelectedRewardCode(vouchers.some(v => v.code.toUpperCase() === data.code.toUpperCase()) ? data.code : "");
      setPromoFeedback({ message: `${data.code} applied. Discount: ${formatCurrency(data.discountAmount)}.` });
    } catch (error) { if (mounted.current) setPromoFeedback({ error: true, message: errorMessage(error, "This code could not be applied. Please try again or remove it.") }); }
    finally { operation.current = false; if (mounted.current) setApplyingPromo(false); }
  };
  const selectVoucher = code => {
    if (operation.current || blocked) return;
    if (!code) { removePromo(); return; }
    setSelectedRewardCode(code); setPromoCode(code); applyPromo(code);
  };

  const placeOrder = async event => {
    event.preventDefault();
    if (operation.current || !canPlace) return;
    const errors = {};
    if (form.deliveryMethod === "DELIVERY") {
      if (!form.shippingPhone.trim()) errors.shippingPhone = "Enter a phone number for delivery.";
      if (!form.shippingAddress.trim()) errors.shippingAddress = "Enter your delivery address.";
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length) { requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus()); return; }
    operation.current = true; setSubmitting(true); setNotice("");
    let stage = "preview", created = false;
    try {
      const fresh = readPreview(await orderApi.checkoutPreview());
      if (!mounted.current) return;
      if (previewKey(fresh) !== previewKey(preview) || fresh.items.some(item => unavailable(item))) {
        setPreview(fresh); setAppliedPromo(null); setPromoFeedback(null);
        setNotice("Your bag, prices or availability changed. Review the updated summary before placing your order."); return;
      }
      if (appliedPromo) {
        stage = "promotion";
        const checked = readPromo(await promoApi.applyPromo({ code: appliedPromo.code, cartTotal: fresh.subtotal }));
        if (!mounted.current) return;
        if (promoKey(checked) !== promoKey(appliedPromo)) {
          setAppliedPromo(checked);
          setPromoFeedback({ message: `${checked.code} applied. Discount: ${formatCurrency(checked.discountAmount)}.` });
          setNotice("Your promotion total changed. Review the updated total before placing your order."); return;
        }
      }
      if (!mounted.current) return;
      stage = "order";
      const response = await orderApi.createOrder({ ...form, promoCode: appliedPromo?.code || "" });
      const order = response.order || response;
      if (!Number.isSafeInteger(Number(order.id)) || Number(order.id) < 1) throw new Error("Order confirmation was not returned.");
      created = true;
      await fetchCart();
      if (form.paymentMethod === "VNPAY") {
        try {
          const data = await paymentApi.createVnpayPayment(order.id);
          const url = data.paymentUrl || data.url || data.redirectUrl;
          if (url) { window.location.href = url; return; }
          toast.info("Order created, but a payment link was not returned. Review your order before trying payment again.", { autoClose: false });
        } catch (error) {
          toast.error(errorMessage(error, "Order created, but payment could not be started. Review your order; do not place it again."), { autoClose: false });
        }
      } else toast.success("Order placed successfully.");
      if (mounted.current) navigate(`/orders/${order.id}`);
    } catch (error) {
      if (!mounted.current) return;
      if (stage === "order" && (!error.response || error.response.status >= 500)) {
        setUncertain(true); setNotice("We could not confirm whether your order was created. Check My Orders before attempting another order. Do not submit again from this page.");
      } else if (stage === "promotion") {
        setAppliedPromo(null); setPromoFeedback({ error: true, message: errorMessage(error, "Your promotion could not be confirmed. Apply it again or remove it.") });
        setNotice("The promotion needs your attention. No order was submitted.");
      } else {
        setStatus("error"); setPreviewError(errorMessage(error, error.message || "Checkout could not be confirmed."));
        setNotice(stage === "preview" ? "Checkout could not be refreshed. No order was submitted." : "Your order was not accepted. Review the server message and refresh checkout before trying again.");
      }
    } finally {
      operation.current = created;
      if (mounted.current) setSubmitting(created);
    }
  };

  return <section className="sf-checkout"><div className="sf-container">
    <nav className="sf-checkout-breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><FiChevronRight aria-hidden="true" /><Link to="/cart">Shopping bag</Link><FiChevronRight aria-hidden="true" /><span aria-current="page">Checkout</span></nav>
    <header className="sf-checkout-heading"><h1>Checkout</h1><p>Review your details and complete your order.</p></header>
    {notice && <div ref={noticeRef} tabIndex={-1} role="alert" className="sf-checkout-notice"><p>{notice}</p>{uncertain && <Link to="/my-orders" className="sf-text-link">Check My Orders<FiArrowRight aria-hidden="true" /></Link>}</div>}
    {previewError && <div role="alert" className="sf-checkout-notice"><p>{previewError}</p><p>The payable total is not confirmed.</p><button type="button" className="sf-text-link" onClick={refreshPreview} disabled={blocked}>Refresh checkout</button></div>}
    {status === "loading" && !preview ? <div className="sf-checkout-skeleton" role="status" aria-label="Loading checkout"><div><span /><span /><span /></div><aside /><p className="sr-only">Loading checkout details. The total is not yet confirmed.</p></div>
      : !preview ? <Link to="/cart" className="sf-text-link"><FiArrowLeft aria-hidden="true" />Back to bag</Link>
        : !items.length ? <div className="sf-checkout-empty"><FiShoppingBag aria-hidden="true" /><h2>Your bag is empty</h2><p>Add a piece from the collection before checking out.</p><Link to="/products" className="sf-button">Continue shopping<FiArrowRight aria-hidden="true" /></Link></div>
          : <form ref={formRef} onSubmit={placeOrder} noValidate className="sf-checkout-layout" aria-busy={busy}>
            <fieldset disabled={blocked} className="sf-checkout-details"><legend className="sr-only">Checkout details</legend>
              <section className="sf-checkout-section"><h2>Delivery details</h2>
                <fieldset className="sf-checkout-options"><legend className="sr-only">Delivery method</legend>
                  <Choice name="deliveryMethod" value="DELIVERY" current={form.deliveryMethod} onChange={value => change("deliveryMethod", value)} title="Home Delivery" description="Deliver to your address." />
                  <Choice name="deliveryMethod" value="PICKUP" current={form.deliveryMethod} onChange={value => change("deliveryMethod", value)} title="Store Pickup" description="Collect your order in store." />
                </fieldset>
                {form.deliveryMethod === "DELIVERY" ? <>
                  {customer.address && <div className="sf-checkout-saved"><div><span className="sf-eyebrow">Saved profile address</span><p>{customer.name}</p><p>{customer.phone}</p><p>{customer.address}</p></div><button type="button" className="sf-text-link" onClick={() => { setForm(previous => ({ ...previous, shippingName: customer.name || "", shippingPhone: customer.phone || "", shippingAddress: customer.address || "" })); setFieldErrors({}); }}>Use saved address</button></div>}
                  <div className="sf-checkout-fields"><div><label htmlFor="checkout-name">Full name <span>(optional)</span></label><input id="checkout-name" className="sf-form-control" autoComplete="shipping name" value={form.shippingName} onChange={e => change("shippingName", e.target.value)} /></div>
                    <div><label htmlFor="checkout-phone">Phone number <span>(required)</span></label><input id="checkout-phone" className="sf-form-control" type="tel" autoComplete="shipping tel" required value={form.shippingPhone} aria-invalid={Boolean(fieldErrors.shippingPhone)} aria-describedby={fieldErrors.shippingPhone ? "checkout-phone-error" : undefined} onChange={e => change("shippingPhone", e.target.value)} />{fieldErrors.shippingPhone && <p id="checkout-phone-error" className="sf-checkout-field-error" role="alert">{fieldErrors.shippingPhone}</p>}</div>
                    <div className="sf-checkout-full"><label htmlFor="checkout-address">Delivery address <span>(required)</span></label><textarea id="checkout-address" className="sf-form-control" autoComplete="shipping street-address" rows={3} required value={form.shippingAddress} aria-invalid={Boolean(fieldErrors.shippingAddress)} aria-describedby={fieldErrors.shippingAddress ? "checkout-address-error" : undefined} onChange={e => change("shippingAddress", e.target.value)} />{fieldErrors.shippingAddress && <p id="checkout-address-error" className="sf-checkout-field-error" role="alert">{fieldErrors.shippingAddress}</p>}</div>
                  </div><label className="sf-checkout-checkbox"><input type="checkbox" checked={form.saveAddressToProfile} onChange={e => change("saveAddressToProfile", e.target.checked)} /><span>Save this address to my profile when placing the order</span></label>
                </> : <p className="sf-checkout-help">Choose your preferred contact method below for this pickup order.</p>}
              </section>
              <section className="sf-checkout-section"><h2>Contact preference</h2><fieldset className="sf-checkout-contact-options"><legend className="sr-only">Preferred contact method</legend>{[["PHONE", "Phone"], ["TELEGRAM", "Telegram"], ["WHATSAPP", "WhatsApp"]].map(([value, label]) => <Choice key={value} name="contactMethod" value={value} current={form.contactMethod} onChange={value => change("contactMethod", value)} title={label} />)}</fieldset>
                <label htmlFor="checkout-contact">Contact number or handle <span>(optional)</span></label><input id="checkout-contact" className="sf-form-control" value={form.contactValue} onChange={e => change("contactValue", e.target.value)} />
              </section>
              <section className="sf-checkout-section"><h2>Payment</h2><fieldset className="sf-checkout-options"><legend className="sr-only">Payment method</legend>
                <Choice name="paymentMethod" value="COD" current={form.paymentMethod} onChange={value => change("paymentMethod", value)} title={form.deliveryMethod === "PICKUP" ? "Pay at Store" : "Cash on Delivery"} description={form.deliveryMethod === "PICKUP" ? "Pay when you collect your order." : "Pay when your order arrives."} />
                <Choice name="paymentMethod" value="VNPAY" current={form.paymentMethod} onChange={value => change("paymentMethod", value)} title="VNPay" description="Continue to online payment after order creation." />
              </fieldset><p className="sf-checkout-help">{form.paymentMethod === "VNPAY" ? "Payment availability is confirmed by the server. If payment cannot start, your order details will remain available." : "No online payment is taken when placing this order."}</p></section>
              <section className="sf-checkout-section"><h2>Order note</h2><label htmlFor="checkout-note">Additional instructions <span>(optional)</span></label><textarea id="checkout-note" className="sf-form-control" rows={3} value={form.note} onChange={e => change("note", e.target.value)} /></section>
              <Link to="/cart" className="sf-text-link"><FiArrowLeft aria-hidden="true" />Back to bag</Link>
            </fieldset>
            <aside className="sf-checkout-summary" aria-labelledby="checkout-summary-title"><div className="sf-checkout-summary-heading"><h2 id="checkout-summary-title">Your order</h2><span>{items.reduce((sum, item) => sum + Number(item.quantity), 0)} items</span></div>
              <div className="sf-checkout-items">{items.map(item => <article key={item.id} className="sf-checkout-item"><SummaryPhoto item={item} /><div><h3>{item.name}</h3><p>{cartColorName(item) && <>Color: {cartColorName(item)} <span>·</span> </>}Size: {item.size} <span>·</span> Qty: {item.quantity}</p><p>{formatCurrency(item.price)} each</p><p className="sf-checkout-line-total"><span>Line total</span>{formatCurrency(item.lineTotal)}</p>{unavailable(item) && <p className="sf-checkout-field-error">{unavailable(item)} <Link to="/cart">Review bag</Link></p>}</div></article>)}</div>
              <fieldset disabled={blocked || status !== "ready"} className="sf-checkout-promotions"><legend className="sr-only">Promotions and rewards</legend>
                <label htmlFor="checkout-promo">Promotion code</label><div className="sf-checkout-code-row"><input id="checkout-promo" className="sf-form-control" value={promoCode} disabled={Boolean(appliedPromo)} onChange={e => { setPromoCode(e.target.value); setSelectedRewardCode(""); setPromoFeedback(null); }} autoCapitalize="characters" spellCheck={false} placeholder="Enter your code" />{appliedPromo ? <button type="button" onClick={removePromo}>Remove</button> : <button type="button" onClick={() => applyPromo()}>{applyingPromo ? "Applying…" : "Apply"}</button>}</div>
                {promoFeedback && <p className={promoFeedback.error ? "sf-checkout-field-error" : "sf-checkout-help"} role={promoFeedback.error ? "alert" : "status"}>{promoFeedback.message}</p>}
                {unconfirmedCode && <p className="sf-checkout-help">Apply this code to confirm your total, or <button type="button" className="sf-text-link" onClick={removePromo}>clear code</button>.</p>}
                {vouchers.length > 0 && <><label htmlFor="checkout-reward">Available reward voucher</label><select id="checkout-reward" className="sf-form-control" value={selectedRewardCode} onChange={e => selectVoucher(e.target.value)}><option value="">No reward voucher selected</option>{vouchers.map(voucher => <option key={voucher.id} value={voucher.code}>{voucher.code}</option>)}</select><p className="sf-checkout-help">A reward voucher replaces the current promotion code. Its discount is confirmed when applied.</p></>}
              </fieldset>
              {rewardError && <div className="sf-checkout-help" role="status"><p>{rewardError}</p><button type="button" className="sf-text-link" onClick={retryRewards} disabled={blocked || rewardLoading}>{rewardLoading ? "Loading vouchers…" : "Retry reward vouchers"}</button></div>}
              <dl className="sf-checkout-totals"><div><dt>Merchandise subtotal</dt><dd>{formatCurrency(preview.subtotal)}</dd></div><div><dt>{form.deliveryMethod === "PICKUP" ? "Pickup fee" : "Delivery fee"}</dt><dd>{formatCurrency(preview.shippingFee)}</dd></div>{Number(discount) > 0 && <div><dt>{selectedRewardCode && appliedPromo ? "Reward voucher" : "Discount"}</dt><dd>−{formatCurrency(discount)}</dd></div>}<div className="sf-checkout-total"><dt>Total payable</dt><dd>{status === "ready" && !unconfirmedCode && !applyingPromo ? formatCurrency(total) : "Not confirmed"}</dd></div></dl>
              <p className="sf-checkout-help" role="status">{submitting ? "Confirming your bag and placing your order. Please wait…" : stockInvalid ? "Review unavailable items in your bag before continuing." : status !== "ready" ? "Refresh checkout to confirm the payable total." : unconfirmedCode ? "Your promotion has not been confirmed." : "Your bag and any applied code are checked again before submission."}</p>
              <button type="submit" className="sf-button sf-checkout-submit" disabled={!canPlace}>{submitting ? "Processing order…" : "Place Order"}<FiArrowRight aria-hidden="true" /></button>
            </aside>
          </form>}
  </div></section>;
}
