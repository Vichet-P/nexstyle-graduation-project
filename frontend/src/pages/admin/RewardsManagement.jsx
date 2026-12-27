import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { FiEdit2, FiPlus, FiRefreshCcw, FiSearch, FiToggleLeft, FiToggleRight, FiTrash2 } from "react-icons/fi";
import { rewardApi } from "../../api/rewardApi";
import { orderDate } from "../../utils/orderPresentation";
import RewardEditor from "../../components/admin/rewards/RewardEditor";
import { isConfiguredTier, rewardFields, rewardStatus, rewardStatuses } from "../../components/admin/rewards/rewardPresentation";
import { discountLabels, discountValueLabel, normalizeDiscountType } from "../../components/admin/promotions/promotionPresentation";
import "./admin-rewards.css";

const initialCatalog = { rows: null, version: -1, failed: false };
const numberFormat = new Intl.NumberFormat("en");

function TierRow({ tier, pending, locked, onEdit, onAction }) {
  const name = tier.name || tier.title || "Unnamed tier";
  const points = tier.requiredPoints ?? tier.points;
  const status = rewardStatus(tier);
  const discountType = normalizeDiscountType(tier.discountType);
  const configured = isConfiguredTier(tier);
  const enabled = status === "enabled";
  const working = pending?.id === tier.id && pending.kind !== "save";

  return (
    <tr>
      <th scope="row">
        <strong>{name}</strong>
        <code>{tier.code || "Code unavailable"}</code>
      </th>
      <td>
        <span className={`nx-admin-status${enabled ? " nx-admin-status--success" : ""}`}>{rewardStatuses[status]}</span>
      </td>
      <td className="nx-reward-value">{Number.isSafeInteger(points) && points >= 0 ? numberFormat.format(points) : "Unavailable"}</td>
      <td>
        <strong className="nx-reward-value">{discountValueLabel(tier)}</strong>
        {discountType !== "FREE_SHIPPING" && <p className="nx-rewards-muted">{discountLabels[discountType] ?? "Unknown type"}</p>}
      </td>
      <td className="nx-rewards-created">{tier.createdAt ? orderDate(tier.createdAt) : "—"}</td>
      <td>
        {configured ? (
          <div className="nx-rewards-actions">
            <button type="button" className="nx-admin-icon-button nx-rewards-icon" disabled={locked}
              aria-label={`Edit ${tier.code}`} title="Edit tier"
              onClick={(event) => onEdit(tier, event.currentTarget)}><FiEdit2 aria-hidden="true" /></button>
            <button type="button" className="nx-admin-icon-button nx-rewards-icon" disabled={locked || status === "unknown"}
              aria-label={`${enabled ? "Disable" : "Enable"} ${tier.code}`}
              title={enabled ? "Disable tier" : "Enable tier"} onClick={() => onAction("toggle", tier)}>
              {enabled ? <FiToggleLeft aria-hidden="true" /> : <FiToggleRight aria-hidden="true" />}
            </button>
            <button type="button" className="nx-admin-icon-button nx-rewards-icon nx-rewards-danger" disabled={locked}
              aria-label={`Delete ${tier.code}`} title="Delete tier" onClick={() => onAction("delete", tier)}><FiTrash2 aria-hidden="true" /></button>
          </div>
        ) : <span className="nx-rewards-muted">Read-only</span>}
        {working && <p className="nx-rewards-muted" role="status">{pending.kind === "delete" ? "Deleting…" : "Updating…"}</p>}
      </td>
    </tr>
  );
}

export default function RewardsManagement() {
  const [catalog, setCatalog] = useState(initialCatalog);
  const [version, setVersion] = useState(0);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [editor, setEditor] = useState(null);
  const [pending, setPending] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const lock = useRef(false);
  const heading = useRef(null);

  useEffect(() => {
    let ignore = false;
    rewardApi.getAdminRewards().then((data) => {
      if (ignore) return;
      if (!data?.success || !Array.isArray(data.rewards)) throw new Error("Invalid reward tier response");
      setCatalog({ rows: data.rewards, version, failed: false });
    }).catch(() => {
      if (!ignore) setCatalog((previous) => ({ ...previous, version, failed: true }));
    });
    return () => { ignore = true; };
  }, [version]);

  const loading = catalog.version !== version;
  const tiers = catalog.rows;
  const configured = tiers?.filter(isConfiguredTier) ?? [];
  const keyword = search.trim().toLowerCase();
  const filtered = Boolean(keyword || status);
  const visible = (tiers ?? []).filter((tier) =>
    (!keyword || [tier.name ?? tier.title, tier.code].some((value) => value?.toLowerCase().includes(keyword))) &&
    (!status || rewardStatus(tier) === status),
  );
  const enabled = configured.filter((tier) => tier.isActive === true).length;
  const disabled = configured.filter((tier) => tier.isActive === false).length;

  function refresh() {
    setVersion((value) => value + 1);
  }

  function openEditor(reward, trigger) {
    setEditor({ reward, trigger });
  }

  function replaceTier(tier) {
    setCatalog((previous) => {
      if (!previous.rows) return previous;
      const rows = previous.rows.filter(isConfiguredTier);
      const present = rows.some((item) => item.id === tier.id);
      const updated = present ? rows.map((item) => item.id === tier.id ? tier : item) : [...rows, tier];
      updated.sort((left, right) =>
        left.requiredPoints - right.requiredPoints || left.name.localeCompare(right.name),
      );
      return { ...previous, rows: updated };
    });
  }

  async function mutate(kind, id, request, confirmed) {
    if (lock.current || loading) return;
    lock.current = true;
    setPending({ kind, id });
    setFeedback(null);
    try {
      const response = await request();
      if (!response?.success) throw new Error("Unconfirmed reward change");
      confirmed(response);
      refresh();
    } catch (error) {
      const statusCode = error.response?.status;
      const serverFields = error.response?.data?.errors;
      const fields = Object.fromEntries(Object.entries(rewardFields).filter(([field]) => serverFields?.[field]));
      if (statusCode === 409 && kind === "save") fields.code = "This reward code is already in use.";
      const failure = {
        save: id ? "Could not update the reward tier. Your changes are still here."
          : "Could not create the reward tier. Your entries are still here.",
        toggle: "Could not change the reward tier status.",
        delete: "Could not delete the reward tier. It is still shown in the list.",
      }[kind];
      const message = Object.keys(fields).length ? "Check the highlighted fields and try again."
        : statusCode === 403 ? "You do not have permission to manage reward tiers."
          : statusCode === 404 ? "Reward tier not found. Refresh the list before trying again." : failure;
      if (kind === "save") return { message, fields };
      setFeedback({ message, failed: true });
    } finally {
      lock.current = false;
      setPending(null);
    }
  }

  function saveTier(payload) {
    const id = editor.reward?.id;
    return mutate("save", id, () => id ? rewardApi.updateReward(id, payload) : rewardApi.createReward(payload), (response) => {
      if (!response.reward || !isConfiguredTier(response.reward) || (id && response.reward.id !== id)) {
        throw new Error("Missing saved reward tier");
      }
      replaceTier(response.reward);
      setFeedback({ message: id ? "Reward tier updated." : "Reward tier created." });
      setEditor(null);
    });
  }

  function changeTier(kind, tier) {
    if (lock.current || loading || !isConfiguredTier(tier)) return;
    if (kind === "delete") {
      if (!window.confirm(`Delete ${tier.code}? This removes the configured tier. Issued vouchers are unaffected.`)) return;
      return mutate(kind, tier.id, () => rewardApi.deleteReward(tier.id), () => {
        setCatalog((previous) => ({ ...previous, rows: previous.rows.filter((item) => item.id !== tier.id) }));
        setFeedback({ message: `Reward tier ${tier.code} deleted.` });
      });
    }
    const isActive = !tier.isActive;
    return mutate(kind, tier.id, () => rewardApi.updateReward(tier.id, { isActive }), (response) => {
      if (response.reward?.id !== tier.id || response.reward.isActive !== isActive) {
        throw new Error("Unconfirmed reward status");
      }
      replaceTier(response.reward);
      setFeedback({ message: `Reward tier ${tier.code} ${isActive ? "enabled" : "disabled"}.` });
    });
  }

  return (
    <div className="nx-admin-rewards">
      <header className="nx-rewards-header">
        <div>
          <h1 className="nx-admin-page-title" ref={heading} tabIndex={-1}>Rewards</h1>
          <p>Manage the tiers customers can exchange points for.</p>
        </div>
        <div className="nx-admin-toolbar">
          <button type="button" className="nx-admin-button nx-rewards-secondary" disabled={loading || Boolean(pending)} onClick={refresh}>
            <FiRefreshCcw aria-hidden="true" /> Refresh
          </button>
          <button type="button" className="nx-admin-button nx-admin-button--primary" disabled={loading || Boolean(pending)}
            onClick={(event) => openEditor(null, event.currentTarget)}><FiPlus aria-hidden="true" /> Create Reward Tier</button>
        </div>
      </header>

      <section className="nx-admin-panel nx-rewards-panel" aria-labelledby="nx-rewards-tiers">
        <div className="nx-rewards-controls">
          <div className="nx-rewards-heading">
            <div>
              <h2 className="nx-admin-section-title" id="nx-rewards-tiers">Reward tiers</h2>
              {tiers && (
                <p className="nx-rewards-muted" aria-live="polite">
                  {filtered ? `${visible.length} of ${tiers.length} shown · ` : ""}
                  {configured.length} configured · {enabled} enabled · {disabled} disabled
                </p>
              )}
            </div>
            <Link to="/admin/customers" className="nx-admin-button nx-rewards-secondary">Customer point balances</Link>
          </div>

          <div className="nx-rewards-filters">
            <div className="nx-rewards-field">
              <label htmlFor="nx-reward-search">Search reward tiers</label>
              <div className="nx-rewards-search">
                <FiSearch aria-hidden="true" />
                <input id="nx-reward-search" className="nx-admin-control" type="search" value={search}
                  placeholder="Reward name or code" onChange={(event) => setSearch(event.target.value)} />
              </div>
            </div>
            <div className="nx-rewards-field">
              <label htmlFor="nx-reward-status">Tier status</label>
              <select id="nx-reward-status" className="nx-admin-control" value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">All statuses</option>
                <option value="enabled">Enabled</option>
                <option value="disabled">Disabled</option>
              </select>
            </div>
            {filtered && (
              <button type="button" className="nx-admin-button nx-rewards-secondary"
                onClick={() => { setSearch(""); setStatus(""); }}>Clear filters</button>
            )}
          </div>
        </div>

        {feedback && <p className="nx-rewards-notice" role={feedback.failed ? "alert" : "status"}
          data-tone={feedback.failed ? "error" : "success"}>{feedback.message}</p>}
        {loading && <p className="nx-rewards-notice" role="status">{tiers ? "Refreshing reward tiers…" : "Loading reward tiers…"}</p>}
        {!loading && catalog.failed && (
          <div className="nx-rewards-notice" data-tone="error">
            <p role="alert">{tiers ? "Could not refresh reward tiers. Showing the last available list." : "Could not load reward tiers."}</p>
            <button type="button" className="nx-admin-button nx-rewards-secondary" onClick={refresh}>Retry</button>
          </div>
        )}
        {visible.length > 0 && (
          <>
            <p className="nx-rewards-scroll-hint">Scroll to see all columns and actions.</p>
            <div className="nx-admin-table-scroll nx-rewards-scroll" role="region" aria-label="Reward tiers table" tabIndex={0}>
              <table className="nx-admin-table">
                <thead><tr>
                  {["Reward tier", "Status", "Required points", "Discount", "Created", "Actions"].map((label) => <th scope="col" key={label}>{label}</th>)}
                </tr></thead>
                <tbody>{visible.map((tier) => <TierRow key={tier.id ?? tier.code} tier={tier} pending={pending}
                  locked={loading || Boolean(pending)} onEdit={openEditor} onAction={changeTier} />)}</tbody>
              </table>
            </div>
          </>
        )}
        {!loading && !catalog.failed && tiers && visible.length === 0 && (
          <div className="nx-admin-state nx-rewards-empty">
            <h3>{filtered && tiers.length ? "No matching reward tiers" : "No reward tiers returned"}</h3>
            <p>{filtered && tiers.length ? "Try another name or code, or clear the filters." : "Create a tier to set up a points-for-voucher exchange."}</p>
          </div>
        )}
      </section>

      {editor && <RewardEditor reward={editor.reward} trigger={editor.trigger} fallbackFocus={heading}
        saving={pending?.kind === "save"} onClose={() => setEditor(null)} onSave={saveTier} />}
    </div>
  );
}
