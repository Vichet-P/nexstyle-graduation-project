const getBaseUrl = (req) => {
  return process.env.BACKEND_URL || `${req.protocol}://${req.get("host")}`;
};

export const uploadSingleImage = (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      message: "Image file is required.",
    });
  }

  const folder = req.params.folder;

  const imageUrl = `${getBaseUrl(req)}/uploads/${folder}/${req.file.filename}`;

  return res.status(201).json({
    success: true,
    imageUrl,
  });
};

export const uploadMultipleImages = (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({
      success: false,
      message: "Image files are required.",
    });
  }

  const folder = req.params.folder;

  const imageUrls = req.files.map(
    (file) => `${getBaseUrl(req)}/uploads/${folder}/${file.filename}`,
  );

  return res.status(201).json({
    success: true,
    imageUrls,
  });
};