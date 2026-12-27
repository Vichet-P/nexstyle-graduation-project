// Issuance creates the unique promotion code and its redemption atomically.
export async function assertRewardVoucherOwner(db, promo, userId) {
  const claims = await db.rewardRedemption.findMany({
    where: { promoCode: promo.code },
    select: { userId: true, createdAt: true },
    take: 2,
  });

  if (claims.length === 0) return;
  const [claim] = claims;
  const currentIssuance = promo.createdAt instanceof Date && claim.createdAt instanceof Date &&
    claim.createdAt.getTime() >= promo.createdAt.getTime();
  if (claims.length !== 1 || !currentIssuance || !Number.isSafeInteger(userId) || claim.userId !== userId) {
    throw new Error("PROMO_NOT_FOUND");
  }
}

export async function assertUnusedRewardCode(db, code, error = "PROMO_CODE_EXISTS") {
  const historicalClaim = await db.rewardRedemption.findFirst({
    where: { promoCode: code },
    select: { id: true },
  });
  if (historicalClaim) throw new Error(error);
}
