import {
  createHomepageContentService,
  deleteHomepageContentService,
  getAdminHomepageContentService,
  getPublicHomepageContentService,
  HOMEPAGE_SECTIONS,
  HOMEPAGE_STATUSES,
  updateHomepageContentService,
} from "../services/homepageContent.service.js";

const handleHomepageContentError = (res, error) => {
  console.error("[Homepage Content Controller]", error);

  if (error.message === "INVALID_HOMEPAGE_CONTENT") {
    return res.status(422).json({
      success: false,
      errors: error.errors || {},
    });
  }

  if (error.message === "HOMEPAGE_CONTENT_NOT_FOUND") {
    return res.status(404).json({
      success: false,
      message: "Homepage content not found.",
    });
  }

  return res.status(500).json({
    success: false,
    message: "Internal server error.",
  });
};

const isValidId = (id) => !Number.isNaN(Number(id));

export const getPublicHomepageContent = async (req, res) => {
  try {
    const contents = await getPublicHomepageContentService();

    return res.status(200).json({
      success: true,
      contents,
      sections: HOMEPAGE_SECTIONS,
      statuses: HOMEPAGE_STATUSES,
    });
  } catch (error) {
    return handleHomepageContentError(res, error);
  }
};

export const getAdminHomepageContent = async (req, res) => {
  try {
    const contents = await getAdminHomepageContentService();

    return res.status(200).json({
      success: true,
      contents,
      sections: HOMEPAGE_SECTIONS,
      statuses: HOMEPAGE_STATUSES,
    });
  } catch (error) {
    return handleHomepageContentError(res, error);
  }
};

export const createHomepageContent = async (req, res) => {
  try {
    const content = await createHomepageContentService(req.body || {});

    return res.status(201).json({
      success: true,
      content,
    });
  } catch (error) {
    return handleHomepageContentError(res, error);
  }
};

export const updateHomepageContent = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid homepage content ID.",
      });
    }

    const content = await updateHomepageContentService(
      req.params.id,
      req.body || {},
    );

    return res.status(200).json({
      success: true,
      content,
    });
  } catch (error) {
    return handleHomepageContentError(res, error);
  }
};

export const deleteHomepageContent = async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid homepage content ID.",
      });
    }

    await deleteHomepageContentService(req.params.id);

    return res.status(200).json({
      success: true,
      message: "Homepage content deleted successfully.",
    });
  } catch (error) {
    return handleHomepageContentError(res, error);
  }
};
