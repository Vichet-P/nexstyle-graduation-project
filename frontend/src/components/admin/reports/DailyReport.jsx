import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { FiDownload, FiRefreshCcw } from "react-icons/fi";
import { dashboardApi } from "../../../api/dashboardApi";
import { businessDateKey, calendarDate } from "../../../utils/businessTime";
import { orderStatusLabels } from "../../../utils/orderPresentation";
import { useAuth } from "../../../hooks";
import { ReportBarChart, ReportPanel } from "./ReportPresentation";
import { reportCount, reportMoney } from "./reportValues";

const metrics = [
  ["ordersCreated", "Orders created"], ["paidOrders", "Paid orders"], ["paidRevenue", "Paid revenue"],
  ["completedOrders", "Completed orders"], ["cancelledOrders", "Cancelled orders"],
  ["newCustomers", "New customers"], ["unitsSold", "Units sold"],
];
const format = (key, value) => key === "paidRevenue" ? reportMoney(value) : reportCount(value);
const validDate = date => calendarDate(date) && date >= "1000-02-01" && date <= "9999-12-30";
const denied = error => [401, 403].includes(error.response?.status);
const methodNames = { COD: "COD", VNPAY: "VNPay", KHQR: "KHQR", VISA: "Visa" };

function Distribution({ title, description, points, empty }) {
  return <ReportPanel title={title} note={description}>
    {points.length ? <>
      <ReportBarChart points={points} category="label" metric="value" label={title} />
      <dl className="nx-report-facts">{points.map(point => <div key={point.id ?? point.label}>
        <dt>{point.label}</dt><dd>{reportCount(point.value)}</dd></div>)}</dl>
    </> : <p className="nx-report-state">{empty}</p>}
  </ReportPanel>;
}

function ReportResults({ report }) {
  const { daily, totals, period, paymentMethods, fulfillment, products } = report;
  const entries = (data, labels) => Object.entries(data).map(([key, value]) => ({ label: labels[key] ?? key, value }));
  return <>
    <h3 className="nx-admin-section-title">Results for {period.startDate} – {period.endDate} (UTC+7)</h3>
    <div className="nx-report-kpis">
      {metrics.map(([key, label]) => <div className="nx-admin-panel" key={key}><h2>{label}</h2>
        <strong>{format(key, totals[key])}</strong></div>)}
    </div>
    <div className="nx-report-pair">
      <ReportPanel title="Daily paid revenue" note="Final order totals received on each payment date, in VND.">
        <ReportBarChart points={daily} metric="paidRevenue" label="Paid revenue" money />
      </ReportPanel>
      <ReportPanel title="Daily order volume" note="All orders created on each date, including unpaid orders.">
        <ReportBarChart points={daily} metric="ordersCreated" label="Orders created" />
      </ReportPanel>
    </div>
    <ReportPanel title="Daily breakdown" note="Each row covers midnight to midnight in Vietnam.">
      <div className="nx-admin-table-scroll nx-report-table-scroll" tabIndex={0} role="region" aria-label="Daily breakdown table">
        <table className="nx-admin-table nx-report-orders">
          <thead><tr><th scope="col">Date</th>{metrics.map(([key,label]) => <th key={key} scope="col">{label}</th>)}</tr></thead>
          <tbody>{daily.map(row => <tr key={row.date}><th scope="row">{row.date}</th>
            {metrics.map(([key]) => <td key={key}>{format(key, row[key])}</td>)}</tr>)}</tbody>
          <tfoot><tr><th scope="row">Total</th>{metrics.map(([key]) => <td key={key}>{format(key, totals[key])}</td>)}</tr></tfoot>
        </table>
      </div>
    </ReportPanel>
    <div className="nx-report-pair">
      <Distribution title="Order fulfillment distribution" description="Current status of orders created in this period."
        points={entries(fulfillment, orderStatusLabels)} empty="No orders were created in this period." />
      <Distribution title="Payment method distribution" description="Paid orders grouped by payment method on the recorded payment date."
        points={entries(paymentMethods, methodNames)} empty="No payments were recorded in this period." />
    </div>
    <Distribution title="Best-selling products" description="Top five by units on paid orders. Exports include every product sold in this period."
      points={products.slice(0, 5).map(p => ({ id: p.productId, label: p.name, value: p.unitsSold }))}
      empty="No units were sold in this period." />
  </>;
}

function DailyReportView({ accountId, revision, refresh, refreshingOtherReports }) {
  const [params, setParams] = useSearchParams();
  const preference = "staff-report-period:" + accountId;
  const [saved] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(preference)) ?? {}; } catch { return {}; }
  });
  const requestedDate = params.get("endDate") ?? saved.endDate;
  const requestedDays = params.get("days") ?? saved.days;
  const days = ["1", "7", "30"].includes(requestedDays) ? requestedDays : "1";
  const endDate = validDate(requestedDate) ? requestedDate : businessDateKey(new Date());
  const key = [endDate, days, revision].join(":");
  const [view, setView] = useState({ data: null });
  const [exportState, setExportState] = useState({});
  const download = useRef(null);
  const busy = view.key !== key;
  const report = view.data;

  useEffect(() => {
    try { sessionStorage.setItem(preference, JSON.stringify({ days, endDate })); } catch { /* URL retains the selection. */ }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await dashboardApi.getDailyReport({ days, endDate }, controller.signal);
        if (!response?.success || response.data?.period?.endDate !== endDate || response.data.period.days !== Number(days)) {
          throw new Error("Unexpected daily report");
        }
        if (!controller.signal.aborted) setView({ key, data: response.data });
      } catch (error) {
        if (!controller.signal.aborted) setView(previous => ({ key, data: denied(error) ? null : previous.data,
          error: denied(error) ? "Daily report access was denied." : "Could not load the selected report. Refresh to retry." }));
      }
    }, 0);
    return () => { clearTimeout(timer); controller.abort(); download.current?.abort(); download.current = null; };
  }, [days, endDate, key, preference]);

  function select(nextDays, nextDate) {
    if (!validDate(nextDate)) return;
    const next = new URLSearchParams(params);
    next.set("days", nextDays);
    next.set("endDate", nextDate);
    setParams(next, { replace: true });
  }

  async function exportFile(type) {
    if (download.current || busy || !report || view.error) return;
    const controller = new AbortController();
    download.current = controller;
    setExportState({ key, pending: true });
    try {
      const blob = await dashboardApi.downloadDailyReport({ days, endDate, format: type }, controller.signal);
      if (controller.signal.aborted) return;
      if (!(blob instanceof Blob) || !blob.size || blob.type.includes("json")) throw new Error("Invalid export");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `daily-report-${report.period.startDate}-${endDate}.${type}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportState({ key });
    } catch (error) {
      if (!controller.signal.aborted) {
        if (denied(error)) setView({ key, data: null, error: "Daily report access was denied." });
        setExportState({ key, error: "Could not download the selected report." });
      }
    } finally {
      if (download.current === controller) download.current = null;
    }
  }
  return <ReportPanel title="Daily report" note="Select the last Vietnam calendar date to include.">
    <div className="nx-report-export">
      <div className="nx-report-field">
        <label htmlFor="nx-daily-period">Period</label>
        <select id="nx-daily-period" className="nx-admin-control" value={days} onChange={e => select(e.target.value, endDate)}>
          <option value="1">1 day</option><option value="7">7 days</option><option value="30">30 days</option>
        </select>
      </div>
      <div className="nx-report-field">
        <label htmlFor="nx-daily-end-date">End date</label>
        <input id="nx-daily-end-date" type="date" className="nx-admin-control" value={endDate}
          min="1000-02-01" max="9999-12-30" onChange={e => select(days, e.target.value)} />
      </div>
      <button className="nx-admin-button nx-report-secondary" disabled={busy || refreshingOtherReports} onClick={refresh}>
        <FiRefreshCcw aria-hidden="true" /> Refresh reports</button>
      {["csv","xlsx"].map(type => <button key={type} className="nx-admin-button nx-report-secondary"
        disabled={busy || !report || Boolean(view.error) || (exportState.key === key && exportState.pending)}
        onClick={() => void exportFile(type)}><FiDownload aria-hidden="true" /> Export {type === "csv" ? "CSV" : "Excel"}</button>)}
    </div>
    {busy && <p role="status" className="nx-report-muted">{report ? "Updating the selected report…" : "Loading daily report…"}</p>}
    {!busy && view.error && <p role="alert" className="nx-report-notice">{view.error} {report && "Showing the last successful report below."}</p>}
    {exportState.key === key && exportState.error && <p role="alert" className="nx-report-notice">{exportState.error}</p>}
    <p className="nx-report-muted">Orders and new customers use creation dates. Paid orders, revenue and units use the payment date.
      Completions use the recorded completion date. Cancellations include recorded reservation expiries.
      Historical events without a recorded timestamp are excluded.</p>
    {report && <ReportResults report={report} />}
  </ReportPanel>;
}

export default function DailyReport(props) {
  const { user } = useAuth();
  return user ? <DailyReportView key={user.role + ":" + user.id} accountId={user.id} {...props} /> : null;
}
