import { useCallback, useEffect, useRef, useState } from "react";
import { staffScheduleApi } from "../../../api/staffScheduleApi";

export function useMySchedule(accountId) {
  const session = useRef(null);
  const [view, setView] = useState({ records: null, pending: true, status: "" });

  const refresh = useCallback(async (initial = false) => {
    const current = session.current;
    if (!current || current.busy) return;

    current.busy = true;
    setView(previous => ({ ...previous, pending: true, status: "" }));
    try {
      const response = await staffScheduleApi.getMySchedules();
      if (!current.active) return;
      if (response?.success !== true || !Array.isArray(response.schedules)) {
        throw new Error("Invalid schedule response");
      }
      if (response.schedules.some(record => record?.userId == null || String(record.userId) !== String(accountId))) {
        setView({ records: null, pending: false, status: "error" });
        return;
      }
      setView({ records: response.schedules, pending: false, status: initial ? "" : "refreshed" });
    } catch (error) {
      if (!current.active) return;
      const denied = [401, 403].includes(error?.response?.status);
      setView(previous => ({ records: denied ? null : previous.records, pending: false, status: denied ? "denied" : "error" }));
    } finally {
      current.busy = false;
    }
  }, [accountId]);

  useEffect(() => {
    const current = { active: true, busy: false };
    session.current = current;
    const timer = setTimeout(() => void refresh(true), 0);
    return () => {
      clearTimeout(timer);
      current.active = false;
      session.current = null;
    };
  }, [refresh]);

  return { view, refresh };
}
