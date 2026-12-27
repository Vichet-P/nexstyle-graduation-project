import { useId, useLayoutEffect, useRef, useState } from "react";
import { FiImage } from "react-icons/fi";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { calendarDate } from "../../../utils/businessTime";
import { reportMoney, reportNumber } from "./reportValues";

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const utcDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

export function ReportPanel({ title, note, action, anchor, children }) {
  const id = useId();
  return (
    <section className="nx-admin-panel nx-report-panel" id={anchor} aria-labelledby={id}>
      <header className="nx-report-panel-heading">
        <div>
          <h2 className="nx-admin-section-title" id={id}>{title}</h2>
          {note && <p className="nx-report-muted">{note}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export function ReportFacts({ entries }) {
  return (
    <dl className="nx-report-facts">
      {entries.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

export function ReportRows({ rows, empty, children }) {
  if (!Array.isArray(rows)) return <p className="nx-report-state">Data unavailable.</p>;
  if (!rows.length) return <p className="nx-report-state">{empty}</p>;
  return children;
}

export function ReportImage({ src }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="nx-report-thumb">
      {src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} /> :
        <FiImage role="img" aria-label="No product photograph" />}
    </span>
  );
}

function dailyPoints(source) {
  if (!source || typeof source !== "object" || Array.isArray(source)) return null;
  return Object.entries(source).sort(([left], [right]) => left.localeCompare(right))
    .filter(([date]) => calendarDate(date))
    .map(([date, amount]) => ({ date, revenue: reportNumber(amount) }));
}

export function ReportBarChart({ points, metric = "revenue", category = "date", label = "Paid revenue", money = false, allZero = points.every(row => row[metric] === 0) }) {
  const wrapper = useRef(null);
  const [size, setSize] = useState(null);

  useLayoutEffect(() => {
    const element = wrapper.current;
    const measure = (rect) => {
      const width = Math.floor(rect.width);
      const height = Math.floor(rect.height);
      setSize((current) => {
        if (width <= 0 || height <= 0) return null;
        return current?.width === width && current.height === height ? current : { width, height };
      });
    };

    measure(element.getBoundingClientRect());
    const observer = new ResizeObserver(([entry]) => measure(entry.contentRect));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="nx-report-chart" ref={wrapper}>
      {size && (
        <BarChart width={size.width} height={size.height} data={points} margin={{ top: 10, right: 8, bottom: 2, left: 1 }} accessibilityLayer>
          <CartesianGrid stroke="#e4e4e7" vertical={false} />
          <XAxis dataKey={category} interval="preserveStartEnd" minTickGap={16}
            tickFormatter={category === "date" ? date => utcDate.format(calendarDate(date)) : undefined} tick={{ fontSize: 11, fill: "#52525b" }}
            tickLine={false} axisLine={false} />
          <YAxis width={46} tickCount={5} allowDecimals={false} domain={allZero ? [0, 1] : [0, "auto"]}
            tickFormatter={(value) => compact.format(value)} tick={{ fontSize: 11, fill: "#52525b" }} tickLine={false} axisLine={false} />
          <Tooltip formatter={(value) => [money ? reportMoney(value) : value, label]} cursor={{ fill: "#f4f4f5" }} />
          <Bar dataKey={metric} name={label} fill="#515c79" maxBarSize={34} radius={[3, 3, 0, 0]} isAnimationActive={false} />
        </BarChart>
      )}
    </div>
  );
}

export function RevenueTrend({ data, days, onDays }) {
  const points = dailyPoints(days === "7" ? data?.charts?.last7Days : data?.charts?.last30Days);
  const total = days === "7" ? data?.summary?.revenueLast7Days : data?.summary?.revenueLast30Days;
  const knownValues = points?.filter(({ revenue }) => revenue !== null) ?? [];
  const allZero = knownValues.length > 0 && knownValues.length === points.length &&
    knownValues.every(({ revenue }) => revenue === 0);
  const missingPoints = Boolean(points?.some(({ revenue }) => revenue === null));
  return (
    <ReportPanel title="Paid revenue trend" note="Rolling 24-hour days by order creation time. Daily buckets use Vietnam time (UTC+7)."
      action={<div className="nx-report-field">
        <label htmlFor="nx-report-window">Revenue window</label>
        <select id="nx-report-window" className="nx-admin-control" value={days} onChange={(event) => onDays(event.target.value)}>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
        </select>
      </div>}>
      <div className="nx-report-trend-total">
        <strong>{reportMoney(total)}</strong>
        <span className="nx-report-muted">Paid-order total · last {days} days</span>
      </div>
      {knownValues.length > 0 && (
        <figure className="nx-report-figure" aria-label={`Daily paid revenue for the last ${days} days`}>
          <figcaption>VND · Dates returned by the report</figcaption>
          <ReportBarChart points={points} allZero={allZero} money />
        </figure>
      )}
      {points && reportNumber(total) === 0 && (allZero || points.length === 0) ? (
        <p className="nx-report-state">No paid revenue was recorded in this window.</p>
      ) : !points || knownValues.length === 0 ? (
        <p className="nx-report-state">Daily revenue data is unavailable.</p>
      ) : allZero ? (
        <p className="nx-report-muted">The returned daily values are all zero.</p>
      ) : missingPoints ? (
        <p className="nx-report-muted">Some daily values are unavailable. They appear blank in the chart.</p>
      ) : null}
      {points?.length > 0 && (
        <details className="nx-report-daily">
          <summary>View daily values</summary>
          <table className="nx-admin-table">
            <thead><tr><th scope="col">Business date (UTC+7)</th><th scope="col">Paid revenue</th></tr></thead>
            <tbody>{points.map(({ date, revenue }) => (
              <tr key={date}><th scope="row">{date}</th><td>{reportMoney(revenue)}</td></tr>
            ))}</tbody>
          </table>
        </details>
      )}
    </ReportPanel>
  );
}
