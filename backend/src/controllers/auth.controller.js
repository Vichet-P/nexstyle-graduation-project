import prisma from "../config/prisma.js";

import {
  validateRegisterInput,
  validateLoginInput,
} from "../utils/validation.js";
import {
  registerUser,
  loginUser,
  refreshTokens,
} from "../services/auth.service.js";
import { refreshCookieOptions, clearRefreshCookieOptions, REFRESH_COOKIE_NAME } from "../config/cookie.js";

import { verifyRefreshToken, revokeSession } from "../utils/jwt.js";

// register user
export const register = async (req, res) => {
  try {
    const { name, email, password, confirmPassword } = req.body || {};

    const { valid, errors } = validateRegisterInput({
      name,
      email,
      password,
      confirmPassword,
    });

    if (!valid) return res.status(422).json({ success: false, errors });

    try {
      const { user, tokens } = await registerUser({ name, email, password });

      res.cookie(
        REFRESH_COOKIE_NAME,
        tokens.refreshToken,
        refreshCookieOptions,
      );

      return res
        .status(201)
        .json({ success: true, user, accessToken: tokens.accessToken });
    } catch (err) {
      if (err.message === "EMAIL_EXISTS")
        return res.status(409).json({
          success: false,
          errors: { email: "An account with this email already exists." },
        });
      throw err;
    }
  } catch (error) {
    console.error("[Authentication] Operation unavailable");
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

// login user
export const login = async (req, res) => {
  try {
    const { email, password } = req.body || {};

    const { valid, errors } = validateLoginInput({ email, password });

    if (!valid) return res.status(422).json({ success: false, errors });

    try {
      const { user, tokens } = await loginUser({ email, password });

      res.cookie(
        REFRESH_COOKIE_NAME,
        tokens.refreshToken,
        refreshCookieOptions,
      );

      return res.status(200).json({
        success: true,
        accessToken: tokens.accessToken,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      });
    } catch (err) {
      if (err.message === "INVALID_CREDENTIALS")
        return res
          .status(401)
          .json({ success: false, message: "Invalid email or password" });
      if (err.message === "ACCOUNT_INACTIVE")
        return res
          .status(403)
          .json({ success: false, message: "This account is disabled." });
      throw err;
    }
  } catch (error) {
    console.error("[Authentication] Operation unavailable");
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

// getCurrentUser - returns authenticated user's info
export const getCurrentUser = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        avatar: true,
        address: true,
        role: true,
        points: true,
        createdAt: true,
      },
    });

    return res.status(200).json({ success: true, user });
  } catch (error) {
    console.error("[Authentication] Operation unavailable");
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
};

// Rotate refresh credentials; infrastructure errors are not authentication failures.
export const refreshToken = async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE_NAME];
  if (!token) return res.status(401).json({ success: false, message: "Refresh token missing" });
  try {
    const { user, tokens } = await refreshTokens(token);
    res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, refreshCookieOptions);
    return res.status(200).json({ success: true, user, accessToken: tokens.accessToken });
  } catch (error) {
    const invalid = ["JsonWebTokenError", "TokenExpiredError", "NotBeforeError"].includes(error.name) ||
      ["USER_NOT_FOUND", "ACCOUNT_INACTIVE", "SESSION_INVALID"].includes(error.message);
    if (!invalid) return res.status(503).json({ success: false, message: "Authentication temporarily unavailable" });
    res.clearCookie(REFRESH_COOKIE_NAME, clearRefreshCookieOptions);
    return res.status(error.message === "ACCOUNT_INACTIVE" ? 403 : 401)
      .json({ success: false, message: "Please sign in again" });
  }
};

export const logout = async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE_NAME];
  if (token) {
    try { revokeSession(verifyRefreshToken(token)); }
    catch (error) {
      if (error.message === "SESSION_CAPACITY") return res.status(503).json({ success: false, message: "Logout temporarily unavailable" });
    }
  }
  res.clearCookie(REFRESH_COOKIE_NAME, clearRefreshCookieOptions);
  return res.status(200).json({ success: true, message: "Logged out successfully" });
};
