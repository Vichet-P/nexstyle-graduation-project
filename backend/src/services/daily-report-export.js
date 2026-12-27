import ExcelJS from "exceljs";
import { csvSafeValue } from "../utils/csv.js";

const columns = [
  ["ordersCreated", "Orders created"], ["paidOrders", "Paid orders"], ["paidRevenue", "Paid revenue (VND)"],
  ["completedOrders", "Completed orders"], ["cancelledOrders", "Cancelled orders"],
  ["newCustomers", "New customers"], ["unitsSold", "Units sold"],
];
const moneyFormat = '#,##0 "₫"';
const cell = value => '"' + String(csvSafeValue(value) ?? "").replaceAll('"', '""') + '"';

export async function exportDailyReport(report, format) {
  const { period, totals, daily, products, paymentMethods, fulfillment } = report;
  const summary = [
    ["Vietnam business dates (UTC+7)", period.startDate, period.endDate],
    ["Metric", "Total"], ...columns.map(([key, label]) => [label, totals[key]]),
    ["Definitions"],
    ["Paid orders, revenue and units use paidAt and PAID status. Revenue is the final order total in VND."],
    ["Completions use completedAt. Cancellations use the first recorded cancellation or expiry event."],
    ["Historical events without timestamps are excluded. New customers use account creation time."],
  ];
  const breakdown = [
    ["Date", ...columns.map(([, label]) => label)],
    ...daily.map(row => [row.date, ...columns.map(([key]) => row[key])]),
    ["Total", ...columns.map(([key]) => totals[key])],
  ];
  const performance = [["Product ID", "Product name", "Units sold", "Item sales before order adjustments (VND)"],
    ...products.map(p => [p.productId, p.name, p.unitsSold, p.itemSales])];
  const distribution = [["Distribution", "Category", "Orders"],
    ...Object.entries(paymentMethods).map(([key, n]) => ["Payment method of paid orders", key, n]),
    ...Object.entries(fulfillment).map(([key, n]) => ["Current status of orders created in period", key, n])];
  const sections = [["Summary", summary], ["Daily breakdown", breakdown],
    ["Product performance", performance], ["Payment and fulfillment", distribution]];
  if (format === "csv") {
    return Buffer.from("\uFEFF" + sections.map(([title, rows]) =>
      [[title], ...rows].map(row => row.map(cell).join(",")).join("\r\n")).join("\r\n\r\n") + "\r\n", "utf8");
  }
  const workbook = new ExcelJS.Workbook();
  for (const [title, rows] of sections) {
    const sheet = workbook.addWorksheet(title);
    sheet.addRows(rows);
    sheet.getRow(title === "Summary" ? 2 : 1).font = { bold: true };
    sheet.columns.forEach((column, index) => { column.width = index === 0 && title === "Summary" ? 70 : 27; });
    if (title === "Daily breakdown" || title === "Product performance") sheet.getColumn(4).numFmt = moneyFormat;
    if (title === "Summary") sheet.getCell(3 + columns.findIndex(([key]) => key === "paidRevenue"), 2).numFmt = moneyFormat;
    sheet.views = [{ state: "frozen", ySplit: title === "Summary" ? 2 : 1 }];
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
