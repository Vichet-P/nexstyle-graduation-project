import {
  redeemRewardService,
  getMyRewardVouchersService,
} from "../services/redeem.service.js";
import { getRewardOptionsService } from "../services/reward.service.js";

export const getRewardOptions = async (req, res) => {
  try {
    const rewards = await getRewardOptionsService();

    return res.status(200).json({
      success: true,
      rewards,
    });
  } catch (error) {
    console.error("[Reward Options]", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const redeemReward = async (req, res) => {
  try {
    const { rewardCode } = req.body;

    const result = await redeemRewardService(req.user.id, rewardCode);

    return res.status(200).json({
      success: true,
      message: "Reward redeemed successfully",
      promo: result.promo,
      redemption: result.redemption,
      voucher: result.voucher,
    });
  } catch (error) {
    console.error("[Redeem Reward]", error);

    const messages = {
      INVALID_REWARD_TIER: "Invalid reward tier",
      NOT_ENOUGH_POINTS: "Not enough points",
      USER_NOT_FOUND: "User not found",
    };

    return res.status(400).json({
      success: false,
      message: messages[error.message] || "Internal server error",
    });
  }
};

export const getMyRewardVouchers = async (req, res) => {
  try {
    const vouchers = await getMyRewardVouchersService(req.user.id);

    return res.status(200).json({
      success: true,
      vouchers,
    });
  } catch (error) {
    console.error("[Get Reward Vouchers]", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};
