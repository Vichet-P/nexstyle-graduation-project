import { useCallback, useEffect, useRef, useState } from "react";
import { employeeApi } from "../../../api/employeeApi";
import { staffScheduleApi } from "../../../api/staffScheduleApi";
import { compareSchedules } from "./schedulePresentation";

const successMessages = { create: "Schedule added.", edit: "Schedule updated.", delete: "Schedule deleted." };
const failedMessages = { create: "The schedule could not be added.", edit: "The schedule could not be updated.", delete: "The schedule could not be deleted." };
const knownErrors = new Map([
  ["Employee not found.", "The selected account is no longer available."],
  ["Only staff/admin can have schedules.", "Select a staff or administrator account."],
  ["Schedule not found.", "This schedule could not be found. Refresh and try again."],
]);

export function useScheduleDirectory() {
  const session = useRef(null);
  const [staff, setStaff] = useState(null);
  const [records, setRecords] = useState(null);
  const [staffError, setStaffError] = useState(false);
  const [scheduleError, setScheduleError] = useState("");
  const [pending, setPending] = useState("refresh");
  const [feedback, setFeedback] = useState(null);

  const read = useCallback(async current => {
    const [accounts, schedules] = await Promise.allSettled([employeeApi.getEmployees(), staffScheduleApi.getSchedules()]);
    if (!current.active) return false;

    const accountRows = accounts.status === "fulfilled" && accounts.value?.success !== false
      ? accounts.value?.staff ?? accounts.value?.employees : null;
    const scheduleRows = schedules.status === "fulfilled" && schedules.value?.success !== false
      ? schedules.value?.schedules : null;
    const staffOk = Array.isArray(accountRows);
    const schedulesOk = Array.isArray(scheduleRows);
    if (staffOk) setStaff(accountRows.filter(account => account.role === "STAFF" || account.role === "ADMIN"));
    if (schedulesOk) setRecords([...scheduleRows].sort(compareSchedules));
    current.schedulesStale = !schedulesOk;
    current.staffStale = !staffOk;
    setStaffError(!staffOk);
    setScheduleError(schedulesOk ? "" : "read");
    return staffOk && schedulesOk;
  }, []);

  const refresh = useCallback(async (current = session.current) => {
    if (!current?.active || current.busy) return;
    current.busy = true;
    setPending("refresh");
    setFeedback(null);
    try {
      await read(current);
    } finally {
      current.busy = false;
      if (current.active) setPending("");
    }
  }, [read]);

  useEffect(() => {
    const current = { active: true, busy: false, schedulesStale: true, staffStale: true };
    session.current = current;
    const timer = setTimeout(() => void refresh(current), 0);
    return () => { current.active = false; clearTimeout(timer); session.current = null; };
  }, [refresh]);

  async function save(kind, target, payload) {
    const current = session.current;
    if (!current?.active || current.busy || current.schedulesStale || (kind !== "delete" && current.staffStale)) return null;
    current.busy = true;
    setPending(kind);
    setFeedback(null);
    try {
      const response = await ({
        create: () => staffScheduleApi.createSchedule(payload),
        edit: () => staffScheduleApi.updateSchedule(target.id, payload),
        delete: () => staffScheduleApi.deleteSchedule(target.id),
      }[kind])();
      if (response?.success !== true) throw new Error("Unconfirmed schedule update");
      if (!current.active) return null;
      if (kind === "delete") {
        setRecords(previous => previous.filter(record => record.id !== target.id));
      } else if (Number.isInteger(response.schedule?.id)) {
        const saved = response.schedule;
        setRecords(previous => [...previous.filter(record => record.id !== saved.id), saved].sort(compareSchedules));
      }
      const refreshed = await read(current);
      if (!current.active) return null;
      setFeedback({ text: successMessages[kind] + (refreshed ? "" : " Some schedule information could not refresh."), warning: !refreshed });
      return { success: true };
    } catch (error) {
      if (!current.active) return null;
      const status = error.response?.status;
      const message = error.response?.data?.message;
      const uncertain = !status || status >= 500 || message === "Internal server error";
      if (uncertain) {
        current.schedulesStale = true;
        setScheduleError("uncertain");
      }
      return {
        success: false,
        message: uncertain ? "The change could not be confirmed. Refresh before trying again."
          : knownErrors.get(message) || failedMessages[kind],
      };
    } finally {
      current.busy = false;
      if (current.active) setPending("");
    }
  }

  return { staff, records, staffError, scheduleError, pending, feedback, refresh, save };
}
