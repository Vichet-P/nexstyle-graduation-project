import { useCallback, useEffect, useRef, useState } from "react";
import { visualIndexApi } from "../../../api/visualIndexApi";

const POLL_INTERVAL = 3000;

export const isIndexBusy = job =>
  Boolean(job?.active || job?.externalLock || ["queued", "running"].includes(job?.state));

export function useVisualIndexStatus() {
  const session = useRef(null);
  const [data, setData] = useState(null);
  const [statusFailed, setStatusFailed] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [requestMessage, setRequestMessage] = useState("");

  // Scheduled and manual refreshes share a single request and timer.
  const load = useCallback(function loadStatus(current, manual = false) {
    if (!current || current.controller.signal.aborted || current.starting) return;
    if (current.request) return current.request;
    clearTimeout(current.timer);
    if (manual) setReloading(true);

    current.request = (async () => {
      const signal = current.controller.signal;
      try {
        const result = await visualIndexApi.status(AbortSignal.any([signal, AbortSignal.timeout(15000)]));
        if (signal.aborted) return;
        current.data = result;
        current.stale = false;
        setData(result);
        setStatusFailed(false);
      } catch {
        if (signal.aborted) return;
        current.stale = true;
        setStatusFailed(true);
      } finally {
        current.request = null;
        if (!signal.aborted) {
          setReloading(false);
          if (!current.starting) current.timer = setTimeout(() => loadStatus(current), POLL_INTERVAL);
        }
      }
    })();
    return current.request;
  }, []);

  useEffect(() => {
    const current = { controller: new AbortController() };
    session.current = current;
    current.timer = setTimeout(() => load(current), 0);
    return () => {
      current.controller.abort();
      clearTimeout(current.timer);
      session.current = null;
    };
  }, [load]);

  const start = async () => {
    const current = session.current;
    if (!current || current.starting || current.stale ||
      !current.data?.model?.artifactsVerified || isIndexBusy(current.data?.refresh)) return;

    current.starting = true;
    clearTimeout(current.timer);
    setStarting(true);
    setRequestMessage("");
    const signal = current.controller.signal;
    try {
      // Settle any earlier status read before submitting so it cannot replace the accepted job.
      if (current.request) await current.request;
      if (signal.aborted) return;
      if (current.stale || !current.data?.model?.artifactsVerified || isIndexBusy(current.data?.refresh)) {
        setRequestMessage("Index status changed before submission. Review the current status and try again when maintenance is available.");
        return;
      }
      const result = await visualIndexApi.refresh();
      if (signal.aborted) return;
      current.data = { ...current.data, refresh: result.refresh };
      setData(current.data);
    } catch (error) {
      if (signal.aborted) return;
      setRequestMessage(error.response?.status === 409
        ? "Another process is using the index. Wait for it to finish before trying again."
        : error.response
          ? "The index refresh could not start. Review index status before trying again."
          : "The refresh request could not be confirmed. Check job status before trying again.");
    } finally {
      current.starting = false;
      if (!signal.aborted) {
        setStarting(false);
        current.timer = setTimeout(() => load(current), 0);
      }
    }
  };

  return { data, statusFailed, reloading, starting, requestMessage, reload: () => load(session.current, true), start };
}

