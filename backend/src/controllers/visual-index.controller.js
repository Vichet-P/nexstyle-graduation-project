import { visualIndexManager, refreshErrorMessage } from "../services/visual-index-admin.service.js";

export function indexAdminHandlers(manager = visualIndexManager) {
  return {
    status: async (_req, res) => {
      res.set("Cache-Control", "no-store");
      try { res.json({ success: true, ...(await manager.status()) }); }
      catch { res.status(503).json({ success: false, message: "Index status is temporarily unavailable." }); }
    },
    refresh: (req, res) => {
      if (Object.keys(req.query || {}).length || Object.keys(req.body || {}).length)
        return res.status(400).json({ success: false, message: "Refresh does not accept paths, URLs or options." });
      try { res.status(202).json({ success: true, refresh: manager.start() }); }
      catch (error) { res.status(error.message === "VISUAL_SEARCH_BUSY" ? 409 : 503).json({ success: false, message: refreshErrorMessage(error) }); }
    },
  };
}
