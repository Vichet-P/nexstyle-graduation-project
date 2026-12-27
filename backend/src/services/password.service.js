import crypto from "node:crypto";
import bcrypt from "bcrypt";
import prisma from "../config/prisma.js";
import { sendResetCodeEmail } from "../utils/email.js";
import { retryTransaction } from "../utils/transaction-retry.js";

export const resetCodeDigest = code => crypto.createHmac("sha256", process.env.JWT_SECRET)
  .update("reset-code:" + String(code)).digest("hex");
const normalize = email => email.trim().toLowerCase();
const validCode = async (db, email, code) => {
  const user = await db.user.findUnique({ where: { email: normalize(email) } });
  if (!user) throw new Error("INVALID_CODE");
  const reset = await db.passwordResetCode.findFirst({
    where: { userId: user.id, code: resetCodeDigest(code), expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!reset) throw new Error("INVALID_CODE");
  return { user, reset };
};

export const requestPasswordResetService = async (email, db = prisma, send = sendResetCodeEmail) => {
  const user = await db.user.findUnique({ where: { email: normalize(email) } });
  if (!user) return true;
  const code = crypto.randomInt(100000, 1000000).toString();
  await retryTransaction(() => db.$transaction(async tx => {
    // Serialize replacement with reset/change operations for this user.
    await tx.$queryRawUnsafe("SELECT id FROM User WHERE id = ? FOR UPDATE", user.id);
    await tx.passwordResetCode.deleteMany({ where: { userId: user.id } });
    await tx.passwordResetCode.create({
      data: { userId: user.id, code: resetCodeDigest(code), expiresAt: new Date(Date.now() + 10 * 60000) },
    });
  }));
  await send(user.email, code);
  return true;
};

export const verifyResetCodeService = async (email, code, db = prisma) => {
  await validCode(db, email, code);
  return true;
};

export const resetPasswordService = async (email, code, newPassword, db = prisma) => {
  const { user, reset } = await validCode(db, email, code);
  if (user.password && await bcrypt.compare(newPassword, user.password)) throw new Error("SAME_PASSWORD");
  const password = await bcrypt.hash(newPassword, 12);
  await retryTransaction(() => db.$transaction(async tx => {
    await tx.$queryRawUnsafe("SELECT id FROM User WHERE id = ? FOR UPDATE", user.id);
    const consumed = await tx.passwordResetCode.deleteMany({
      where: { id: reset.id, userId: user.id, code: resetCodeDigest(code), expiresAt: { gt: new Date() } },
    });
    if (consumed.count !== 1) throw new Error("INVALID_CODE");
    const changed = await tx.user.updateMany({
      where: { id: user.id, password: user.password }, data: { password },
    });
    if (changed.count !== 1) throw new Error("INVALID_CODE");
    await tx.passwordResetCode.deleteMany({ where: { userId: user.id } });
  }));
  return true;
};

export const changePasswordService = async (userId, currentPassword, newPassword, db = prisma) => {
  const user = await db.user.findUnique({ where: { id: Number(userId) } });
  if (!user?.password || !await bcrypt.compare(currentPassword, user.password)) throw new Error("INVALID_CURRENT_PASSWORD");
  if (await bcrypt.compare(newPassword, user.password)) throw new Error("SAME_PASSWORD");
  const password = await bcrypt.hash(newPassword, 12);
  await retryTransaction(() => db.$transaction(async tx => {
    await tx.$queryRawUnsafe("SELECT id FROM User WHERE id = ? FOR UPDATE", user.id);
    const changed = await tx.user.updateMany({ where: { id: user.id, password: user.password }, data: { password } });
    if (changed.count !== 1) throw new Error("INVALID_CURRENT_PASSWORD");
    await tx.passwordResetCode.deleteMany({ where: { userId: user.id } });
  }));
  return true;
};
