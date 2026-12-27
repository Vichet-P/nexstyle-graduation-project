import {
  createRewardOptionService,
  deleteRewardOptionService,
  getAdminRewardOptionsService,
  getMyPointsService,
  updateRewardOptionService,
} from "../services/reward.service.js";

const handleRewardError = (res, error) => {
  console.error("[Reward Controller]", error);

  if (error.message === "INVALID_REWARD_OPTION") {
    return res.status(422).json({
      success: false,
      errors: error.errors || {},
    });
  }

  if (error.message === "REWARD_CODE_EXISTS") {
    return res.status(409).json({
      success: false,
      message: "Reward code already exists.",
    });
  }

  if (error.message === "REWARD_NOT_FOUND") {
    return res.status(404).json({
      success: false,
      message: "Reward option not found.",
    });
  }

  return res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};

export const getMyPoints = async (req, res) => {
  try {
    const user = await getMyPointsService(req.user.id);

    return res.status(200).json({
      success: true,
      points: user.points,
    });
  } catch (error) {
    console.error("[Reward Controller]", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const getAdminRewardOptions = async (req, res) => {
  try {
    const rewards = await getAdminRewardOptionsService();

    return res.status(200).json({
      success: true,
      rewards,
    });
  } catch (error) {
    return handleRewardError(res, error);
  }
};

export const createRewardOption = async (req, res) => {
  try {
    const reward = await createRewardOptionService(req.body || {});

    return res.status(201).json({
      success: true,
      reward,
    });
  } catch (error) {
    return handleRewardError(res, error);
  }
};

export const updateRewardOption = async (req, res) => {
  try {
    const reward = await updateRewardOptionService(req.params.id, req.body || {});

    return res.status(200).json({
      success: true,
      reward,
    });
  } catch (error) {
    return handleRewardError(res, error);
  }
};

export const deleteRewardOption = async (req, res) => {
  try {
    await deleteRewardOptionService(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Reward option deleted successfully.",
    });
  } catch (error) {
    return handleRewardError(res, error);
  }
};
