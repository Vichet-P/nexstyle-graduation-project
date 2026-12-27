import { createHash } from "node:crypto";

// Fixed windows are deliberately process-local. Restart resets these counters.
// Do not enable proxy trust without specifying the actual trusted proxy topology.
export const createRateLimit = ({ limit, windowMs, key = req => req.ip, maxKeys = 10000, skipSuccessful = false, now = Date.now }) => {
  const buckets = new Map();
  return (req, res, next) => {
    const time = now();
    for (const [k, value] of buckets) if (value.until <= time) buckets.delete(k);
    const k = createHash("sha256").update(String(key(req))).digest("hex");
    let bucket = buckets.get(k);
    if (!bucket && buckets.size < maxKeys) {
      bucket = { count: 0, until: time + windowMs };
      buckets.set(k, bucket);
    }
    if (!bucket || bucket.count >= limit) {
      res.setHeader("Retry-After", Math.ceil(((bucket?.until || time + windowMs) - time) / 1000));
      return res.status(429).json({ success: false, message: "Too many attempts. Please try again later." });
    }
    bucket.count++;
    if (skipSuccessful) res.once("finish", () => {
      if (res.statusCode < 400 && buckets.get(k) === bucket) bucket.count = Math.max(0, bucket.count - 1);
    });
    return next();
  };
};
const email = req => typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
export const resetRequestIp = createRateLimit({ limit: 20, windowMs: 15 * 60000 });
export const resetRequestEmail = createRateLimit({ limit: 3, windowMs: 15 * 60000, key: email });
export const resetAttemptIp = createRateLimit({ limit: 40, windowMs: 10 * 60000 });
export const resetAttemptEmail = createRateLimit({ limit: 5, windowMs: 10 * 60000, key: email, skipSuccessful: true });
