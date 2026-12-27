import { useEffect, useRef, useState } from "react";
import { employeeApi } from "../../../api/employeeApi";

const initialDirectory = { accounts: null, catalog: null, revision: -1, failed: false };
const initialAssignments = { accountId: null, rows: null, revision: -1, failed: false };

export function usePermissionDirectory() {
  const [directory, setDirectory] = useState(initialDirectory);
  const [baseRevision, setBaseRevision] = useState(0);
  const [assignmentRevision, setAssignmentRevision] = useState(0);
  const [selection, setSelection] = useState(null);
  const [assignments, setAssignments] = useState(initialAssignments);
  const [pending, setPending] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const lock = useRef(false);
  const mounted = useRef(false);

  const selected = directory.accounts?.find(account => account.id === selection)
    ?? directory.accounts?.find(account => account.role === "STAFF") ?? null;
  const accountId = selected?.role === "STAFF" ? selected.id : null;
  const snapshot = accountId !== null && assignments.accountId === accountId ? assignments : initialAssignments;
  const refreshing = directory.revision !== baseRevision;
  const loadingAssignments = accountId !== null && snapshot.revision !== assignmentRevision;
  const disabled = accountId === null || refreshing || directory.failed || loadingAssignments
    || snapshot.failed || !snapshot.rows || needsRefresh || Boolean(pending);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let ignore = false;
    Promise.all([employeeApi.getEmployees(), employeeApi.getPermissions()]).then(([people, definitions]) => {
      const accounts = people.staff ?? people.employees;
      if (people.success === false || definitions.success === false || !Array.isArray(accounts) || !Array.isArray(definitions.permissions)) {
        throw new Error("Incomplete permissions directory");
      }
      if (!ignore) setDirectory({
        accounts: accounts.filter(account => account.role === "STAFF" || account.role === "ADMIN"),
        catalog: definitions.permissions,
        revision: baseRevision,
        failed: false,
      });
    }).catch(() => {
      if (!ignore) setDirectory(previous => ({ ...previous, revision: baseRevision, failed: true }));
    });
    return () => { ignore = true; };
  }, [baseRevision]);

  useEffect(() => {
    if (accountId === null) return;
    let ignore = false;
    employeeApi.getEmployeePermissions(accountId).then(response => {
      if (response.success === false || !Array.isArray(response.permissions)
        || response.permissions.some(row => row.userId !== accountId || !Number.isInteger(row.permissionId))) {
        throw new Error("Invalid permission assignments");
      }
      if (!ignore) setAssignments({ accountId, rows: response.permissions, revision: assignmentRevision, failed: false });
    }).catch(() => {
      if (!ignore) setAssignments(previous => ({
        accountId,
        rows: previous.accountId === accountId ? previous.rows : null,
        revision: assignmentRevision,
        failed: true,
      }));
    });
    return () => { ignore = true; };
  }, [accountId, assignmentRevision]);

  function select(id) {
    if (lock.current || id === selected?.id) return;
    setSelection(id);
    setAssignmentRevision(value => value + 1);
    setFeedback(null);
    setNeedsRefresh(false);
  }

  function refresh() {
    if (lock.current || refreshing) return;
    setFeedback(null);
    setNeedsRefresh(false);
    setBaseRevision(value => value + 1);
    setAssignmentRevision(value => value + 1);
  }

  async function toggle(permission) {
    if (disabled || lock.current || !directory.catalog?.some(item => item.id === permission.id)) return;
    const remove = snapshot.rows.some(row => row.permissionId === permission.id);
    lock.current = true;
    setPending(permission.id);
    setFeedback(null);
    try {
      const response = await (remove
        ? employeeApi.removePermission(accountId, permission.id)
        : employeeApi.assignPermission(accountId, permission.id));
      if (response?.success !== true) throw new Error("Unconfirmed permission change");
      if (!mounted.current) return;

      // Keep the confirmed change if rereading assignments fails. Leave every other assignment intact.
      setAssignments(previous => ({
        ...previous,
        rows: remove ? previous.rows.filter(row => row.permissionId !== permission.id)
          : [...previous.rows, { userId: accountId, permissionId: permission.id, permission }],
      }));
      setFeedback({ accountId, type: "success", message: remove ? "Permission removed." : "Permission assigned." });
      setAssignmentRevision(value => value + 1);
    } catch (error) {
      if (!mounted.current) return;
      const status = error.response?.status;
      if (status === 401 || status === 403) {
        setNeedsRefresh(true);
        setFeedback({ accountId, type: "error", message: "You are no longer authorized to change permissions." });
      } else {
        setNeedsRefresh(true);
        setFeedback({ accountId, type: "error", message: !status || status >= 500
          ? "The change could not be confirmed. Refresh before trying again."
          : "The permission change was rejected. Refresh before trying again." });
      }
    } finally {
      lock.current = false;
      if (mounted.current) setPending(null);
    }
  }

  return {
    directory, selected, snapshot, refreshing, loadingAssignments, disabled, pending,
    feedback: feedback?.accountId === accountId ? feedback : null, select, refresh, toggle,
  };
}
