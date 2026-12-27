import bcrypt from "bcrypt";

import prisma from "../config/prisma.js";
import { generateTokenPair, verifyRefreshToken, passwordVersion, passwordVersionMatches, consumeRefresh, sessionRevoked } from "../utils/jwt.js";
import { sanitizeString } from "../utils/validation.js";

export const registerUser = async ({ name, email, password }) => {
  const cleanEmail = email.trim().toLowerCase();

  const existingUser = await prisma.user.findUnique({
    where: { email: cleanEmail },
  });

  if (existingUser) {
    throw new Error("EMAIL_EXISTS");
  }

  const hashedPassword = await bcrypt.hash(password, 12);

  const user = await prisma.user.create({
    data: {
      name: sanitizeString(name),
      email: cleanEmail,
      password: hashedPassword,
      role: "CUSTOMER",
      cart: { create: {} },
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });

  const tokens = generateTokenPair({
    userId: user.id,
    email: user.email,
    role: user.role,
    pv: passwordVersion(hashedPassword),
  });

  return { user, tokens };
};

export const loginUser = async ({ email, password }) => {
  const cleanEmail = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email: cleanEmail },
  });

  if (!user || !user.password) {
    throw new Error("INVALID_CREDENTIALS");
  }

  if (!user.isActive) {
    throw new Error("ACCOUNT_INACTIVE");
  }

  const isMatch = await bcrypt.compare(password, user.password);

  if (!isMatch) {
    throw new Error("INVALID_CREDENTIALS");
  }

  const tokens = generateTokenPair({
    userId: user.id,
    email: user.email,
    role: user.role,
    pv: passwordVersion(user.password),
  });

  return { user, tokens };
};

export const refreshTokens = async (refreshToken) => {
  const decoded = verifyRefreshToken(refreshToken);

  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
    select: { id: true, email: true, role: true, name: true, isActive: true, password: true },
  });

  if (!user) {
    throw new Error("USER_NOT_FOUND");
  }

  if (!user.isActive) {
    throw new Error("ACCOUNT_INACTIVE");
  }

  if (!passwordVersionMatches(decoded.pv, user.password) || sessionRevoked(decoded.sid)) throw new Error("SESSION_INVALID");
  consumeRefresh(decoded);
  const tokens = generateTokenPair({ userId: user.id, email: user.email, role: user.role, pv: passwordVersion(user.password), sid: decoded.sid });
  const { password: _password, ...publicUser } = user;
  return { user: publicUser, tokens };
};
