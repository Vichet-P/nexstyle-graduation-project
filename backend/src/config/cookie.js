export const REFRESH_COOKIE_NAME = "refreshToken";

export const refreshCookieOptions = {
  path: "/",
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  maxAge: 7 * 24 * 60 * 60 * 1000,
 };

const { maxAge: _maxAge, ...clearOptions } = refreshCookieOptions;
export const clearRefreshCookieOptions = clearOptions;
