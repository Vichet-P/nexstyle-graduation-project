import crypto from "crypto";
import qs from "qs";
import moment from "moment";
import { toVnpayAmount } from "./vnd-money.js";

export const sortObject = (obj) => {
  const sorted = {};
  const keys = Object.keys(obj).sort();
  for (const key of keys) {
    sorted[encodeURIComponent(key)] = encodeURIComponent(obj[key]).replace(/%20/g, "+");
  }
  return sorted;
};

export const createPaymentUrl = ({ amount, orderId, ipAddr, expiresAt }) => {
  const tmnCode = process.env.VNP_TMNCODE;
  const secretKey = process.env.VNP_HASHSECRET;
  const vnpUrl = process.env.VNP_URL;
  const returnUrl = process.env.VNP_RETURN_URL;

  if (!expiresAt || !Number.isFinite(new Date(expiresAt).getTime())) throw new Error("RESERVATION_DEADLINE_REQUIRED");
  const createDate = moment().utcOffset(420).format("YYYYMMDDHHmmss");

  let params = {
    vnp_Version: "2.1.0",
    vnp_Command: "pay",
    vnp_TmnCode: tmnCode,
    vnp_Amount: toVnpayAmount(amount),
    vnp_CreateDate: createDate,
    vnp_ExpireDate: moment(expiresAt).utcOffset(420).format("YYYYMMDDHHmmss"),
    vnp_CurrCode: "VND",
    vnp_IpAddr: ipAddr,
    vnp_Locale: "vn",
    vnp_OrderInfo: `Thanh toan cho ma GD: ${orderId}`,
    vnp_OrderType: "billpayment",
    vnp_ReturnUrl: returnUrl,
    vnp_TxnRef: String(orderId),
  };

  params = sortObject(params);

  const signData = qs.stringify(params, { encode: false });

  const signed = crypto
    .createHmac("sha512", secretKey)
    .update(Buffer.from(signData, "utf-8"))
    .digest("hex");

  params.vnp_SecureHash = signed;

  return `${vnpUrl}?${qs.stringify(params, { encode: false })}`;
};

export const verifyVnpaySignature = (query) => {
  const secretKey = process.env.VNP_HASHSECRET;

  const { vnp_SecureHash, vnp_SecureHashType, ...params } = query;

  const sorted = sortObject(params);
  const signData = qs.stringify(sorted, { encode: false });

  const signed = crypto
    .createHmac("sha512", secretKey)
    .update(Buffer.from(signData, "utf-8"))
    .digest("hex");

  return {
    isValid: signed === vnp_SecureHash,
    responseCode: params.vnp_ResponseCode,
    orderId: params.vnp_TxnRef,
    amount: Number(params.vnp_Amount) / 100,
    bankCode: params.vnp_BankCode,
    transactionNo: params.vnp_TransactionNo,
    payDate: params.vnp_PayDate,
  };
};