import prisma from "../config/prisma.js";
import { verifyAccessToken, passwordVersionMatches, sessionRevoked } from "../utils/jwt.js";

export const authenticate = async (req, res, next) => {
  const fail = (code, message) => res.status(401).json({ success: false, code, message });
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return fail("AUTH_REQUIRED", "Authentication required");
  let decoded;
  try { decoded = verifyAccessToken(header.slice(7)); }
  catch (error) {
    return fail(error.name === "TokenExpiredError" ? "ACCESS_TOKEN_EXPIRED" : "INVALID_TOKEN", "Invalid or expired token");
  }
  try {
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, email: true, role: true, name: true, isActive: true, password: true },
    });
    if (!user || !passwordVersionMatches(decoded.pv, user.password) || sessionRevoked(decoded.sid))
      return fail("SESSION_INVALID", "Please sign in again");
    if (!user.isActive) return res.status(403).json({ success: false, message: "This account is disabled." });
    const { password: _password, ...publicUser } = user;
    req.user = publicUser;
    return next();
  } catch {
    return res.status(503).json({ success: false, message: "Authentication temporarily unavailable" });
  }
};
