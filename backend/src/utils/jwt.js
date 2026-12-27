import jwt from "jsonwebtoken";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

const secret = () => process.env.JWT_SECRET;
const refreshSecret = () => process.env.JWT_REFRESH_SECRET;
export const passwordVersion = password =>
  createHmac("sha256", secret()).update("password-version:" + String(password ?? "")).digest("hex");

export const passwordVersionMatches = (version, password) =>
  typeof version === "string" && /^[a-f0-9]{64}$/.test(version) &&
  timingSafeEqual(Buffer.from(version, "hex"), Buffer.from(passwordVersion(password), "hex"));

export const generateAccessToken = payload =>
  jwt.sign({ ...payload, tokenUse: "access" }, secret(), { algorithm: "HS256", expiresIn: "15m" });
export const generateRefreshToken = payload =>
  jwt.sign({ ...payload, tokenUse: "refresh" }, refreshSecret(), { algorithm: "HS256", expiresIn: "7d", jwtid: randomUUID() });

const verify = (token, key, tokenUse) => {
  const decoded = jwt.verify(token, key, { algorithms: ["HS256"] });
  if (!Number.isSafeInteger(decoded.userId) || decoded.userId <= 0 ||
      decoded.tokenUse !== tokenUse || !Number.isFinite(decoded.exp) ||
      typeof decoded.sid !== "string" || !decoded.sid ||
      (tokenUse === "refresh" && typeof decoded.jti !== "string")) {
    throw new jwt.JsonWebTokenError("Invalid token claims");
  }
  return decoded;
};
export const verifyAccessToken = token => verify(token, secret(), "access");
export const verifyToken = verifyAccessToken;
export const verifyRefreshToken = token => verify(token, refreshSecret(), "refresh");
export const generateTokenPair = payload => {
  const claims = { ...payload, sid: payload.sid || randomUUID() };
  return { accessToken: generateAccessToken(claims), refreshToken: generateRefreshToken(claims) };
};

// Single-process replay/logout protection. Persist session families before multi-instance
// deployment: this bounded denylist is lost on restart (password binding is durable).
const denied = new Map();
const prune = () => { const now = Date.now(); for (const [key, expiry] of denied) if (expiry <= now) denied.delete(key); };
export const sessionRevoked = sid => { prune(); return denied.has("session:" + sid); };
const deny = (key, expiry) => {
  prune();
  if (!denied.has(key) && denied.size >= 20000) throw new Error("SESSION_CAPACITY");
  denied.set(key, expiry);
};
export const consumeRefresh = decoded => {
  prune();
  if (sessionRevoked(decoded.sid) || denied.has("refresh:" + decoded.jti)) throw new Error("SESSION_INVALID");
  deny("refresh:" + decoded.jti, decoded.exp * 1000);
};
export const revokeSession = decoded => deny("session:" + decoded.sid, Date.now() + 7 * 86400000);
