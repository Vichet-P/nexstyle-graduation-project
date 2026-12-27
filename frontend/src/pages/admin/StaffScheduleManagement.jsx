import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ArrowLeft, ChevronLeft, ChevronRight, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import ScheduleDialog from "../../components/admin/staff-schedules/ScheduleDialog";
import { useScheduleDirectory } from "../../components/admin/staff-schedules/useScheduleDirectory";
import { accountLabel, formatDay, shiftLabel, weekDays } from "../../components/admin/staff-schedules/schedulePresentation";
import { businessDateKey, moveDate, startOfWeek, workDateKey } from "../../utils/businessTime";
import "./admin-schedules.css";

const periods = [
  ["week", "Selected week"], ["all", "All dates"], ["today", "Today"], ["upcoming", "Upcoming"], ["past", "Past"],
];
const number = new Intl.NumberFormat();
const includes = (value, term) => String(value ?? "").toLowerCase().includes(term);

function matchesPeriod(record, period, today, week) {
  if (period === "all") return true;
  if (!record.day) return false;
  if (period === "today") return record.day === today;
  if (period === "upcoming") return record.day > today;
  if (period === "past") return record.day < today;
  return record.day >= week[0].key && record.day <= week[6].key;
}

function ScheduleMetrics({ records }) {
  const metrics = [
    ["Scheduled accounts", new Set(records.map(record => record.userId)).size],
    ["Schedule entries", records.length],
    ["Days with entries", records.every(record => record.day) ? new Set(records.map(record => record.day)).size : null],
  ];
  return <dl className="asched-metrics" aria-label="Schedules in the current view">
    {metrics.map(([label, value]) => <div className="nx-admin-panel asched-metric" key={label}>
      <dt>{label}</dt><dd>{value === null ? "Unavailable" : number.format(value)}</dd>
    </div>)}
  </dl>;
}

function Entry({ record, agenda, open, editLocked, deleteLocked }) {
  return <div className="asched-entry">
    <div className="asched-entry-text">
      <strong>{shiftLabel(record.shift)}</strong>
      {agenda && <span>{accountLabel(record.user)} · ID {record.userId}</span>}
      <small>#{record.id}</small>
    </div>
    <div className="asched-entry-actions">
      <button className="nx-admin-button asched-icon" type="button" title="Edit schedule" aria-label={`Edit schedule ${record.id}`}
        disabled={editLocked} onClick={event => open("edit", record, event.currentTarget)}><Pencil size={15} aria-hidden="true" /></button>
      <button className="nx-admin-button asched-icon asched-remove" type="button" title="Delete schedule" aria-label={`Delete schedule ${record.id}`}
        disabled={deleteLocked} onClick={event => open("delete", record, event.currentTarget)}><Trash2 size={15} aria-hidden="true" /></button>
    </div>
  </div>;
}

function WeekCalendar({ accounts, days, records, today, actions }) {
  const cells = new Map();
  for (const record of records) {
    const key = `${record.userId}:${record.day}`;
    const entries = cells.get(key) ?? [];
    entries.push(record);
    cells.set(key, entries);
  }

  return <div className="nx-admin-table-scroll asched-calendar" tabIndex={0} role="region" aria-label="Weekly staff calendar">
    <table className="nx-admin-table">
      <thead><tr>
        <th scope="col">Account</th>
        {days.map(day => <th scope="col" key={day.key} className={day.key === today ? "is-today" : undefined}>
          <time dateTime={day.key}><strong>{day.weekday}</strong><span>{day.short}</span></time>
        </th>)}
      </tr></thead>
      <tbody>{accounts.map(account => <tr key={account.id}>
        <th scope="row">{accountLabel(account)}<span className="asched-muted">ID {account.id}{account.role === "ADMIN" ? " · Admin" : ""}</span></th>
        {days.map(day => {
          const entries = cells.get(`${account.id}:${day.key}`);
          return <td key={day.key} className={day.key === today ? "is-today" : undefined}>
            {entries?.map(record => <Entry key={record.id} record={record} {...actions} />)
              ?? <span className="asched-unused" aria-label="No entry">—</span>}
          </td>;
        })}
      </tr>)}</tbody>
    </table>
  </div>;
}

function Agenda({ records, weekly, today, actions }) {
  const groups = new Map();
  for (const record of records) {
    const group = groups.get(record.day) ?? [];
    group.push(record);
    groups.set(record.day, group);
  }
  return <div className={`asched-agenda${weekly ? " asched-week-agenda" : ""}`}>
    {[...groups].map(([day, entries]) => <section className="asched-agenda-day" key={day}>
      <h3>{formatDay(day)} {day === today && <span className="nx-admin-status nx-admin-status--info">Today</span>}</h3>
      <ul>{entries.map(record => <li key={record.id}><Entry record={record} agenda {...actions} /></li>)}</ul>
    </section>)}
  </div>;
}

export default function StaffScheduleManagement() {
  const { staff, records, staffError, scheduleError, pending, feedback, refresh, save } = useScheduleDirectory();
  const [search, setSearch] = useState("");
  const [staffFilter, setStaffFilter] = useState("");
  const [period, setPeriod] = useState("week");
  const [weekStart, setWeekStart] = useState(() => startOfWeek(businessDateKey(new Date())));
  const [action, setAction] = useState(null);
  const heading = useRef(null);
  const opener = useRef(null);

  const today = businessDateKey(new Date());
  const currentWeek = startOfWeek(today);
  const days = weekDays(weekStart);
  const weekly = period === "week";
  const periodLabel = weekly ? `${days[0].short} – ${formatDay(days[6].key)}` : periods.find(([value]) => value === period)[1];
  const deleteLocked = Boolean(pending || scheduleError || records === null);
  const editLocked = deleteLocked || staffError || !staff?.length;
  const term = search.trim().toLowerCase();
  const matchesAccount = account => !term || [account.id, account.name, account.email].some(value => includes(value, term));
  const accounts = new Map((staff ?? []).map(account => [account.id, account]));
  for (const record of records ?? []) {
    if (!accounts.has(record.userId)) accounts.set(record.userId, { ...record.user, id: record.userId });
  }

  const scope = (records ?? []).map(record => ({
    ...record,
    user: record.user ?? accounts.get(record.userId),
    day: workDateKey(record.workDate),
  })).filter(record => matchesPeriod(record, period, today, days)
    && (!staffFilter || staffFilter === String(record.userId)));
  const visible = scope.filter(record => matchesAccount(accounts.get(record.userId))
    || [record.id, record.shift, shiftLabel(record.shift)].some(value => includes(value, term)));
  const visibleIds = new Set(visible.map(record => record.userId));
  const visibleAccounts = [...accounts.values()].filter(account => (!staffFilter || staffFilter === String(account.id))
    && (matchesAccount(account) || visibleIds.has(account.id)));
  const invalidDateCount = records?.filter(record => !workDateKey(record.workDate)).length ?? 0;

  useEffect(() => {
    if (action || !opener.current) return;
    const button = opener.current;
    opener.current = null;
    (button.isConnected && !button.disabled ? button : heading.current)?.focus();
  }, [action]);

  function open(kind, record, button) {
    if (kind === "delete" ? deleteLocked : editLocked) return;
    opener.current = button;
    setAction({ kind, record,
      defaultUser: staff?.find(account => String(account.id) === staffFilter)?.id ?? staff?.[0]?.id,
    });
  }

  const actions = { open, editLocked, deleteLocked };

  return <div className="admin-schedules">
    <header className="asched-header">
      <div>
        <h1 className="nx-admin-page-title" ref={heading} tabIndex={-1}>Staff Schedule</h1>
        <p className="asched-muted">Plan dated shifts and review the schedule by account or week.</p>
      </div>
      <div className="nx-admin-toolbar">
        <Link className="nx-admin-button asched-secondary" to="/admin/staff"><ArrowLeft size={16} aria-hidden="true" />Staff Management</Link>
        <button type="button" className="nx-admin-button asched-secondary" disabled={Boolean(pending)} onClick={() => void refresh()}>
          <RefreshCw size={16} aria-hidden="true" />{pending === "refresh" ? "Refreshing…" : "Refresh"}
        </button>
        <button type="button" className="nx-admin-button nx-admin-button--primary" disabled={editLocked}
          onClick={event => open("create", null, event.currentTarget)}><Plus size={16} aria-hidden="true" />Add schedule</button>
      </div>
    </header>

    {feedback && <p role="status" className={`asched-notice asched-notice--${feedback.warning ? "warning" : "success"}`}>{feedback.text}</p>}
    {staffError && <p role="alert" className="asched-notice asched-notice--warning">
      {staff ? "The staff directory could not refresh. Showing the last loaded staff accounts." : "The staff directory could not load."} Refresh to add or edit schedules.
    </p>}
    {scheduleError && <p role="alert" className="asched-notice asched-notice--error">
      {scheduleError === "uncertain" ? "The last schedule change could not be confirmed. Use Refresh before making more changes."
        : records ? "Schedules could not refresh. Showing the last confirmed entries." : "Schedules could not load. Use Refresh to try again."}
    </p>}

    {records === null ? <p role="status" className="nx-admin-panel nx-admin-state">
      {scheduleError ? "Schedule data is unavailable." : "Loading schedules…"}
    </p> : <>
      <section className="nx-admin-panel asched-controls" aria-labelledby="asched-period">
        <div className="asched-period">
          <div>
            <h2 id="asched-period" className="nx-admin-section-title" aria-live="polite">{periodLabel}</h2>
            <p className="asched-muted">Dates follow your browser’s time zone. The overview reflects this period and your filters.</p>
          </div>
          {weekly && <div className="nx-admin-toolbar asched-week-actions">
            <button type="button" className="nx-admin-button asched-secondary asched-icon" aria-label="Previous week"
              onClick={() => setWeekStart(value => moveDate(value, -7))}><ChevronLeft size={18} aria-hidden="true" /></button>
            <button type="button" className="nx-admin-button asched-secondary" onClick={() => setWeekStart(currentWeek)}>Current week</button>
            <button type="button" className="nx-admin-button asched-secondary asched-icon" aria-label="Next week"
              onClick={() => setWeekStart(value => moveDate(value, 7))}><ChevronRight size={18} aria-hidden="true" /></button>
          </div>}
        </div>
        <div className="asched-filters">
          <label>Search schedules
            <input className="nx-admin-control" type="search" placeholder="Account, email, shift or ID"
              value={search} onChange={event => setSearch(event.target.value)} />
          </label>
          <label>Staff account
            <select className="nx-admin-control" value={staffFilter} onChange={event => setStaffFilter(event.target.value)}>
              <option value="">All accounts</option>
              {staffFilter && ![...accounts.keys()].some(id => String(id) === staffFilter) &&
                <option value={staffFilter}>Account {staffFilter} unavailable</option>}
              {[...accounts.values()].map(account => <option key={account.id} value={account.id}>{accountLabel(account)} · ID {account.id}</option>)}
            </select>
          </label>
          <label>Period
            <select className="nx-admin-control" value={period} onChange={event => setPeriod(event.target.value)}>
              {periods.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
      </section>

      <ScheduleMetrics records={visible} />
      <section className="nx-admin-panel asched-board" aria-labelledby="asched-board-heading">
        <header>
          <h2 id="asched-board-heading" className="nx-admin-section-title">{weekly ? "Weekly schedule" : "Schedule agenda"}</h2>
          <p className="asched-muted">Each shift is a separate entry. A blank day means no entries in this view.</p>
        </header>
        {invalidDateCount > 0 && period !== "all" &&
          <p className="asched-board-message asched-muted">{number.format(invalidDateCount)} with an unavailable date. Use All dates to review.</p>}
        {!records.length ? <p className="nx-admin-state">No schedules have been added.</p>
          : !visibleAccounts.length ? <p className="nx-admin-state">No matching staff accounts.</p>
            : !visible.length ? <p className="nx-admin-state">No schedules match this period and filters.</p> : null}
        {records.length > 0 && weekly && visibleAccounts.length > 0 &&
          <WeekCalendar accounts={visibleAccounts} days={days} records={visible} today={today} actions={actions} />}
        {visible.length > 0 && <Agenda records={visible} weekly={weekly} today={today} actions={actions} />}
      </section>
    </>}

    {action && <ScheduleDialog action={action} staff={staff ?? []} pending={pending}
      blocked={Boolean(scheduleError || (action.kind !== "delete" && staffError))}
      refresh={refresh} save={save} dismiss={() => setAction(null)} />}
  </div>;
}
