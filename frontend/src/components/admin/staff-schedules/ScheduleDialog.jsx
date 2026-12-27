import { useEffect, useRef, useState } from "react";
import { workDateKey } from "../../../utils/businessTime";
import { accountLabel, formatDay, shiftLabel, shiftOptions } from "./schedulePresentation";

export default function ScheduleDialog({ action, staff, pending, blocked, refresh, save, dismiss }) {
  const { kind, record, defaultUser } = action;
  const removing = kind === "delete";
  const editing = kind === "edit";
  const originalDay = record ? workDateKey(record.workDate) : "";
  const [form, setForm] = useState(() => ({
    userId: String(record?.userId ?? defaultUser ?? ""),
    workDate: originalDay,
    shift: record?.shift ?? "MORNING",
  }));
  const [failure, setFailure] = useState("");
  const dialog = useRef(null);
  const lock = useRef(false);
  const eligible = staff.some(account => String(account.id) === form.userId);
  const legacy = record?.shift && !shiftOptions.some(([value]) => value === record.shift);
  const title = removing ? "Delete schedule?" : editing ? "Edit schedule" : "Add schedule";

  useEffect(() => {
    const panel = dialog.current;
    panel.showModal();
    return () => panel.close();
  }, []);

  function update(field, value) {
    setForm(previous => ({ ...previous, [field]: value }));
    setFailure("");
  }

  async function submit(event) {
    event.preventDefault();
    if (lock.current || pending || blocked || (!removing && !eligible)) return;
    lock.current = true;
    setFailure("");
    try {
      const payload = removing ? undefined : {
        userId: Number(form.userId),
        // An unchanged timestamp is preserved by the existing partial PATCH.
        ...(!editing || form.workDate !== originalDay ? { workDate: form.workDate } : {}),
        shift: form.shift,
      };
      const result = await save(kind, record, payload);
      if (result?.success) dismiss();
      else if (result) setFailure(result.message);
    } finally {
      lock.current = false;
    }
  }

  return <dialog className="asched-dialog" ref={dialog} aria-labelledby="asched-dialog-title" aria-describedby="asched-dialog-description"
    onCancel={event => { event.preventDefault(); if (!pending && !lock.current) dismiss(); }}>
    <h2 className="nx-admin-section-title" id="asched-dialog-title">{title}</h2>
    <p id="asched-dialog-description" className="asched-muted">{removing
      ? "This removes only the schedule entry shown below."
      : "Choose an account, a work date in Vietnam, and a shift."}</p>
    {removing && <p className="asched-delete-target">
      <strong>{accountLabel(record.user)} · ID {record.userId}</strong>
      <span>{formatDay(originalDay)} · {shiftLabel(record.shift)} · Schedule #{record.id}</span>
    </p>}
    <form className="asched-form" onSubmit={submit}>
      {!removing && <fieldset className="asched-fields" disabled={Boolean(pending)}>
        <label>Staff account
          <select className="nx-admin-control" value={form.userId} required autoFocus
            onChange={event => update("userId", event.target.value)}>
            <option value="">Select an account</option>
            {form.userId && !eligible && <option value={form.userId} disabled>Account {form.userId} unavailable</option>}
            {staff.map(account => <option key={account.id} value={account.id}>
              {accountLabel(account)} · ID {account.id} · {account.role === "ADMIN" ? "Administrator" : "Staff"}{account.isActive === false ? " (disabled)" : ""}
            </option>)}
          </select>
        </label>
        <div className="asched-form-grid">
          <label>Work date
            <input className="nx-admin-control" type="date" value={form.workDate} required
              onChange={event => update("workDate", event.target.value)} />
          </label>
          <label>Shift
            <select className="nx-admin-control" required value={form.shift} onChange={event => update("shift", event.target.value)}>
              {legacy && <option value={record.shift}>{shiftLabel(record.shift)} (existing)</option>}
              {shiftOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
      </fieldset>}
      {failure && <p className="asched-notice asched-notice--error" role="alert">{failure}</p>}
      <div className="nx-admin-toolbar asched-dialog-actions">
        <button className="nx-admin-button asched-secondary" type="button" autoFocus={removing} disabled={Boolean(pending)}
          onClick={dismiss}>Cancel</button>
        {blocked && <button className="nx-admin-button asched-secondary" type="button" disabled={Boolean(pending)}
          onClick={() => void refresh()}>Refresh data</button>}
        <button className={`nx-admin-button nx-admin-button--primary${removing ? " asched-danger" : ""}`} type="submit"
          disabled={Boolean(pending || blocked || (!removing && !eligible))}>
          {pending === kind ? removing ? "Deleting…" : "Saving…" : removing ? "Delete schedule" : "Save schedule"}
        </button>
      </div>
    </form>
  </dialog>;
}
