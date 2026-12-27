// The local storefront origin matches the application's existing CORS contract.
const STOREFRONT = 'http://localhost:5173';
export const redirectToOrderPage = (res, result = {}) => {
  const orderId = Number(result.orderId);

  const isSettled =
    result.settled === true &&
    !result.reconciliationRequired;

  const isValidOrderId =
    Number.isSafeInteger(orderId) &&
    orderId > 0 &&
    orderId <= 2147483647;

  if (!isSettled || !isValidOrderId) {
    return false;
  }

  res.redirect(303, `${STOREFRONT}/orders/${orderId}`);

  return true;
};
export const wantsPaymentHtml = req =>
  typeof req.headers?.accept === 'string' && req.headers.accept.includes('text/html') &&
  req.accepts(['html', 'json']) === 'html';

export const paymentReturnHtml = (result = {}, failed = false) => {
  const settled = !failed && result.settled === true && !result.reconciliationRequired;
  const review = !failed && !settled && (result.receiptRecorded || result.reconciliationRequired);
  const title = failed ? 'Payment could not be verified' : settled ? 'Payment recorded' : review ? 'Payment needs review' : 'Payment not confirmed';
  const message = failed
    ? 'We could not verify this payment return. Check your order or contact support before paying again.'
    : settled ? 'Your payment was verified and applied to the order. Open the order for its current delivery status.'
    : review ? 'Payment evidence was recorded, but the order is not confirmed for fulfillment. Contact support before paying again.'
    : 'A completed payment has not been confirmed. Check your order before retrying.';
  const id = Number(result.orderId);
  const orderPath = !failed && Number.isSafeInteger(id) && id > 0 && id <= 2147483647 ? '/orders/' + id : '/my-orders';
  // Only fixed text and a validated integer enter the page; never echo callback fields.
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>NexStyle — Payment result</title><style>body{font:16px system-ui,sans-serif;background:#f7f7f7;color:#171717;margin:0;padding:32px 20px}main{max-width:520px;margin:8vh auto;padding:32px;background:white;border:1px solid #e5e5e5;border-radius:16px}h1{font-size:26px}p{line-height:1.6}a{display:inline-block;background:#171717;color:white;padding:14px 20px;border-radius:10px;text-decoration:none}small{display:block;margin-top:24px;color:#525252}</style></head><body><main><strong>NEXSTYLE</strong><h1>' + title + '</h1><p>' + message + '</p><a href="' + STOREFRONT + orderPath + '">View my order</a><small>Sign in with the account used at checkout. This page does not initiate a new payment.</small></main></body></html>';
};
export const sendPaymentReturnHtml = (res, result, status = 200) =>
  res.status(status).set({
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'",
  }).type('html').send(paymentReturnHtml(result, status !== 200));
