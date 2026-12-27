import { BUSINESS_TIME_ZONE } from "../../utils/businessTime";
import { useEffect, useRef, useState } from "react";
import { FiCheck, FiCopy, FiGift, FiRefreshCw } from "react-icons/fi";

import AccountLayout from "../../components/account/AccountLayout";
import { rewardApi } from "../../api/rewardApi";
import { formatCurrency } from "../../utils/formatCurrency";

const numberFormat = new Intl.NumberFormat("en");
const dateFormat = new Intl.DateTimeFormat("vi-VN", {
  timeZone: BUSINESS_TIME_ZONE,
  dateStyle: "medium",
  timeStyle: "short",
});

const voucherLabels = {
  ACTIVE: "Active",
  USED: "Used",
  EXPIRED: "Expired",
  INACTIVE: "Inactive",
  UPCOMING: "Upcoming",
};

const rewardSections = {
  points: "point balance",
  options: "reward options",
  vouchers: "vouchers",
};

const discountLabel = (type, value) => {
  if (type === "FREE_SHIPPING") return "Free shipping";
  if (value == null || value === "" || !Number.isFinite(Number(value))) {
    return "Discount unavailable";
  }
  return type === "PERCENT" ? `${value}% off` : `${formatCurrency(value)} off`;
};

const timestamp = value => value ? new Date(value).getTime() : NaN;
const pointLabel = points => `${numberFormat.format(points)} ${points === 1 ? "point" : "points"}`;

function voucherStatus(voucher, now) {
  if (voucher.status !== "ACTIVE") return voucher.status;
  if (timestamp(voucher.endDate) < now) return "EXPIRED";
  if (timestamp(voucher.startDate) > now) return "UPCOMING";
  return "ACTIVE";
}

async function fetchRewards() {
  const results = await Promise.allSettled([
    rewardApi.getMyPoints().then(data => {
      const points = data.points ?? data.data?.points ?? data.user?.points;
      if (points == null || points === "" || !Number.isFinite(Number(points))) {
        throw new Error("Missing point balance");
      }
      return Number(points);
    }),
    rewardApi.getRewardOptions().then(data => {
      const rewards = data.rewards ?? data.data;
      if (data.success === false || !rewards || typeof rewards !== "object") throw new Error("Missing reward options");
      const options = Array.isArray(rewards) ? rewards : Object.entries(rewards).map(
        ([code, reward]) => ({ ...reward, code }),
      );
      return options.filter(reward => reward.isActive !== false).map(reward => {
        const code = reward.code || reward.rewardCode;
        const requiredPoints = Number(reward.points ?? reward.requiredPoints);
        if (!code || !Number.isSafeInteger(requiredPoints) || requiredPoints <= 0) {
          throw new Error("Invalid reward option");
        }
        return {
          ...reward,
          code,
          requiredPoints,
          name: reward.title || reward.name || discountLabel(reward.discountType, reward.discountValue ?? reward.value),
          discountValue: reward.discountValue ?? reward.value,
        };
      });
    }),
    rewardApi.getMyVouchers().then(data => {
      if (!Array.isArray(data.vouchers)) throw new Error("Missing vouchers");
      return data.vouchers;
    }),
  ]);

  const values = {};
  const failed = [];
  Object.keys(rewardSections).forEach((key, index) => {
    const result = results[index];
    if (result.status === "fulfilled") values[key] = result.value;
    else failed.push(key);
  });
  return { values, failed, loadedAt: Date.now() };
}

async function copyCode(code) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(code);
    return;
  }

  const focused = document.activeElement;
  const textarea = document.createElement("textarea");
  textarea.value = code;
  textarea.readOnly = true;
  textarea.style.cssText = "position:fixed;left:-9999px;top:0";
  document.body.appendChild(textarea);
  try {
    textarea.select();
    if (!document.execCommand("copy")) throw new Error("Copy unavailable");
  } finally {
    textarea.remove();
    focused?.focus();
  }
}

function VoucherCard({ voucher, status }) {
  const [copyFeedback, setCopyFeedback] = useState(null);
  const expiry = timestamp(voucher.endDate);
  const start = timestamp(voucher.startDate);
  const active = status === "ACTIVE";

  const handleCopy = async () => {
    try {
      await copyCode(voucher.code);
      setCopyFeedback({ message: "Code copied." });
    } catch {
      setCopyFeedback({ error: true, message: "Could not copy the code. Select it to copy manually." });
    }
  };

  return (
    <article className="sf-rewards-card sf-rewards-voucher">
      <div className="sf-rewards-voucher-heading">
        <h4>{discountLabel(voucher.discountType, voucher.discountValue)}</h4>
        <span className={`sf-rewards-status sf-rewards-status--${active ? "active" : status === "EXPIRED" ? "expired" : "neutral"}`}>
          {voucherLabels[status] || "Unavailable"}
        </span>
      </div>
      <div className="sf-rewards-code">
        <code>{voucher.code}</code>
        {active && voucher.code && (
          <button type="button" className="sf-button sf-button--secondary"
            onClick={handleCopy} aria-label={`Copy voucher code ${voucher.code}`}>
            {copyFeedback && !copyFeedback.error ? <FiCheck aria-hidden="true" /> : <FiCopy aria-hidden="true" />}
            {copyFeedback && !copyFeedback.error ? "Copied" : "Copy"}
          </button>
        )}
      </div>
      <p className={`sf-rewards-copy-feedback${copyFeedback?.error ? " is-error" : ""}`} role="status">
        {active && copyFeedback?.message}
      </p>
      <dl className="sf-rewards-voucher-data">
        {voucher.pointsUsed != null && <div><dt>Points used</dt><dd>{numberFormat.format(voucher.pointsUsed)}</dd></div>}
        {voucher.usageCount != null && voucher.usageLimit != null &&
          <div><dt>Uses</dt><dd>{voucher.usageCount} / {voucher.usageLimit}</dd></div>}
        {status === "UPCOMING" && Number.isFinite(start) &&
          <div><dt>Starts</dt><dd><time dateTime={voucher.startDate}>{dateFormat.format(start)}</time></dd></div>}
        {Number.isFinite(expiry) &&
          <div><dt>{status === "EXPIRED" ? "Expired" : "Expires"}</dt><dd><time dateTime={voucher.endDate}>{dateFormat.format(expiry)}</time></dd></div>}
      </dl>
    </article>
  );
}

export default function Rewards() {
  const [data, setData] = useState({ points: null, options: null, vouchers: null });
  const [failed, setFailed] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const mounted = useRef(false);
  const actionLock = useRef(false);

  useEffect(() => {
    let ignore = false;
    mounted.current = true;

    fetchRewards().then(({ values, failed, loadedAt }) => {
      if (ignore) return;
      setData(current => ({ ...current, ...values }));
      setFailed(failed);
      setNow(loadedAt);
      setLoading(false);
    });

    return () => {
      ignore = true;
      mounted.current = false;
    };
  }, []);

  // Keep the displayed availability current while this page is open.
  useEffect(() => {
    const boundaries = (data.vouchers || []).flatMap(voucher =>
      voucher.status === "ACTIVE" ? [timestamp(voucher.startDate), timestamp(voucher.endDate) + 1] : [],
    ).filter(boundary => boundary > now);
    if (!boundaries.length) return;
    const wait = Math.max(0, Math.min(Math.min(...boundaries) - Date.now(), 2147483647));
    const timer = window.setTimeout(() => setNow(Date.now()), wait);
    return () => window.clearTimeout(timer);
  }, [data.vouchers, now]);

  const refresh = async () => {
    const { values, failed, loadedAt } = await fetchRewards();
    if (!mounted.current) return;
    setData(current => ({ ...current, ...values }));
    setFailed(failed);
    setNow(loadedAt);
    if (!failed.includes("points") && !failed.includes("vouchers")) setNeedsRefresh(false);
  };

  const handleRefresh = async () => {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy({ type: "refresh" });
    try {
      await refresh();
    } finally {
      actionLock.current = false;
      if (mounted.current) setBusy(null);
    }
  };

  const { points, options, vouchers } = data;
  const listedVouchers = (vouchers || []).map(voucher => ({ voucher, status: voucherStatus(voucher, now) }));
  const activeVouchers = listedVouchers.filter(({ status }) => status === "ACTIVE");
  const voucherHistory = listedVouchers.filter(({ status }) => status !== "ACTIVE");
  const balanceKnown = points !== null && !failed.includes("points") && !needsRefresh;
  const canCheckEligibility = balanceKnown && !failed.includes("options");

  const handleRedeem = async option => {
    if (actionLock.current || !canCheckEligibility || points < option.requiredPoints) return;
    actionLock.current = true;
    setBusy({ type: "redeem", code: option.code });
    setFeedback(null);
    try {
      const result = await rewardApi.redeemReward(option.code);
      if (!mounted.current) return;
      if (result.voucher) {
        const issued = result.voucher;
        setData(current => current.vouchers === null ? current : {
          ...current,
          vouchers: [issued, ...current.vouchers.filter(voucher => voucher.id !== issued.id && voucher.code !== issued.code)],
        });
      }
      setNeedsRefresh(true);
      setFeedback({ message: result.voucher?.code ? `Reward redeemed. Your code is ${result.voucher.code}.` : "Reward redeemed." });
      await refresh();
    } catch (error) {
      if (!mounted.current) return;
      const uncertain = !error.response || error.response.status >= 500;
      if (uncertain) setNeedsRefresh(true);
      setFeedback({
        error: true,
        message: uncertain
          ? "We could not confirm the redemption. Refresh Rewards before trying again."
          : error.response.data?.message || "Could not redeem this reward. Please try again.",
      });
    } finally {
      actionLock.current = false;
      if (mounted.current) setBusy(null);
    }
  };

  return (
    <AccountLayout section="Rewards">
      <section className="sf-rewards" aria-labelledby="rewards-heading">
        <header className="sf-rewards-heading">
          <div>
            <h2 id="rewards-heading">Rewards</h2>
            <p>View your points and redeem them for vouchers at checkout.</p>
          </div>
          <button type="button" className="sf-button sf-button--secondary"
            onClick={handleRefresh} disabled={loading || Boolean(busy)}>
            <FiRefreshCw aria-hidden="true" />{busy?.type === "refresh" ? "Refreshing…" : "Refresh rewards"}
          </button>
        </header>

        {loading ? (
          <div className="sf-rewards-loading" role="status">
            <p>Loading your rewards…</p>
            <div aria-hidden="true" />
          </div>
        ) : (
          <>
            {failed.length > 0 && (
              <p className="sf-rewards-message is-error" role="alert">
                Could not load your {failed.map(key => rewardSections[key]).join(", ")}. Refresh rewards to try again.
              </p>
            )}
            <div className="sf-rewards-summary" aria-label="Reward summary">
              <div className="sf-rewards-balance">
                <div className="sf-rewards-balance-heading"><span>Available points</span><FiGift aria-hidden="true" /></div>
                {points === null ? <p className="sf-rewards-balance-empty">Balance unavailable</p> : (
                  <>
                    <p className="sf-rewards-balance-value">{numberFormat.format(points)}</p>
                    <p>{!balanceKnown ? "Last known balance" : points === 0 ? "You have no points to redeem yet." : "Points to spend on reward vouchers"}</p>
                  </>
                )}
              </div>
              <dl className="sf-rewards-stats">
                <div><dt>{failed.includes("vouchers") && vouchers ? "Last loaded active vouchers" : "Active vouchers"}</dt><dd>{vouchers === null ? "Unavailable" : activeVouchers.length}</dd></div>
                <div><dt>{failed.includes("vouchers") && vouchers ? "Last loaded redemptions" : "Total redeemed"}</dt><dd>{vouchers === null ? "Unavailable" : vouchers.length}</dd></div>
              </dl>
            </div>

            <section className="sf-rewards-section" aria-labelledby="active-vouchers-heading">
              <h3 id="active-vouchers-heading">Available vouchers</h3>
              <p>Copy a code and enter it in the promo code field at checkout.</p>
              {vouchers === null ? <p className="sf-rewards-empty">Your vouchers are unavailable.</p> :
                activeVouchers.length === 0 ? <p className="sf-rewards-empty">No active vouchers.</p> :
                  <div className="sf-rewards-grid">
                    {activeVouchers.map(({ voucher, status }) => (
                      <VoucherCard key={voucher.id || voucher.code} voucher={voucher} status={status} />
                    ))}
                  </div>
              }
            </section>

            <section className="sf-rewards-section" aria-labelledby="redeem-rewards-heading">
              <h3 id="redeem-rewards-heading">Redeem rewards</h3>
              <p>Each redemption exchanges points for a voucher.</p>
              {feedback && (
                <p className={`sf-rewards-message${feedback.error ? " is-error" : ""}`} role={feedback.error ? "alert" : "status"}>
                  {feedback.message}
                </p>
              )}
              {options === null || (options.length === 0 && failed.includes("options")) ? <p className="sf-rewards-empty">Reward options are unavailable.</p> :
                options.length === 0 ? <p className="sf-rewards-empty">No reward options available.</p> :
                  <div className="sf-rewards-grid sf-rewards-grid--options">
                    {options.map(option => {
                      const canRedeem = canCheckEligibility && points >= option.requiredPoints;
                      const isRedeeming = busy?.type === "redeem" && busy.code === option.code;
                      return (
                        <article key={option.code} className="sf-rewards-card sf-rewards-option">
                          <h4>{option.name}</h4>
                          <p className="sf-rewards-discount">{discountLabel(option.discountType, option.discountValue)}</p>
                          {option.description && option.description !== option.name && <p className="sf-rewards-description">{option.description}</p>}
                          <p className="sf-rewards-cost">{pointLabel(option.requiredPoints)} required</p>
                          <button type="button" className="sf-button"
                            onClick={() => handleRedeem(option)} disabled={!canRedeem || Boolean(busy)}>
                            {isRedeeming ? "Redeeming…" : !canCheckEligibility ? "Refresh rewards to redeem" : canRedeem ? "Redeem" : "Not enough points"}
                          </button>
                        </article>
                      );
                    })}
                  </div>
              }
            </section>

            {voucherHistory.length > 0 && (
              <section className="sf-rewards-section" aria-labelledby="voucher-history-heading">
                <h3 id="voucher-history-heading">Voucher history</h3>
                <p>Vouchers that cannot be used at checkout now.</p>
                <div className="sf-rewards-grid">
                  {voucherHistory.map(({ voucher, status }) => (
                    <VoucherCard key={voucher.id || voucher.code} voucher={voucher} status={status} />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </section>
    </AccountLayout>
  );
}
