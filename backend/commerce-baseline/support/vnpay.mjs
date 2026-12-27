import crypto from 'node:crypto';
export const SECRET = 'nexstyle-step1-synthetic-secret-only';
export function signedCallback(orderId, { success = true, transaction = '987654321', amount = 250000 } = {}) {
  const params = { vnp_Amount: String(amount * 100), vnp_BankCode: 'NCB', vnp_CardType: 'ATM',
    vnp_OrderInfo: 'Synthetic order ' + orderId, vnp_PayDate: '20261117120000',
    vnp_ResponseCode: success ? '00' : '24', vnp_TmnCode: 'STEP1TEST',
    vnp_TransactionNo: transaction, vnp_TransactionStatus: success ? '00' : '02', vnp_TxnRef: String(orderId) };
  const enc = x => encodeURIComponent(x).replace(/%20/g, '+');
  const data = Object.keys(params).sort().map(k => enc(k) + '=' + enc(params[k])).join('&');
  return { ...params, vnp_SecureHash: crypto.createHmac('sha512', SECRET).update(data).digest('hex') };
}
