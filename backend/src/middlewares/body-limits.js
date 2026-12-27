import express from "express";
const limit = "1mb"; // Images use multipart; product/homepage JSON has ample room.
export const bodyParsers = [
  (req, res, next) => req.is("multipart/form-data") ?
    res.status(415).json({ success: false, message: "Use the image upload endpoint for multipart requests" }) : next(),
  express.json({ limit, inflate: false }),
  express.urlencoded({ extended: true, limit, parameterLimit: 1000, depth: 10, inflate: false }),
  express.text({ type: req => !req.is("multipart/form-data") && !req.is("application/json") &&
    !req.is("application/x-www-form-urlencoded"), limit, inflate: false }),
  (req, res, next) => {
    if (typeof req.body !== "string") return next();
    if (!req.body.trim()) { req.body = {}; return next(); }
    try { req.body = JSON.parse(req.body); return next(); }
    catch { return res.status(400).json({ success: false, message: "Invalid JSON request body" }); }
  },
];
export const bodyError = (err, req, res, next) => {
  if (!err?.type) return next(err);
  const status = err.type === "entity.too.large" || err.type === "parameters.too.many" ? 413 :
    err.status === 415 ? 415 : 400;
  return res.status(status).json({ success: false, message: status === 413 ? "Request body too large" :
    status === 415 ? "Unsupported request encoding or charset" : "Invalid request body" });
};
