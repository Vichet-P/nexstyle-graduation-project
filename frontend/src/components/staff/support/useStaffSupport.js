import { useCallback, useEffect, useRef, useState } from "react";
import { supportApi } from "../../../api/supportApi";
import { normalizeSupportTicket, normalizeSupportTickets } from "./staffSupport.helpers";

const accessDenied = (error) => [401, 403].includes(error?.response?.status);

function inboxEntry(ticket) {
  const { id, name, email, subject, message, status, priority, isReadByStaff, updatedAt, conversation } = ticket;
  return { id, name, email, subject, message, status, priority, isReadByStaff, updatedAt,
    preview: conversation.at(-1)?.message || message };
}

function responseTicket(response, ticketId) {
  if (response?.success !== true || String(response.ticket?.id) !== ticketId) {
    throw new Error("Invalid support ticket response");
  }
  return normalizeSupportTicket(response.ticket);
}

export function useStaffSupport(onDenied) {
  const requests = useRef({ active: false, inbox: null, details: new Map(), mutation: null });
  const [inbox, setInbox] = useState({ loading: true, tickets: null, error: false });
  const [pending, setPending] = useState(null);
  const [feedback, setFeedback] = useState("");

  const handleDenied = useCallback(error => {
    if (!accessDenied(error)) return false;
    if (requests.current.active) {
      requests.current.active = false;
      onDenied(true);
    }
    return true;
  }, [onDenied]);

  const loadInbox = useCallback(async () => {
    const current = requests.current;
    if (!current.active) return;
    const read = new Map();
    current.inbox = read;
    setInbox(previous => ({ ...previous, loading: true, error: false }));

    try {
      const response = await supportApi.getTickets();
      if (response?.success !== true || !Array.isArray(response.messages ?? response.tickets)) {
        throw new Error("Invalid support inbox response");
      }
      const tickets = normalizeSupportTickets(response).map(ticket => read.get(ticket.id) ?? inboxEntry(ticket));
      if (current.active && current.inbox === read) setInbox({ loading: false, tickets, error: false });
    } catch (error) {
      if (handleDenied(error)) return;
      if (current.active && current.inbox === read) {
        setInbox(previous => ({ ...previous, loading: false, error: true }));
      }
    } finally {
      if (current.inbox === read) current.inbox = null;
    }
  }, [handleDenied]);

  useEffect(() => {
    const current = requests.current;
    current.active = true;
    const timer = setTimeout(() => void loadInbox(), 0);
    return () => {
      clearTimeout(timer);
      current.active = false;
      current.inbox = null;
      current.details.clear();
    };
  }, [loadInbox]);

  const publishTicket = useCallback(ticket => {
    const current = requests.current;
    if (!current.active) return;
    const entry = inboxEntry(ticket);
    current.inbox?.set(ticket.id, entry);
    setInbox(previous => ({
      ...previous,
      tickets: previous.tickets?.map(row => row.id === entry.id ? entry : row) ?? null,
    }));
  }, []);

  const readTicket = useCallback(async id => {
    const current = requests.current;
    const mutation = current.mutation;
    if (mutation?.id === id) await mutation.finished;
    if (!current.active) return null;

    const read = Symbol();
    current.details.set(id, read);
    try {
      const ticket = responseTicket(await supportApi.getTicketDetail(id), id);
      if (current.details.get(id) === read) publishTicket(ticket);
      return ticket;
    } finally {
      if (current.details.get(id) === read) current.details.delete(id);
    }
  }, [publishTicket]);

  async function mutate(id, action, value) {
    const current = requests.current;
    if (!current.active || current.mutation) return null;

    const reply = action === "reply";
    let finish;
    const finished = new Promise(resolve => { finish = resolve; });
    current.mutation = { id, finished };
    current.details.delete(id);
    setPending({ id, action });
    setFeedback("");

    try {
      const response = reply ? await supportApi.replyToTicket(id, value) : await supportApi.updateTicketStatus(id, value);
      const ticket = responseTicket(response, id);
      if (!current.active) return null;
      publishTicket(ticket);
      setFeedback(reply
        ? (response.deliveryMethod === "EXTERNAL_EMAIL"
          ? `Reply saved to ticket #${id}. Email delivery is unverified.`
          : `Reply sent on ticket #${id}.`)
        : `Status updated on ticket #${id}.`);
      void loadInbox();
      return ticket;
    } catch (error) {
      if (handleDenied(error) || !current.active) return null;
      throw error;
    } finally {
      current.mutation = null;
      finish();
      if (current.active) setPending(null);
    }
  }

  return { inbox, pending, feedback, loadInbox, readTicket, handleDenied, mutate };
}

export function useSupportConversation(ticketId, { readTicket, handleDenied, mutate }) {
  const requests = useRef({ active: false, version: 0, writing: false });
  const [view, setView] = useState({ ticket: null, loading: true, error: "" });
  const [draft, setDraft] = useState("");
  const [failure, setFailure] = useState("");
  const [needsRefresh, setNeedsRefresh] = useState(false);

  const load = useCallback(async (clearFailure = false) => {
    const current = requests.current;
    const version = ++current.version;
    const isCurrent = () => current.active && current.version === version;
    setView(previous => ({ ...previous, loading: true, error: "" }));

    try {
      const ticket = await readTicket(ticketId);
      if (!isCurrent() || !ticket) return;
      setView({ ticket, loading: false, error: "" });
      setNeedsRefresh(false);
      if (clearFailure) setFailure("");
    } catch (error) {
      if (handleDenied(error) || !isCurrent()) return;
      const missing = error.response?.status === 404;
      setView(previous => ({
        ticket: missing ? null : previous.ticket,
        loading: false,
        error: missing ? "This support ticket could not be found." : "Could not load this conversation.",
      }));
    }
  }, [handleDenied, readTicket, ticketId]);

  useEffect(() => {
    const current = requests.current;
    current.active = true;
    const timer = setTimeout(() => {
      if (/^[1-9]\d*$/.test(ticketId) && Number.isSafeInteger(Number(ticketId))) void load();
      else setView({ ticket: null, loading: false, error: "This support ticket could not be found." });
    }, 0);

    return () => {
      clearTimeout(timer);
      current.active = false;
      current.version++;
    };
  }, [load, ticketId]);

  async function submit(action, value) {
    const current = requests.current;
    if (current.writing || view.loading || view.error || needsRefresh || !view.ticket || view.ticket.status === "CLOSED") return;
    current.writing = true;
    setFailure("");
    try {
      const ticket = await mutate(ticketId, action, value);
      if (!current.active || !ticket) return;
      setView({ ticket, loading: false, error: "" });
      if (action === "reply") setDraft("");
      return true;
    } catch (error) {
      if (!current.active) return;
      const status = error.response?.status;
      if (status === 409 || status === 404) {
        setFailure(status === 409 ? (error.response?.data?.message || "Refresh the conversation. Your draft was kept.") : "The ticket could not be found.");
        await load();
      } else if (!status || status >= 500) {
        setNeedsRefresh(true);
        setFailure(action === "reply"
          ? "Delivery could not be confirmed. Your draft was kept. Check the conversation before sending again."
          : "The status change could not be confirmed. Check the conversation before trying again.");
      } else {
        setFailure(action === "reply" ? "Could not send your reply. Your draft was kept." : "Could not update ticket status.");
      }
    } finally {
      current.writing = false;
    }
  }

  return { view, draft, setDraft, failure, needsRefresh, load, submit };
}
