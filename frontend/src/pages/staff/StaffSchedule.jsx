import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { useAuth } from "../../hooks";
import {
  compareSchedules, formatDay, shiftLabel, weekDays,
} from "../../components/admin/staff-schedules/schedulePresentation";
import { useMySchedule } from "../../components/staff/schedule/useMySchedule";
import { businessDateKey, moveDate, startOfWeek, workDateKey } from "../../utils/businessTime";
import "./staff-schedule.css";

const count = new Intl.NumberFormat();

function ShiftList({ shifts }) {
  return <ul className="stsch-shifts">
    {shifts.map(shift => <li key={shift.id}>{shiftLabel(shift.shift)}</li>)}
  </ul>;
}

function WeekSchedule({ today, days, byDate, onWeekChange }) {
  const firstDay = days[0];
  const lastDay = days.at(-1);
  const range = `${firstDay.key.slice(0, 4) === lastDay.key.slice(0, 4) ? firstDay.short : firstDay.full} – ${lastDay.full}`;

  return <section className="stsch-panel" aria-labelledby="stsch-week">
    <header className="stsch-section-head">
      <div>
        <h2 id="stsch-week">Weekly schedule</h2>
        <p className="stsch-muted" role="status">{range}</p>
      </div>
      <div className="stsch-week-actions" role="group" aria-label="Week navigation">
        <button type="button" className="nxs-action stsch-icon" aria-label="Previous week" title="Previous week"
          onClick={() => onWeekChange(moveDate(firstDay.key, -7))}><ChevronLeft size={18} aria-hidden="true" /></button>
        <button type="button" className="nxs-action" onClick={() => onWeekChange(null)}>Current week</button>
        <button type="button" className="nxs-action stsch-icon" aria-label="Next week" title="Next week"
          onClick={() => onWeekChange(moveDate(firstDay.key, 7))}><ChevronRight size={18} aria-hidden="true" /></button>
      </div>
    </header>
    {days.every(day => !byDate.has(day.key)) && <p className="stsch-period-empty">No shifts assigned this week.</p>}
    <ul className="stsch-week" aria-label="Monday to Sunday">
      {days.map(day => {
        const isToday = day.key === today;
        const shifts = byDate.get(day.key);
        return <li className="stsch-day" key={day.key} data-today={isToday}>
          <h3 className="stsch-day-heading">
            <time dateTime={day.key} aria-current={isToday ? "date" : undefined}>
              <span className="stsch-day-full">{day.full}</span>
              <span className="stsch-day-short" aria-hidden="true"><strong>{day.weekday}</strong>{day.short}</span>
            </time>
            {isToday && <span className="stsch-today">Today</span>}
          </h3>
          {shifts?.length ? <ShiftList shifts={shifts} /> : <p className="stsch-no-shift">No shifts</p>}
        </li>;
      })}
    </ul>
  </section>;
}

function UpcomingSchedule({ upcoming, undated }) {
  return <>
    <section className="stsch-panel" aria-labelledby="stsch-upcoming">
      <header className="stsch-section-head"><h2 id="stsch-upcoming">Upcoming shifts</h2></header>
      {upcoming.length ? <ul className="stsch-upcoming">
        {upcoming.map(([day, shifts]) => <li key={day} className="stsch-agenda-row">
          <h3><time dateTime={day}>{formatDay(day)}</time></h3>
          <ShiftList shifts={shifts} />
        </li>)}
      </ul> : <p className="stsch-state stsch-muted">No future shifts are assigned.</p>}
    </section>
    {undated.length > 0 && <section className="stsch-panel" aria-labelledby="stsch-undated">
      <header className="stsch-section-head"><h2 id="stsch-undated">Entries with unavailable dates</h2></header>
      <div className="stsch-state"><ShiftList shifts={undated} /></div>
    </section>}
  </>;
}

function ScheduleContent({ records, today, selectedWeek, onWeekChange }) {
  const currentWeek = startOfWeek(today);
  const currentWeekEnd = moveDate(currentWeek, 6);
  const days = weekDays(selectedWeek ?? currentWeek);
  const byDate = new Map();
  const undated = [];
  for (const record of [...records].sort(compareSchedules)) {
    const date = workDateKey(record.workDate);
    if (!date) {
      undated.push(record);
    } else {
      const shifts = byDate.get(date) ?? [];
      shifts.push(record);
      byDate.set(date, shifts);
    }
  }
  const weekCount = weekDays(currentWeek).reduce((total, day) => total + (byDate.get(day.key)?.length ?? 0), 0);
  const upcoming = [...byDate].filter(([day]) => day > today);
  const [nextDay, nextShifts] = upcoming[0] ?? [];

  return <>
    <dl className="stsch-metrics" aria-label="Current schedule summary">
      <div className="stsch-panel stsch-metric">
        <dt>Today’s shifts</dt><dd>{count.format(byDate.get(today)?.length ?? 0)}</dd>
        <dd className="stsch-metric-detail">{formatDay(today)}</dd>
      </div>
      <div className="stsch-panel stsch-metric">
        <dt>This week’s shifts</dt><dd>{count.format(weekCount)}</dd>
        <dd className="stsch-metric-detail">Through {formatDay(currentWeekEnd)}</dd>
      </div>
      <div className="stsch-panel stsch-metric stsch-next">
        <dt>Next assigned shift</dt>
        <dd>{nextDay ? <ShiftList shifts={nextShifts} /> : "No future shifts"}</dd>
        {nextDay && <dd className="stsch-metric-detail"><time dateTime={nextDay}>{formatDay(nextDay)}</time></dd>}
      </div>
    </dl>
    {undated.length > 0 && <p className="stsch-notice" role="status">Counts and upcoming shifts use entries with a known date.</p>}
    {!records.length && <p className="stsch-notice" role="status">No shifts assigned yet.</p>}
    <WeekSchedule today={today} days={days} byDate={byDate} onWeekChange={onWeekChange} />
    <UpcomingSchedule upcoming={upcoming} undated={undated} />
  </>;
}

function MySchedule({ accountId }) {
  const { view, refresh } = useMySchedule(accountId);
  const { records, pending, status } = view;
  const [today, setToday] = useState(() => businessDateKey(new Date()));
  const [selectedWeek, setSelectedWeek] = useState(null);

  useEffect(() => {
    const updateToday = () => setToday(businessDateKey(new Date()));
    const timer = setInterval(updateToday, 30000);
    window.addEventListener("focus", updateToday);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", updateToday);
    };
  }, []);

  return <div className="stsch-workspace">
    <header className="stsch-page-head">
      <div>
        <h1>My Schedule</h1>
        <p className="stsch-muted">View your assigned shifts and upcoming work days in Vietnam’s calendar.</p>
      </div>
      <button className="nxs-action stsch-refresh" type="button" onClick={() => void refresh()} disabled={pending}>
        <RefreshCw size={16} aria-hidden="true" />{pending && records ? "Refreshing…" : "Refresh schedule"}
      </button>
    </header>
    {pending && <p className="stsch-notice" role="status">{records ? "Refreshing your schedule…" : "Loading your schedule…"}</p>}
    {status === "denied" && <p className="stsch-notice stsch-error" role="alert">
      Schedule access was denied. Refresh to check your access again.
    </p>}
    {status === "error" && <p className="stsch-notice stsch-error" role="alert">
      {records ? "Could not refresh your schedule. Showing the last loaded shifts."
        : "Could not load your schedule. Refresh to try again."}
    </p>}
    {status === "refreshed" && !pending && <p className="stsch-result" role="status">Schedule refreshed.</p>}
    {records && <ScheduleContent records={records} today={today}
      selectedWeek={selectedWeek} onWeekChange={setSelectedWeek} />}
  </div>;
}

export default function StaffSchedule() {
  const { user, isAuthenticated } = useAuth();
  return isAuthenticated && user
    ? <MySchedule key={`${user.id}:${user.role}`} accountId={user.id} />
    : null;
}
