import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowUpRight, Banknote, Package, RefreshCw, ShoppingBag, Truck, Users } from "lucide-react";
import { dashboardApi } from "../../api/dashboardApi";
import { promoApi } from "../../api/promoApi";
import { formatCurrency } from "../../utils/formatCurrency";
import { BUSINESS_TIME_ZONE } from "../../utils/businessTime";
import { classifyStock, lowStockRange, stockStates } from "../../utils/stockStatus";
import "./dashboard.css";

const number = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const date = new Intl.DateTimeFormat("en-GB", { timeZone: BUSINESS_TIME_ZONE, day: "numeric", month: "short", year: "numeric" });
const time = new Intl.DateTimeFormat("en-GB", { timeZone: BUSINESS_TIME_ZONE, hour: "2-digit", minute: "2-digit" });
const apiOrigin = (import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api").replace(/\/api\/?$/, "");
const missing = "Unavailable";

const isNumber = value => (typeof value === "number" || (typeof value === "string" && value.trim() !== "")) &&
  Number.isFinite(Number(value));
const count = value => isNumber(value) ? number.format(Number(value)) : missing;
const money = value => isNumber(value) ? formatCurrency(value) : missing;
const timestamp = value => value ? new Date(value).getTime() : NaN;
const formatDate = value => Number.isFinite(timestamp(value)) ? date.format(new Date(value)) : "";
const label = value => value ? value.toLowerCase().replaceAll("_", " ").replace(/^./, char => char.toUpperCase()) : missing;

function mediaUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value, apiOrigin + "/");
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function Thumbnail({ image }) {
  const url = mediaUrl(image);
  const [failed, setFailed] = useState(null);
  return (
    <span className="nx-dash-thumb">
      {url && url !== failed ? <img src={url} alt="" loading="lazy" onError={() => setFailed(url)} /> :
        <Package size={16} aria-hidden="true" />}
    </span>
  );
}

function Panel({ title, note, to, action, children }) {
  return (
    <section className="nx-admin-panel nx-dash-panel" aria-label={title}>
      <header className="nx-dash-panel-head">
        <div><h2 className="nx-admin-section-title">{title}</h2>{note && <p>{note}</p>}</div>
        {to && <Link to={to} className="nx-dash-link">{action}<ArrowUpRight size={14} aria-hidden="true" /></Link>}
      </header>
      {children}
    </section>
  );
}

function Badge({ tone, children }) {
  return <span className={`nx-dash-badge${tone ? " is-" + tone : ""}`}>{children}</span>;
}

function State({ children }) {
  return <p className="nx-admin-state nx-dash-state">{children}</p>;
}

function MetricCards({ kpis }) {
  const cards = [
    ["Total revenue", money(kpis?.totalRevenue), "Total value of paid orders", Banknote],
    ["Total orders", count(kpis?.totalOrders), "Orders across all statuses", ShoppingBag],
    ["Total customers", count(kpis?.totalCustomers), "Registered customer accounts", Users],
    ["Pending delivery", count(kpis?.pendingOrders), "Orders with pending status", Truck],
  ];
  return (
    <section className="nx-dash-kpis" aria-label="Key metrics">
      {cards.map(([title, value, note, Icon]) => (
        <article key={title} className="nx-admin-panel nx-dash-kpi">
          <div><h2>{title}</h2><Icon size={18} aria-hidden="true" /></div>
          <p className="nx-dash-value">{value}</p>
          <p>{note}</p>
        </article>
      ))}
    </section>
  );
}

function RevenuePanel({ sales }) {
  const source = sales?.chart;
  const valid = Array.isArray(source) && source.every(point =>
    typeof (point?.label || point?.date) === "string" && isNumber(point.revenue ?? point.income),
  );
  const points = valid ? source.map(point => ({
    day: point.label || point.date, revenue: Number(point.revenue ?? point.income),
  })) : [];
  const zero = points.length > 0 && points.every(point => point.revenue === 0);
  return (
    <Panel title="Revenue Overview" note="Paid orders grouped by order creation date">
      <dl className="nx-dash-periods">
        {[["Today", sales?.todayRevenue], ["Last 7 calendar days", sales?.weekRevenue], ["This month", sales?.monthRevenue]].map(([period, value]) => (
          <div key={period}><dt>{period}</dt><dd>{money(value)}</dd></div>
        ))}
      </dl>
      {points.length ? (
        <>
          <figure className="nx-dash-figure" aria-label="Daily paid-order revenue">
            <figcaption>Last 14 calendar days <span>VND · UTC+7</span></figcaption>
            <ResponsiveContainer className="nx-dash-chart" width="100%" height={228} minWidth={0}>
              <AreaChart data={points} margin={{ top: 12, bottom: 2, left: 0, right: 10 }} accessibilityLayer>
                <CartesianGrid stroke="#e4e4e7" vertical={false} />
                <XAxis dataKey="day" interval="preserveStartEnd" minTickGap={14} tick={{ fill: "#62626b", fontSize: 11 }}
                  axisLine={false} tickLine={false} />
                <YAxis width={49} tickFormatter={value => compact.format(value)} tick={{ fill: "#62626b", fontSize: 11 }}
                  axisLine={false} tickLine={false} allowDecimals={false} domain={zero ? [0, 1] : [0, "auto"]} />
                <Tooltip formatter={value => [money(value), "Revenue"]} cursor={{ stroke: "#a1a1aa" }} />
                <Area type="linear" dataKey="revenue" name="Revenue" fill="#e8e9f4" stroke="#474877"
                  strokeWidth={2} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
            {zero && <p className="nx-dash-note">No paid revenue was recorded in this period.</p>}
          </figure>
          <details className="nx-dash-chart-data">
            <summary>View daily values</summary>
            <table className="nx-admin-table">
              <thead><tr><th scope="col">Date</th><th scope="col">Revenue</th></tr></thead>
              <tbody>{points.map(({ day, revenue }, index) => <tr key={index}><th scope="row">{day}</th><td>{money(revenue)}</td></tr>)}</tbody>
            </table>
          </details>
        </>
      ) : <State>{valid ? "No daily revenue entries were returned." : "Daily revenue data is unavailable."}</State>}
    </Panel>
  );
}

function TopProducts({ products }) {
  return (
    <Panel title="Top-selling products" note="Ranked by units in paid orders" to="/admin/products" action="Products">
      {!Array.isArray(products) || !products.length ? (
        <State>{Array.isArray(products) ? "No paid product sales yet." : "Product sales data is unavailable."}</State>
      ) : (
        <table className="nx-admin-table nx-dash-ranked">
          <thead><tr><th scope="col">Rank</th><th scope="col">Product</th><th scope="col">Units sold</th></tr></thead>
          <tbody>{products.map((product, index) => (
            <tr key={product.productId ?? product.id ?? index}>
              <td>{index + 1}</td>
              <th scope="row">
                <div className="nx-dash-product">
                  <Thumbnail image={product.image} />
                  <span>{product.productName || product.name || "Product"}</span>
                </div>
              </th>
              <td>{count(product.unitsSold ?? product.count)}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </Panel>
  );
}

function promoStatus(promo, now) {
  if (promo.isActive === false) return ["Disabled"];
  if (promo.isActive !== true) return ["Unavailable"];
  if (timestamp(promo.startDate) > now) return ["Upcoming", "info"];
  if (timestamp(promo.endDate) < now) return ["Expired"];
  if (Number(promo.usageLimit) > 0 && Number(promo.usageCount) >= Number(promo.usageLimit)) return ["Used"];
  return ["Active", "success"];
}

function promoDiscount({ discountType, discountValue }) {
  if (discountType === "FREE_SHIPPING") return "Free shipping";
  if (!isNumber(discountValue)) return missing;
  if (["PERCENT", "PERCENTAGE"].includes(discountType)) return `${count(discountValue)}% off`;
  if (["FIXED", "FIXED_AMOUNT"].includes(discountType)) return `${money(discountValue)} off`;
  return missing;
}

function Promotions({ promos, failed, loadedAt }) {
  return (
    <Panel title="Promotions" note="Latest promo codes" to="/admin/promos" action="Manage">
      {failed && <p className="nx-dash-error" role="alert">
        {promos === null ? "Promotions could not load. Refresh to try again." : "Promotions could not refresh. Showing the last available data."}
      </p>}
      {promos?.length ? (
        <ul className="nx-dash-list">
          {promos.slice(0, 5).map(promo => {
            const [status, tone] = promoStatus(promo, loadedAt);
            const limited = isNumber(promo.usageLimit) && Number(promo.usageLimit) > 0;
            const used = isNumber(promo.usageCount) && Number(promo.usageCount) >= 0;
            const usage = used ? `${count(promo.usageCount)}${limited ? " / " + count(promo.usageLimit) : ""} uses` : "";
            const dateText = status === "Upcoming" ? formatDate(promo.startDate) : formatDate(promo.endDate);
            const prefix = status === "Upcoming" ? "Starts" : status === "Expired" ? "Ended" : "Ends";
            return (
              <li key={promo.id ?? promo.code} className="nx-dash-offer">
                <div className="nx-dash-row-head"><strong>{promo.code}</strong><Badge tone={tone}>{status}</Badge></div>
                <p>{promoDiscount(promo)}{dateText && <span> · {prefix} {dateText}</span>}</p>
                {used && <div className="nx-dash-usage">
                  {limited && <progress max={Number(promo.usageLimit)} value={Number(promo.usageCount)} aria-label={`${promo.code} usage: ${usage}`} />}
                  <span>{usage}</span>
                </div>}
              </li>
            );
          })}
        </ul>
      ) : promos !== null && <State>No promotions to show.</State>}
    </Panel>
  );
}

function RecentOrders({ orders }) {
  return (
    <Panel title="Recent orders" note="Latest orders across all statuses" to="/admin/orders" action="Orders">
      {orders?.length ? (
        <ul className="nx-dash-list">
          {orders.map(order => (
            <li key={order.id} className="nx-dash-row">
              <div>
                <Link className="nx-dash-row-link" to={`/admin/orders?orderId=${encodeURIComponent(order.id)}`}>#{order.id}</Link>
                <p>{order.customerName}{formatDate(order.createdAt) && ` · ${formatDate(order.createdAt)}`}</p>
              </div>
              <div className="nx-dash-row-end">
                <strong>{money(order.totalAmount)}</strong>
                <Badge tone={order.status === "PENDING" ? "warning" : order.status === "COMPLETED" ? "success" : undefined}>{label(order.status)}</Badge>
              </div>
            </li>
          ))}
        </ul>
      ) : <State>{Array.isArray(orders) ? "No recent orders." : "Recent order data is unavailable."}</State>}
    </Panel>
  );
}

function InventoryAlerts({ products }) {
  return (
    <Panel title="Inventory alerts" note={`Product stock of 0 units or ${lowStockRange}`} to="/admin/inventory" action="Inventory">
      {products?.length ? (
        <ul className="nx-dash-list">
          {products.map(product => {
            const status = classifyStock(product.stock);
            const [label, tone] = stockStates[status];
            return (
              <li key={product.id} className="nx-dash-row">
                <strong>{product.name}</strong>
                <Badge tone={tone}>
                  {label}{status === "LOW_STOCK" && ` · ${count(product.stock)} units`}
                </Badge>
              </li>
            );
          })}
        </ul>
      ) : <State>{Array.isArray(products) ? "No low or out-of-stock products." : "Inventory data is unavailable."}</State>}
    </Panel>
  );
}

export default function AdminDashboard() {
  const [data, setData] = useState({ overview: null, promos: null, overviewFailed: false, promosFailed: false, updated: null, promosUpdated: null });
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const request = useRef(null);

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      request.current ??= Promise.allSettled([dashboardApi.getOverview(), promoApi.getPromos()]);
      const [overview, promos] = await request.current;
      if (ignore) return;
      request.current = null;
      const dashboard = overview.value?.data ?? overview.value;
      const overviewOk = overview.status === "fulfilled" && overview.value?.success !== false &&
        dashboard?.kpis && typeof dashboard.kpis === "object";
      const codes = promos.value?.promos ?? promos.value?.data?.promos;
      const promosOk = promos.status === "fulfilled" && promos.value?.success !== false && Array.isArray(codes);
      const updated = new Date();
      setData(previous => ({
        overview: overviewOk ? dashboard : previous.overview,
        promos: promosOk ? codes : previous.promos,
        overviewFailed: !overviewOk, promosFailed: !promosOk,
        updated: overviewOk ? updated : previous.updated,
        promosUpdated: promosOk ? updated.getTime() : previous.promosUpdated,
      }));
      setLoading(false);
    };
    load();
    return () => { ignore = true; };
  }, [attempt]);

  function refresh() {
    if (loading) return;
    setLoading(true);
    setAttempt(value => value + 1);
  }

  const { overview, promos, overviewFailed, promosFailed, updated, promosUpdated } = data;
  return (
    <div className="nx-dash">
      <header className="nx-admin-toolbar nx-dash-heading">
        <div><h1 className="nx-admin-page-title">Dashboard</h1><p>Review revenue, orders, and catalog activity.</p></div>
        <div className="nx-dash-refresh">
          {updated && <p>Updated <time dateTime={updated.toISOString()}>{time.format(updated)} UTC+7</time></p>}
          <button className="nx-admin-button nx-admin-button--primary" type="button" onClick={refresh} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" />{loading && attempt > 0 ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </header>
      {loading && <p className="nx-dash-note" role="status">{attempt > 0 ? "Refreshing dashboard…" : "Loading dashboard…"}</p>}
      {overviewFailed && <p className="nx-dash-error" role="alert">
        {overview ? "Dashboard data could not refresh. Showing the last available data." : "Dashboard data could not load. Refresh to try again."}
      </p>}
      {overview && <MetricCards kpis={overview.kpis} />}
      <div className="nx-dash-panels">
        {overview && (
          <div className="nx-dash-stack">
            <RevenuePanel sales={overview.salesOverview} />
            <TopProducts products={overview.productOverview?.bestSellingProducts} />
            <RecentOrders orders={overview.recentOrders} />
          </div>
        )}
        {(overview || promos || promosFailed) && (
          <div className="nx-dash-stack">
            {(promos || promosFailed) && <Promotions promos={promos} failed={promosFailed} loadedAt={promosUpdated} />}
            {overview && <InventoryAlerts products={overview.productOverview?.lowStockProducts} />}
          </div>
        )}
      </div>
    </div>
  );
}
