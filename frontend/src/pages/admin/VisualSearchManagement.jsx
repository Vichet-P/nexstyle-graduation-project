import { BUSINESS_TIME_ZONE } from "../../utils/businessTime";
import { useRef } from "react";
import { Link } from "react-router";
import { ArrowUpRight, Camera, Database, Images, RefreshCw } from "lucide-react";
import { isIndexBusy, useVisualIndexStatus } from "../../components/admin/visual-search/useVisualIndexStatus";
import "./admin-visual-search.css";

const integer = new Intl.NumberFormat();
const percent = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 });
const timestamp = new Intl.DateTimeFormat(undefined, { timeZone: BUSINESS_TIME_ZONE, dateStyle: "medium", timeStyle: "short" });
const isCount = value => Number.isInteger(value) && value >= 0;
const count = value => isCount(value) ? integer.format(value) : "Unavailable";
const time = value => value && Number.isFinite(Date.parse(value)) ? timestamp.format(new Date(value)) : "Unavailable";
const jobStates = {
  idle: ["No job in this session", ""],
  queued: ["Starting", "info"],
  running: ["Running", "info"],
  succeeded: ["Completed", "success"],
  failed: ["Failed", "error"],
};
const jobErrors = new Map([
  ["Refresh exceeded its five-minute budget. The previous index was preserved.", "The refresh exceeded its time limit. Check the index status before retrying."],
  ["The existing index is invalid. Restore a verified index before refreshing.", "The existing index is invalid. Ask an operator to restore a verified index."],
  ["The catalog exceeds the configured image limit.", "The catalog exceeds the configured photograph limit."],
  ["Refresh finished but its lock needs operator inspection.", "The job finished, but an operator needs to check the maintenance lock."],
]);
const skipReasons = new Map([
  ["External or placeholder URL; not downloaded", "External or placeholder image"],
  ["Unsupported catalog image location", "Unsupported photograph location"],
  ["Unsafe image path", "Photograph location failed safety checks"],
  ["Local image file missing", "Local photograph missing"],
  ["Empty, oversized or invalid image size", "Empty, oversized or invalid photograph"],
  ["Unsupported or corrupt image content", "Unsupported or damaged photograph"],
]);

function indexHealth(data) {
  if (!data) return ["Unavailable", "warning", "Index status has not loaded."];
  if (data.indexError === "No index yet. Refresh to create it.") {
    return ["No index", "warning", "Run a refresh to create the first catalog index."];
  }
  if (data.indexError) {
    return ["Unavailable", "error", "The index is unreadable or incompatible with this catalog. Ask an operator to check it."];
  }
  if (data.indexedImages === 0) return ["Empty", "warning", "No photographs are indexed. Save approved local product photos, then refresh."];
  if (data.eligibleIndexedProducts === 0) {
    return ["No searchable products", "warning", "Check available stock, sizes and current product photographs before refreshing."];
  }
  if (!isCount(data.eligibleIndexedProducts)) return ["Unavailable", "warning", "Searchable product coverage is unavailable."];
  if (isCount(data.availableProducts) && data.eligibleIndexedProducts < data.availableProducts) {
    return ["Partial coverage", "warning", "Some available products lack a current indexed photograph. Check their photos and refresh after making changes."];
  }
  return ["Ready", "success", "Available products have current indexed photographs."];
}

function StatusBadge({ label, tone }) {
  return <span className={`nx-admin-status${tone ? " nx-admin-status--" + tone : ""}`}>{label}</span>;
}

function Metric({ icon: Icon, label, value, detail }) {
  return <div className="nx-admin-panel avs-metric">
    <dt><Icon size={16} aria-hidden="true" />{label}</dt>
    <dd>{value}</dd>
    <dd className="avs-muted">{detail}</dd>
  </div>;
}

function JobPanel({ job, starting, busy, headingRef }) {
  const [label, tone] = job?.externalLock ? ["Busy", "warning"]
    : starting ? ["Starting", "info"]
      : jobStates[job?.state] ?? ["Unavailable", "warning"];
  const measurable = !starting && job?.state === "running" &&
    !job.externalLock && isCount(job.processed) && isCount(job.total) && job.total > 0 && job.processed <= job.total;
  const showCounters = !starting && !job?.externalLock && (job?.state === "running" || Boolean(job?.finishedAt));
  return <section className="nx-admin-panel avs-panel" aria-labelledby="avs-job-title">
    <header className="avs-panel-heading">
      <h2 id="avs-job-title" className="nx-admin-section-title" ref={headingRef} tabIndex={-1}>Index maintenance</h2>
      <span role="status"><StatusBadge label={label} tone={tone} /></span>
    </header>
    <p className="avs-muted">Refresh after adding products, replacing or removing photographs, or changing catalog availability. Unchanged photographs can reuse existing embeddings.</p>
    {job?.externalLock && <p className="avs-notice" role="status">Another process holds the index lock. If it stays busy, ask an operator to check the lock.</p>}
    {(busy || starting) && !job?.externalLock && <div className="avs-progress">
      <p>{measurable ? `${count(job.processed)} of ${count(job.total)} photographs processed` : "Waiting for progress from the indexing job…"}</p>
      <progress aria-label="Indexing progress" value={measurable ? job.processed : undefined} max={measurable ? job.total : 1} />
    </div>}
    {showCounters && <dl className="avs-job-counts" aria-label="Latest job counters">
      {[["Generated embeddings", job.generated], ["Reused embeddings", job.reused], ["Skipped photographs", job.skipped]].map(([title, value]) =>
        <div key={title}><dt>{title}</dt><dd>{count(value)}</dd></div>)}
    </dl>}
    {job?.error && <p role="alert" className="avs-notice avs-notice--error">{jobErrors.get(job.error) || "The indexing job reported a problem. Check the index status and ask an operator to review the job."}</p>}
    {job?.finishedAt && <p className="avs-muted">Last attempt finished {time(job.finishedAt)}</p>}
  </section>;
}

function ModelPanel({ model, builtAt }) {
  return <section className="nx-admin-panel avs-panel" aria-labelledby="avs-model-title">
    <header className="avs-panel-heading">
      <h2 id="avs-model-title" className="nx-admin-section-title">Model &amp; index details</h2>
      <StatusBadge label={model?.artifactsVerified ? "Files verified" : "Files unverified"} tone={model?.artifactsVerified ? "success" : "warning"} />
    </header>
    <dl className="avs-model">
      <div><dt>Model</dt><dd>{model?.id || "Unavailable"}</dd></div>
      <div><dt>Revision</dt><dd className="avs-revision">{model?.revision || "Unavailable"}</dd></div>
      <div><dt>Embedding dimensions</dt><dd>{count(model?.dimensions)}</dd></div>
      <div><dt>Quantization</dt><dd>{model?.dtype || "Unavailable"}</dd></div>
      <div><dt>Local worker</dt><dd>{model?.loaded ? "Model loaded" : model?.artifactsVerified ? "Loads on demand" : "Unavailable"}</dd></div>
      <div><dt>Last successful index</dt><dd>{time(builtAt)}</dd></div>
    </dl>
    {model?.memoryAvailable === false && <p className="avs-notice">The worker reports low available memory. New embeddings may fail until memory is available.</p>}
  </section>;
}

function SkippedPhotographs({ images }) {
  return <section className="nx-admin-panel avs-panel" aria-labelledby="avs-skipped-title">
    <header className="avs-panel-heading">
      <h2 id="avs-skipped-title" className="nx-admin-section-title">Skipped photographs</h2>
      {images && <span className="avs-muted">{count(images.length)} in the current index record</span>}
    </header>
    {images?.length > 0 ? <div className="nx-admin-table-scroll avs-table" tabIndex={0} role="region" aria-label="Skipped photographs">
      <table className="nx-admin-table">
        <thead><tr><th scope="col">Product</th><th scope="col">Photograph</th><th scope="col">Reason</th></tr></thead>
        <tbody>{images.map(({ productId, imageId, reason }) => <tr key={imageId}>
          <td><Link to={`/admin/products/edit/${productId}`} aria-label={`Manage photos for product ${productId}`}>#{productId}</Link></td>
          <td>#{imageId}</td>
          <td>{skipReasons.get(reason) || "Photograph could not be indexed safely"}</td>
        </tr>)}</tbody>
      </table>
    </div> : <p className="avs-muted">{images ? "No photographs were skipped in the current index record." : "Skipped photograph details are unavailable."}</p>}
  </section>;
}

export default function VisualSearchManagement() {
  const { data, statusFailed, reloading, starting, requestMessage, reload, start } = useVisualIndexStatus();
  const dialog = useRef(null);
  const refreshButton = useRef(null);
  const maintenanceButton = useRef(null);
  const jobHeading = useRef(null);
  const job = data?.refresh;
  const busy = isIndexBusy(job);
  const [indexLabel, tone, guidance] = indexHealth(data);
  const eligible = data?.indexError ? undefined : data?.eligibleIndexedProducts;
  const available = data?.availableProducts;
  const coverage = isCount(eligible) && isCount(available) && available > 0 && eligible <= available
    ? percent.format(eligible / available) : "Unavailable";
  const reason = !data ? "" : statusFailed ? "Refresh status before starting maintenance."
    : !data.model?.artifactsVerified ? "Verified model files are required to refresh the index." : "";
  const canStart = Boolean(data && !reason && !busy && !starting);

  return <div className="admin-visual-search">
    <header className="avs-header">
      <div>
        <h1 className="nx-admin-page-title">Visual Search</h1>
        <p className="avs-muted">Monitor the catalog index that powers image search and refresh it after catalog changes.</p>
      </div>
      <div className="nx-admin-toolbar avs-actions">
        <button className="nx-admin-button avs-secondary" type="button" ref={refreshButton} onClick={reload} disabled={reloading || starting}>
          <RefreshCw size={16} aria-hidden="true" />{reloading ? "Refreshing status…" : "Refresh status"}
        </button>
        <button className="nx-admin-button nx-admin-button--primary" type="button" ref={maintenanceButton}
          onClick={() => dialog.current.showModal()} disabled={!canStart} aria-describedby={reason ? "avs-maintenance-reason" : undefined}>
          <Database size={16} aria-hidden="true" />{starting ? "Starting…" : "Refresh index"}
        </button>
      </div>
    </header>

    {statusFailed && <p role="alert" className="avs-notice avs-notice--error">{data
      ? "Status refresh failed. The information below is from the last successful check. Use Refresh status to try again."
      : "Visual Search status could not load. Use Refresh status to try again."}</p>}
    {requestMessage && <p role="alert" className="avs-notice avs-notice--error">{requestMessage}</p>}
    {reason && !statusFailed && <p id="avs-maintenance-reason" className="avs-notice">{reason}</p>}
    {statusFailed && data && <span id="avs-maintenance-reason" className="sr-only">{reason}</span>}

    {!data ? <div className="nx-admin-panel nx-admin-state" role="status">
      {statusFailed ? "Index information is unavailable." : "Loading Visual Search status…"}
    </div> : <>
      <dl className="avs-metrics" aria-label="Catalog index statistics">
        <Metric label="Indexed products" value={count(data.indexError ? undefined : data.indexedProducts)} icon={Database}
          detail="Products represented in the current index" />
        <Metric label="Indexed photographs" value={count(data.indexError ? undefined : data.indexedImages)} icon={Images}
          detail="Photograph records in the current index" />
        <Metric label="Available products" value={count(available)} icon={Camera}
          detail="Active, in stock and with a size in stock" />
        <Metric label="Catalog coverage" value={coverage} icon={Database}
          detail={isCount(eligible) && isCount(available) ? `${count(eligible)} of ${count(available)} available products are searchable` : "Searchable share of available products"} />
      </dl>

      <section className="nx-admin-panel avs-panel" aria-labelledby="avs-health-title">
        <header className="avs-panel-heading">
          <h2 id="avs-health-title" className="nx-admin-section-title">Catalog index health</h2>
          <StatusBadge label={indexLabel} tone={tone} />
        </header>
        <p className="avs-muted">{guidance} Searchable photos must still match the current local catalog images.</p>
        {busy && <p className="avs-notice">Image Search is paused while the index is locked.</p>}
      </section>

      <div className="avs-columns">
        <JobPanel job={job} starting={starting} busy={busy} headingRef={jobHeading} />
        <ModelPanel model={data.model} builtAt={data.lastSuccessfulRefresh} />
      </div>
      <SkippedPhotographs images={data.indexError ? null : data.skippedImages} />
    </>}

    <nav className="avs-links" aria-label="Visual Search destinations">
      <Link to="/admin/products">Manage product photographs <ArrowUpRight size={15} aria-hidden="true" /></Link>
      <Link to="/visual-search">Open customer Image Search <ArrowUpRight size={15} aria-hidden="true" /></Link>
    </nav>

    <dialog className="avs-dialog" ref={dialog} aria-labelledby="avs-confirm-title" aria-describedby="avs-confirm-description"
      onClose={() => (maintenanceButton.current.disabled ? jobHeading.current || refreshButton.current : maintenanceButton.current)?.focus()}>
      <h2 id="avs-confirm-title" className="nx-admin-section-title">Refresh the catalog index?</h2>
      <p id="avs-confirm-description" className="avs-muted">Image Search pauses while the refresh holds the index lock. The process can take several minutes.</p>
      <form method="dialog" className="nx-admin-toolbar avs-actions">
        <button type="submit" className="nx-admin-button avs-secondary" autoFocus>Cancel</button>
        <button type="button" className="nx-admin-button nx-admin-button--primary" disabled={!canStart}
          onClick={() => { dialog.current.close(); void start(); }}>Start refresh</button>
      </form>
    </dialog>
  </div>;
}

