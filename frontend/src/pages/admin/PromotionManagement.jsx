import { useEffect, useRef, useState } from "react";
import {
  FiEdit2, FiPlus, FiRefreshCcw, FiSearch, FiSend, FiToggleLeft, FiToggleRight, FiTrash2,
} from "react-icons/fi";
import { promoApi } from "../../api/promoApi";
import { orderDate, orderMoney } from "../../utils/orderPresentation";
import { PromotionEditor, PromotionUsage } from "../../components/admin/promotions/PromotionDialogs";
import {
  discountLabels, discountValueLabel, fieldMessages, normalizeDiscountType, promoStatus, promoStatuses, usageLimit,
} from "../../components/admin/promotions/promotionPresentation";
import "./promotions.css";

const errorMessages = {
  "Promo code not found.": "This promotion no longer exists. Refresh the list.",
  "Promo code must be active before sending.": "Only active promotions can be sent.",
  "Permission denied": "You do not have permission to manage promotions.",
};

function PromotionRow({ promo, status, busy, locked, openDialog, onAction }) {
  const [statusLabel, tone] = promoStatuses[status];
  const type = normalizeDiscountType(promo.discountType);
  const limit = usageLimit(promo);
  const usage = Number.isInteger(promo.usageCount) ? promo.usageCount : null;
  const toggle = promo.isActive ? "Disable" : "Enable";
  const updating = busy?.id === promo.id;
  const sendLabel = status === "ACTIVE" ? "Send promotion" : "Only active promotions can be sent";

  return (
    <tr>
      <th scope="row">
        <button type="button" className="nx-promo-link" aria-label={`View usage for ${promo.code}`}
          onClick={(event) => openDialog("usage", promo, event.currentTarget)}>{promo.code}</button>
      </th>
      <td><span className={`nx-admin-status${tone ? ` nx-admin-status--${tone}` : ""}`}>{statusLabel}</span></td>
      <td>
        <strong className="nx-promo-value">{discountValueLabel(promo)}</strong>
        {type !== "FREE_SHIPPING" && <p className="nx-promo-muted">{discountLabels[type] ?? "Unknown type"}</p>}
      </td>
      <td className="nx-promo-value">{orderMoney(promo.minimumOrderAmount)}</td>
      <td>
        <p>{usage == null ? "Not recorded" : limit == null ? `${usage} recorded` : `${usage} of ${limit}`}</p>
        {limit == null ? <p className="nx-promo-muted">Unlimited</p> :
          usage != null && <progress max={limit} value={Math.min(limit, usage)} aria-label={`Usage for ${promo.code}`} />}
      </td>
      <td className="nx-promo-schedule">
        <p><span>Starts</span> {orderDate(promo.startDate)}</p>
        <p><span>Ends</span> {orderDate(promo.endDate)}</p>
      </td>
      <td>
        <div className="nx-promo-actions">
          <button type="button" className="nx-admin-icon-button nx-promo-icon"
            aria-label={`Edit ${promo.code}`} title="Edit promotion" disabled={locked}
            onClick={(event) => openDialog("edit", promo, event.currentTarget)}><FiEdit2 aria-hidden="true" /></button>
          <button type="button" className="nx-admin-icon-button nx-promo-icon"
            aria-label={`Send ${promo.code}`} title={sendLabel}
            disabled={locked || status !== "ACTIVE"} onClick={() => onAction("send", promo)}><FiSend aria-hidden="true" /></button>
          <button type="button" className="nx-admin-icon-button nx-promo-icon"
            aria-label={`${toggle} ${promo.code}`} title={`${toggle} promotion`} disabled={locked}
            onClick={() => onAction("toggle", promo)}>
            {promo.isActive ? <FiToggleLeft aria-hidden="true" /> : <FiToggleRight aria-hidden="true" />}
          </button>
          <button type="button" className="nx-admin-icon-button nx-promo-icon nx-promo-danger"
            aria-label={`Delete ${promo.code}`} title="Delete promotion" disabled={locked}
            onClick={() => onAction("delete", promo)}><FiTrash2 aria-hidden="true" /></button>
        </div>
        {updating && busy.kind !== "save" && <p className="nx-promo-muted" role="status">
          {{ send: "Sending…", toggle: "Updating…", delete: "Deleting…" }[busy.kind]}
        </p>}
      </td>
    </tr>
  );
}

const initialList = { rows: null, revision: -1, failed: false };

export default function PromotionManagement() {
  const [list, setList] = useState(initialList);
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const lock = useRef(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let ignore = false;
    promoApi.getPromos().then((response) => {
      if (ignore) return;
      if (!response?.success || !Array.isArray(response.promos)) throw new Error("Invalid promotions response");
      setList({ rows: response.promos, revision, failed: false });
      setNow(Date.now());
    }).catch(() => {
      if (!ignore) setList((previous) => ({ ...previous, revision, failed: true }));
    });
    return () => { ignore = true; };
  }, [revision]);

  const loading = list.revision !== revision;
  const rows = list.rows;
  const keyword = search.trim().toLowerCase();
  const filtered = Boolean(keyword || statusFilter);
  const visible = (rows ?? []).map((promo) => ({ promo, status: promoStatus(promo, now) }))
    .filter(({ promo, status }) => (!keyword || promo.code.toLowerCase().includes(keyword)) &&
      (!statusFilter || statusFilter === status));

  function refresh() {
    setRevision((value) => value + 1);
  }

  function openDialog(kind, promo, trigger) {
    setDialog({ kind, promo, trigger });
  }

  function replacePromo(promo) {
    setList((previous) => {
      if (!previous.rows) return previous;
      const present = previous.rows.some((item) => item.id === promo.id);
      return {
        ...previous,
        rows: present ? previous.rows.map((item) => item.id === promo.id ? promo : item) : [promo, ...previous.rows],
      };
    });
  }

  async function mutate(kind, id, request, onSuccess) {
    if (lock.current || loading) return;
    lock.current = true;
    setBusy({ kind, id });
    setFeedback(null);
    try {
      const response = await request();
      if (!response?.success) throw new Error("Unconfirmed promotion action");
      onSuccess(response);
    } catch (error) {
      const serverMessage = error.response?.data?.message;
      const serverFields = error.response?.data?.errors;
      const fields = Object.fromEntries(Object.entries(fieldMessages)
        .filter(([field]) => serverFields?.[field]));
      if (serverMessage === "Promo code already exists.") {
        fields.code = "This promotion code is already in use.";
      }
      const fallback = {
        save: id == null ? "Could not create the promotion. Your entries are still here."
          : "Could not update the promotion. Your changes are still here.",
        toggle: "Could not update the promotion status.",
        delete: "Could not delete the promotion. It is still shown in the list.",
        send: "Could not confirm that the promotion was sent.",
      }[kind];
      const message = Object.keys(fields).length ? "Check the highlighted fields and try again."
        : errorMessages[serverMessage] ?? fallback;

      if (kind === "save") return { message, fields };
      setFeedback({ message, failed: true });
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }

  function savePromo(payload) {
    const id = dialog.promo?.id;
    return mutate("save", id, () => id ? promoApi.updatePromo(id, payload) : promoApi.createPromo(payload), (response) => {
      if (!response.promo?.id) throw new Error("Missing saved promotion");
      replacePromo(response.promo);
      setFeedback({ message: id ? "Promotion updated." : "Promotion created." });
      setDialog(null);
      refresh();
    });
  }

  async function runRowAction(kind, promo) {
    if (lock.current || loading) return;
    if (kind === "send") {
      if (promoStatus(promo, Date.now()) !== "ACTIVE") {
        setFeedback({ failed: true, message: "Only active promotions can be sent." });
        return;
      }
      if (!window.confirm(`Send ${promo.code} to all customers? Confirm this is a public promotion before sending.`)) return;
      await mutate(kind, promo.id, () => promoApi.sendPromo(promo.id), (response) => {
        const count = response.notificationsSent;
        setFeedback({ message: Number.isInteger(count)
          ? `Sent ${count} ${count === 1 ? "notification" : "notifications"} for ${promo.code}.`
          : `Promotion ${promo.code} sent.` });
      });
    } else if (kind === "delete") {
      if (!window.confirm(`Delete ${promo.code}? It can no longer be used. Existing order links can be detached, and reward vouchers using this code may stop working.`)) return;
      await mutate(kind, promo.id, () => promoApi.deletePromo(promo.id), () => {
        setList((previous) => ({ ...previous, rows: previous.rows.filter((entry) => entry.id !== promo.id) }));
        setFeedback({ message: `Promotion ${promo.code} deleted.` });
        refresh();
      });
    } else {
      const isActive = !promo.isActive;
      await mutate(kind, promo.id, () => promoApi.updatePromo(promo.id, { isActive }), (response) => {
        if (response.promo?.id !== promo.id || response.promo.isActive !== isActive) throw new Error("Unconfirmed promotion status");
        replacePromo(response.promo);
        setFeedback({ message: `Promotion ${promo.code} ${isActive ? "enabled" : "disabled"}.` });
        refresh();
      });
    }
  }

  return (
    <div className="nx-admin-promotions">
      <header className="nx-promo-header">
        <div>
          <h1 className="nx-admin-page-title">Promotions</h1>
          <p>Manage promotion codes, schedules and usage limits.</p>
        </div>
        <div className="nx-admin-toolbar">
          <button type="button" className="nx-admin-button nx-promo-secondary" disabled={loading || Boolean(busy)} onClick={refresh}>
            <FiRefreshCcw aria-hidden="true" /> Refresh
          </button>
          <button type="button" className="nx-admin-button nx-admin-button--primary" disabled={loading || Boolean(busy)}
            onClick={(event) => openDialog("create", null, event.currentTarget)}>
            <FiPlus aria-hidden="true" /> Create Promotion
          </button>
        </div>
      </header>

      <section className="nx-admin-panel nx-promo-panel" aria-labelledby="nx-promo-list">
        <div className="nx-promo-controls">
          <div className="nx-promo-header">
            <div>
              <h2 className="nx-admin-section-title" id="nx-promo-list">Promotion codes</h2>
              {rows && <p aria-live="polite" className="nx-promo-muted">
                {filtered ? `${visible.length} of ` : ""}{rows.length} {rows.length === 1 ? "code" : "codes"} · Newest first
              </p>}
            </div>
            {filtered && <button type="button" className="nx-admin-button nx-promo-secondary"
              onClick={() => { setSearch(""); setStatusFilter(""); }}>Clear filters</button>}
          </div>
          <div className="nx-promo-filter-grid">
            <div className="nx-promo-field">
              <label htmlFor="nx-promo-search">Search codes</label>
              <div className="nx-promo-search">
                <FiSearch aria-hidden="true" />
                <input id="nx-promo-search" className="nx-admin-control" type="search" value={search}
                  placeholder="Promotion code" onChange={(event) => setSearch(event.target.value)} />
              </div>
            </div>
            <div className="nx-promo-field">
              <label htmlFor="nx-promo-status">Status</label>
              <select id="nx-promo-status" className="nx-admin-control" value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="">All statuses</option>
                {Object.entries(promoStatuses).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          </div>
          <p className="nx-promo-muted">Status reflects the schedule and recorded usage. Checkout also checks order eligibility.</p>
        </div>

        {feedback && <p className="nx-promo-notice" data-tone={feedback.failed ? "error" : "success"}
          role={feedback.failed ? "alert" : "status"}>{feedback.message}</p>}
        {loading && <p className="nx-promo-notice" role="status">{rows ? "Refreshing promotions…" : "Loading promotions…"}</p>}
        {!loading && list.failed && (
          <div className="nx-promo-notice" data-tone="error">
            <p role="alert">{rows ? "Could not refresh promotions. Showing the last available list." : "Could not load promotions."}</p>
            <button type="button" className="nx-admin-button nx-promo-secondary" onClick={refresh}>Retry</button>
          </div>
        )}
        {visible.length > 0 && (
          <>
            <p className="nx-promo-scroll-hint">Scroll to see all columns and actions.</p>
            <div className="nx-admin-table-scroll nx-promo-scroll" role="region" aria-label="Promotions table" tabIndex={0}>
              <table className="nx-admin-table">
                <thead><tr>
                  {["Code", "Status", "Discount", "Minimum order", "Usage", "Schedule", "Actions"].map((label) => <th scope="col" key={label}>{label}</th>)}
                </tr></thead>
                <tbody>{visible.map(({ promo, status }) => <PromotionRow key={promo.id} promo={promo} status={status}
                  locked={loading || Boolean(busy)} busy={busy} openDialog={openDialog} onAction={runRowAction} />)}</tbody>
              </table>
            </div>
          </>
        )}
        {!loading && !list.failed && rows && !visible.length && (
          <div className="nx-admin-state nx-promo-empty">
            <h3>{filtered && rows.length ? "No matching promotions" : "No promotions yet"}</h3>
            <p>{filtered && rows.length ? "Try another code or reset the filters." : "Create a promotion to offer a discount or free shipping."}</p>
          </div>
        )}
      </section>

      {dialog && (dialog.kind === "usage" ? <PromotionUsage promo={dialog.promo} trigger={dialog.trigger} onClose={() => setDialog(null)} /> :
        <PromotionEditor promo={dialog.promo} trigger={dialog.trigger} onClose={() => setDialog(null)}
          onSave={savePromo} saving={busy?.kind === "save"} />)}
    </div>
  );
}
