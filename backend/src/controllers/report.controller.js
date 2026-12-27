import ExcelJS from "exceljs";
import { csvSafeValue } from "../utils/csv.js";
import PDFDocument from "pdfkit";
import { BUSINESS_TIME_ZONE } from "../utils/business-time.js";
import { getReportDataService } from "../services/report.service.js";

export const exportReport = async (req, res) => {
  try {
    // Expecting query params like: ?type=sales&format=pdf
    const { type, format, period } = req.query;

    if (!["sales", "inventory", "customers"].includes(type)) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid report type requested." });
    }

    const data = await getReportDataService(type, { period });

    // ==========================================
    // EXCEL & CSV EXPORT LOGIC
    // ==========================================
    if (format === "excel" || format === "csv") {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet(`${type.toUpperCase()} Report`);

      // Generate Headers dynamically from the first object's keys
      if (data.length > 0) {
        worksheet.columns = Object.keys(data[0]).map((key) => ({
          header: key.replace(/_/g, " "), // Format headers nicely
          key: key,
          width: 20,
        }));
        worksheet.addRows(format === "csv" ? data.map(row => Object.fromEntries(
          Object.entries(row).map(([key, value]) => [key, csvSafeValue(value)]),
        )) : data);
      }

      if (format === "excel") {
        res.setHeader(
          "Content-Type",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        );
        res.setHeader(
          "Content-Disposition",
          `attachment; filename=${type}_report.xlsx`,
        );
        return workbook.xlsx.write(res).then(() => res.end());
      } else {
        res.setHeader("Content-Type", "text/csv");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename=${type}_report.csv`,
        );
        return workbook.csv.write(res).then(() => res.end());
      }
    }

    // ==========================================
    // PDF EXPORT LOGIC
    // ==========================================
    if (format === "pdf") {
      const doc = new PDFDocument({ margin: 30 });

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename=${type}_report.pdf`,
      );
      doc.pipe(res);

      // PDF Title
      doc
        .fontSize(20)
        .text(`NexStyle - ${type.toUpperCase()} REPORT`, { align: "center" });
      doc.moveDown();
      doc
        .fontSize(10)
        .text(`Generated on: ${new Date().toLocaleString("en-GB", { timeZone: BUSINESS_TIME_ZONE })} (UTC+7)`, {
          align: "center",
        });
      doc.moveDown(2);

      // Render data as a simple clean list
      data.forEach((item, index) => {
        const line = Object.entries(item)
          .map(([key, value]) => `${key}: ${value}`)
          .join("  |  ");

        doc.fontSize(10).text(`${index + 1}.  ${line}`);
        doc.moveDown(0.5);
      });

      doc.end();
      return;
    }

    return res
      .status(400)
      .json({
        success: false,
        message: "Invalid format. Use csv, excel, or pdf.",
      });
  } catch (error) {
    console.error("[Report Export Error]:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error." });
  }
};
