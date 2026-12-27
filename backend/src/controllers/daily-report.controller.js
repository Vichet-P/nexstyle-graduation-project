import { dailyPeriod, getDailyReport } from "../services/daily-report.service.js";
import { exportDailyReport } from "../services/daily-report-export.js";

export async function dailyReport(req, res) {
  const { endDate, days, format } = req.query;
  const period = dailyPeriod(endDate, days);
  if (!period || (format !== undefined && !["csv", "xlsx"].includes(format))) {
    return res.status(400).json({ success: false, message: "Choose a valid end date, 1, 7 or 30 days, and a supported format." });
  }
  res.set("Cache-Control", "private, no-store");
  try {
    const data = await getDailyReport(period);
    if (!format) return res.json({ success: true, data });
    const body = await exportDailyReport(data, format);
    return res.attachment(`daily-report-${period.startDate}-${period.endDate}.${format}`)
      .type(format === "csv" ? "text/csv; charset=utf-8" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
      .send(body);
  } catch (error) {
    console.error("[Daily report]", error.code ?? error.name);
    return res.status(500).json({ success: false, message: "Could not generate the daily report." });
  }
}
