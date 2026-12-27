import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { FiDownload, FiRefreshCcw } from "react-icons/fi";
import { dashboardApi } from "../../api/dashboardApi";
import { orderDate, orderStatusLabels, paymentStatusLabels } from "../../utils/orderPresentation";
import { lowStockRange } from "../../utils/stockStatus";
import {
  ReportFacts, ReportImage, ReportPanel, ReportRows, RevenueTrend,
} from "../../components/admin/reports/ReportPresentation";
import { reportCount, reportMoney, reportNumber } from "../../components/admin/reports/reportValues";
import DailyReport from "../../components/admin/reports/DailyReport";
import "./admin-reports.css";

const datasets = [
  ["overview", "order and product overview", dashboardApi.getOverview],
  ["revenue", "revenue trend", dashboardApi.getRevenueTrends],
  ["inventory", "inventory", dashboardApi.getInventoryAnalytics],
  ["categories", "category sales", dashboardApi.getSalesByCategory],
  ["customers", "customer activity", dashboardApi.getCustomerAnalytics],
  ["staff", "daily order activity", dashboardApi.getStaffDashboard],
];

const exportFormats = { csv: ["CSV", "csv"], excel: ["Excel", "xlsx"], pdf: ["PDF", "pdf"] };
const exportPeriods = { today: "Today", month: "This month", year: "This year", all: "All time" };
const statusTones = {
  pending: "warning", preparing: "info", shipped: "info", completed: "success", cancelled: "error",
};

function ExportPanel() {
  const [type, setType] = useState("sales");
  const [format, setFormat] = useState("csv");
  const [period, setPeriod] = useState("month");
  const [downloading, setDownloading] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const lock = useRef(false);

  async function download(event) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setDownloading(true);
    setFeedback(null);
    try {
      const file = await dashboardApi.exportReport({ type, format, period: type === "sales" ? period : undefined });
      if (!(file instanceof Blob) || file.type.includes("json")) throw new Error("Invalid report download");
      const suffix = type === "sales" && period !== "all" ? `-${period}` : "";
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${type}-report${suffix}.${exportFormats[format][1]}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setFeedback({ message: "Report downloaded." });
    } catch {
      setFeedback({ failed: true, message: "Could not download the report. Try again." });
    } finally {
      lock.current = false;
      setDownloading(false);
    }
  }

  return (
    <ReportPanel title="Export reports" anchor="nx-report-export">
      <form onSubmit={download}>
        <fieldset className="nx-report-export" disabled={downloading} aria-label="Report export options">
          <div className="nx-report-field">
            <label htmlFor="nx-export-type">Report type</label>
            <select id="nx-export-type" className="nx-admin-control" value={type} onChange={(event) => { setType(event.target.value); setFeedback(null); }}>
              <option value="sales">Sales</option><option value="inventory">Inventory</option><option value="customers">Customers</option>
            </select>
          </div>
          <div className="nx-report-field">
            <label htmlFor="nx-export-format">Format</label>
            <select id="nx-export-format" className="nx-admin-control" value={format} onChange={(event) => setFormat(event.target.value)}>
              {Object.entries(exportFormats).map(([value, [label]]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </div>
          {type === "sales" && <div className="nx-report-field">
            <label htmlFor="nx-export-period">Sales export period</label>
            <select id="nx-export-period" className="nx-admin-control" value={period} onChange={(event) => setPeriod(event.target.value)}>
              {Object.entries(exportPeriods).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </div>}
          <button type="submit" className="nx-admin-button nx-admin-button--primary" aria-describedby="nx-export-scope">
            <FiDownload aria-hidden="true" /> {downloading ? "Downloading…" : "Download report"}
          </button>
        </fieldset>
      </form>
      <p id="nx-export-scope" className="nx-report-muted">
        {type === "sales" ? "All paid orders created in the selected export period. Calendar periods and exported dates use Vietnam time (UTC+7)."
          : type === "customers" ? "Full customer export, including email and phone."
            : "Full product inventory export using current product stock."}
      </p>
      {feedback && <p className="nx-report-notice" data-tone={feedback.failed ? "error" : "success"}
        role={feedback.failed ? "alert" : "status"}>{feedback.message}</p>}
    </ReportPanel>
  );
}

function Summary({ overview }) {
  const kpis = overview?.kpis;
  const metrics = [
    ["Paid-order revenue", reportMoney(kpis?.totalRevenue), "All recorded paid orders"],
    ["Orders", reportCount(kpis?.totalOrders), "All payment and fulfillment statuses"],
    ["Paid revenue per order", reportMoney(kpis?.avgOrderValue), "Paid revenue divided by all orders"],
    ["Registered customers", reportCount(kpis?.totalCustomers), "Accounts with the customer role"],
  ];
  return (
    <section className="nx-report-kpis" aria-label="All-time and current summary">
      {metrics.map(([label, value, note]) => <div className="nx-admin-panel" key={label}>
        <h2>{label}</h2><strong>{value}</strong><p className="nx-report-muted">{note}</p>
      </div>)}
    </section>
  );
}

function OrderFlow({ counts, staff }) {
  const largest = Math.max(1, ...Object.keys(statusTones).map((key) => reportNumber(counts?.[key]) ?? 0));
  return (
    <ReportPanel title="Order fulfillment" note="All orders grouped by current fulfillment status.">
      <dl className="nx-report-bars">
        {Object.entries(statusTones).map(([key, tone]) => {
          const count = reportNumber(counts?.[key]);
          return <div key={key}>
            <dt>{orderStatusLabels[key.toUpperCase()]}</dt><dd>{reportCount(count)}</dd>
            {count !== null && <div aria-hidden="true" className="nx-report-track">
              <span data-tone={tone} style={{ width: `${count / largest * 100}%` }} />
            </div>}
          </div>;
        })}
      </dl>
      <div className="nx-report-subsection">
        <h3>Orders updated today</h3>
        <ReportFacts entries={[
          ["Currently completed", reportCount(staff?.completedToday)],
          ["Currently cancelled", reportCount(staff?.cancelledToday)],
        ]} />
        <p className="nx-report-muted">Uses the order’s last update and the Vietnam calendar day (UTC+7).</p>
      </div>
    </ReportPanel>
  );
}

function SalesPerformance({ categories, products }) {
  const maxRevenue = (categories ?? []).reduce((max, item) => Math.max(max, reportNumber(item.revenue) ?? 0), 1);
  return (
    <div className="nx-report-pair">
      <ReportPanel title="Sales by category" note="Saved line prices × quantities on paid orders, grouped by current product category.">
        <ReportRows rows={categories} empty="No category sales were returned.">
          <ul className="nx-report-rank">{categories?.map((item) => (
            <li key={item.category}>
              <div><strong>{item.category}</strong><strong>{reportMoney(item.revenue)}</strong></div>
              <p className="nx-report-muted">Units sold · {reportCount(item.unitsSold)}</p>
              {reportNumber(item.revenue) !== null && <div className="nx-report-track" aria-hidden="true">
                <span style={{ width: `${reportNumber(item.revenue) / maxRevenue * 100}%` }} />
              </div>}
            </li>
          ))}</ul>
        </ReportRows>
      </ReportPanel>
      <ReportPanel title="Top-selling products" note="Server ranking by units on paid orders.">
        <ReportRows rows={products} empty="No paid product sales were returned.">
          <ol className="nx-report-list">{products?.map((product, index) => (
            <li key={product.productId}>
              <span className="nx-report-muted">{index + 1}</span>
              <ReportImage key={product.image} src={product.image} />
              <div><strong>{product.productName || "Product"}</strong><p className="nx-report-muted">ID {product.productId}</p></div>
              <strong>{reportCount(product.unitsSold)} units</strong>
            </li>
          ))}</ol>
        </ReportRows>
      </ReportPanel>
    </div>
  );
}

function Inventory({ data, lowStock }) {
  const healthy = reportNumber(data?.healthyStockPercentage);
  return (
    <ReportPanel title="Inventory snapshot" note="Current product-level stock across the catalog.">
      <ReportFacts entries={[
        ["Units in stock", reportCount(data?.totalUnits)],
        ["Stock health", healthy === null ? "Unavailable" : `${healthy}%`],
        ["Out of stock", reportCount(data?.outOfStockItems)],
        [`Low stock (${lowStockRange})`, reportCount(data?.lowStockItems)],
      ]} />
      <div className="nx-report-subsection">
        <h3>Products to check</h3>
        <ReportRows rows={lowStock} empty="No low or out-of-stock products.">
          <ul className="nx-report-list nx-report-list--compact">
            {lowStock?.map((item) => <li key={item.id}>
              <div><strong>{item.name}</strong><p className="nx-report-muted">{item.category}</p></div>
              <strong>{reportCount(item.stock)} units</strong>
            </li>)}
          </ul>
        </ReportRows>
      </div>
    </ReportPanel>
  );
}

function Customers({ data, latest }) {
  return (
    <ReportPanel title="Customer activity" note="Current balances and all-time paid-order totals.">
      <ReportFacts entries={[
        ["Registered customers", reportCount(data?.totalCustomers)],
        ["Accounts with orders", reportCount(data?.activeCustomers)],
        ["Current customer point balances", reportCount(data?.totalRewardPointsIssued)],
      ]} />
      <div className="nx-report-subsection">
        <h3>Top accounts by paid-order total</h3>
        <ReportRows rows={data?.topCustomers} empty="No accounts had paid orders.">
          <ul className="nx-report-list nx-report-list--compact">
            {data?.topCustomers?.map((item) => <li key={item.id}>
              <div><strong>{item.name}</strong><p className="nx-report-muted">ID {item.id}</p></div>
              <strong>{reportMoney(item.totalSpent)}</strong>
            </li>)}
          </ul>
        </ReportRows>
      </div>
      <div className="nx-report-subsection">
        <h3>Latest customer registrations</h3>
        <ReportRows rows={latest} empty="No customer registrations were returned.">
          <ul className="nx-report-list nx-report-list--compact">
            {latest?.map((account) => <li key={account.id}>
              <strong>{account.name}</strong><span>{orderDate(account.createdAt)}</span>
            </li>)}
          </ul>
        </ReportRows>
      </div>
    </ReportPanel>
  );
}

function RecentOrders({ orders, ordersPath }) {
  return (
    <ReportPanel title="Recent orders" note="Latest orders across all statuses.">
      <ReportRows rows={orders} empty="No recent orders were returned.">
        <div className="nx-admin-table-scroll nx-report-table-scroll" tabIndex={0} role="region" aria-label="Recent orders table">
          <table className="nx-admin-table nx-report-orders">
            <thead><tr>{["Order", "Customer", "Fulfillment", "Payment", "Order total", "Placed"].map((column) => (
              <th scope="col" key={column}>{column}</th>
            ))}</tr></thead>
            <tbody>{orders?.map((order) => <tr key={order.id}>
              <th scope="row">{ordersPath ? <Link to={`${ordersPath}?orderId=${order.id}`}>#{order.id}</Link> : `#${order.id}`}</th>
              <td>{order.customerName || "Unavailable"}</td>
              <td><span className="nx-admin-status">{orderStatusLabels[order.status] ?? order.status ?? "Unavailable"}</span></td>
              <td><span className={`nx-admin-status${order.paymentStatus === "PAID" ? " nx-admin-status--success" :
                order.paymentStatus === "FAILED" ? " nx-admin-status--error" : ""}`}>
                {paymentStatusLabels[order.paymentStatus] ?? order.paymentStatus ?? "Unavailable"}
              </span></td>
              <td>{reportMoney(order.totalAmount)}</td><td>{orderDate(order.createdAt)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </ReportRows>
    </ReportPanel>
  );
}

function Engagement({ signals }) {
  const groups = [
    ["Views", signals?.mostViewedProducts],
    ["Wishlist events", signals?.mostWishlistedProducts],
    ["Purchase events", signals?.mostRecommendedProducts],
  ];
  return (
    <ReportPanel title="Product interactions" note="Top products by recorded events for each action.">
      <div className="nx-report-signal-grid">
        {groups.map(([title, entries]) => <section key={title}>
          <h3>{title}</h3>
          <ReportRows rows={entries} empty="No events were returned.">
            <ul className="nx-report-list nx-report-list--compact">
              {entries?.map((product) => <li key={product.productId}>
                <div><strong>{product.productName}</strong><p className="nx-report-muted">ID {product.productId}</p></div>
                <strong>{reportCount(product.count)}</strong>
              </li>)}
            </ul>
          </ReportRows>
        </section>)}
      </div>
    </ReportPanel>
  );
}

export default function AdminReports({ workspace = "admin", orderAccess = true }) {
  const [result, setResult] = useState({ reports: {}, failed: [], revision: -1 });
  const [revision, setRevision] = useState(0);
  const [days, setDays] = useState("7");

  useEffect(() => {
    let ignore = false;
    Promise.allSettled(datasets.map(async ([key, , request]) => {
      const response = await request();
      const data = response?.data;
      if (!response?.success || !data || typeof data !== "object" ||
          Array.isArray(data) !== (key === "categories")) throw new Error("Invalid report response");
      return [key, data];
    })).then((results) => {
      if (ignore) return;
      const reports = Object.fromEntries(results.filter((item) => item.status === "fulfilled").map((item) => item.value));
      const failed = datasets.filter((_, index) => results[index].status === "rejected");
      setResult((previous) => ({ reports: { ...previous.reports, ...reports }, failed, revision }));
    });
    return () => { ignore = true; };
  }, [revision]);

  const loading = result.revision !== revision;
  const reports = result.reports;
  const hasReports = Object.keys(reports).length > 0;
  const initial = loading && !hasReports;
  const stale = result.failed.filter(([key]) => Object.hasOwn(reports, key));
  const unavailable = result.failed.filter(([key]) => !Object.hasOwn(reports, key));
  const refresh = () => setRevision((value) => value + 1);

  return (
    <div className="nx-admin-reports">
      <header className="nx-report-header">
        <div>
          <h1 className="nx-admin-page-title">Analytics &amp; Reports</h1>
          <p className="nx-report-muted">Review paid sales, fulfillment, inventory and customer activity.</p>
        </div>
        <div className="nx-admin-toolbar">
          {workspace !== "staff" && <button type="button" className="nx-admin-button nx-report-secondary" disabled={loading} onClick={refresh}>
            <FiRefreshCcw aria-hidden="true" /> Refresh reports
          </button>}
          <a className="nx-admin-button nx-report-secondary" href="#nx-report-export"><FiDownload aria-hidden="true" /> Export</a>
        </div>
      </header>
      {workspace === "staff" && <DailyReport revision={revision} refresh={refresh} refreshingOtherReports={loading} />}
      {loading && <p className="nx-report-notice" role="status">{initial ? "Loading reports…" : "Refreshing reports…"}</p>}
      {!loading && result.failed.length > 0 && (
        <div className="nx-report-notice" data-tone="error">
          <div role="alert">
            <strong>{hasReports ? "Some report data could not load." : "Could not load reports."}</strong>
            {stale.length > 0 && <p>Last available data shown for {stale.map(([, label]) => label).join(", ")}.</p>}
            {unavailable.length > 0 && hasReports && <p>Unavailable sections: {unavailable.map(([, label]) => label).join(", ")}.</p>}
          </div>
          <button type="button" className="nx-admin-button nx-report-secondary" onClick={refresh}>Retry reports</button>
        </div>
      )}

      {hasReports && <>
        <Summary overview={reports.overview} />
        <div className="nx-report-analysis">
          <RevenueTrend data={reports.revenue} days={days} onDays={setDays} />
          <OrderFlow counts={reports.overview?.orderOverview} staff={reports.staff} />
        </div>
        <SalesPerformance categories={reports.categories} products={reports.overview?.productOverview?.bestSellingProducts} />
        <div className="nx-report-pair">
          <Inventory data={reports.inventory} lowStock={reports.overview?.productOverview?.lowStockProducts} />
          <Customers data={reports.customers} latest={reports.overview?.customerOverview?.newCustomers} />
        </div>
        <RecentOrders orders={reports.overview?.recentOrders} ordersPath={orderAccess ? `/${workspace}/orders` : null} />
        <Engagement signals={reports.overview?.recommendationOverview} />
      </>}
      <ExportPanel />
    </div>
  );
}
