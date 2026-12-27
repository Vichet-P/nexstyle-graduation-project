import { useCallback, useEffect, useRef, useState } from "react";
import { employeeApi } from "../../../api/employeeApi";

const serverMessages = new Map([
  ["Email already exists.", "This email address is already in use."],
  ["Employee not found.", "This account is no longer in the directory. Refresh before trying again."],
  ["Password must be at least 6 characters.", "Use a password with at least 6 characters."],
  ["Invalid role.", "Select a supported account role."],
]);

const savedCopy = {
  create: "Staff account created.",
  edit: "Staff account updated.",
  enable: "Staff account enabled.",
  disable: "Staff account disabled.",
  password: "Staff password reset.",
};
const failedCopy = {
  create: "The account could not be created.",
  edit: "The account changes could not be saved.",
  enable: "The account could not be enabled.",
  disable: "The account could not be disabled.",
  password: "The password could not be reset.",
};

function mutationError(error, kind) {
  const status = error.response?.status;
  if (status === 401 || status === 403) return "You are no longer authorized to make this change.";
  if (!status || status >= 500) return `${failedCopy[kind]} The outcome could not be confirmed. Refresh the directory before trying again.`;
  return serverMessages.get(error.response.data?.message) || failedCopy[kind];
}

export function useStaffDirectory() {
  const session = useRef(null);
  const [rows, setRows] = useState(null);
  const [failure, setFailure] = useState("");
  const [pending, setPending] = useState("refresh");
  const [feedback, setFeedback] = useState(null);

  const load = useCallback(async current => {
    try {
      const result = await employeeApi.getEmployees();
      const accounts = result.staff ?? result.employees;
      if (result.success === false || !Array.isArray(accounts)) throw new Error("Invalid directory response");
      if (!current.active) return false;
      current.stale = false;
      setRows(accounts);
      setFailure("");
      return true;
    } catch {
      if (current.active) {
        current.stale = true;
        setFailure("read");
      }
      return false;
    }
  }, []);

  const refresh = useCallback(async (current = session.current) => {
    if (!current?.active || current.busy) return;
    current.busy = true;
    setPending("refresh");
    setFeedback(null);
    try {
      await load(current);
    } finally {
      current.busy = false;
      if (current.active) setPending("");
    }
  }, [load]);

  useEffect(() => {
    const current = { active: true, stale: true, busy: false };
    session.current = current;
    const timer = setTimeout(() => void refresh(current), 0);
    return () => {
      current.active = false;
      clearTimeout(timer);
      session.current = null;
    };
  }, [refresh]);

  async function save(kind, target, payload) {
    const current = session.current;
    if (!current?.active || current.busy || current.stale) return null;
    if (kind !== "create" && !rows?.some(row => row.id === target?.id && row.role === "STAFF")) return null;

    current.busy = true;
    setPending(kind);
    setFeedback(null);
    try {
      const response = await ({
        create: () => employeeApi.createEmployee(payload),
        edit: () => employeeApi.updateEmployee(target.id, payload),
        enable: () => employeeApi.updateEmployeeStatus(target.id, true),
        disable: () => employeeApi.updateEmployeeStatus(target.id, false),
        password: () => employeeApi.resetEmployeePassword(target.id, payload.newPassword),
      }[kind])();
      if (response?.success !== true) throw new Error("Unexpected mutation result");
      if (!current.active) return null;

      // Preserve server-confirmed data if the subsequent directory refresh fails.
      const staff = response.staff;
      if ((kind === "create" && Number.isInteger(staff?.id)) || (kind !== "create" && staff?.id === target.id)) {
        setRows(previous => kind === "create" && !previous.some(row => row.id === staff.id)
          ? [staff, ...previous]
          : previous.map(row => row.id === staff.id ? staff : row));
      }
      const refreshed = await load(current);
      if (!current.active) return null;
      setFeedback({ text: savedCopy[kind] + (refreshed ? "" : " The directory could not refresh."), warning: !refreshed });
      return { success: true };
    } catch (error) {
      if (!current.active) return null;
      const status = error.response?.status;
      if (!status || status >= 500) {
        current.stale = true;
        setFailure("uncertain");
      }
      return { success: false, message: mutationError(error, kind) };
    } finally {
      current.busy = false;
      if (current.active) setPending("");
    }
  }

  return { rows, failure, pending, feedback, refresh, save };
}
