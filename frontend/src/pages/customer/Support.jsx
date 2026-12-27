import { useCallback, useEffect, useRef, useState } from "react";
import { FiArrowLeft, FiChevronRight, FiLock, FiPlus, FiRefreshCw, FiSend } from "react-icons/fi";

import { useAuth } from "../../hooks";
import AccountLayout from "../../components/account/AccountLayout";
import { supportApi } from "../../api/supportApi";
import {
  formatSupportDate,
  getMessagePreview,
  normalizeSupportTicket,
  priorityLabels,
  supportStatusLabels,
} from "../../components/staff/support/staffSupport.helpers";

const emptyForm = { subject: "", message: "" };
const emptyDetail = { id: null, ticket: null, loading: false, error: "" };
const badgeLabels = { OPEN: "open", IN_PROGRESS: "progress", RESOLVED: "resolved" };

function readTicket(value) {
  if (!value?.id || typeof value.subject !== "string") throw new Error("Invalid conversation response");
  const ticket = normalizeSupportTicket(value);
  const conversation = [...ticket.conversation].sort((a, b) => timeValue(a.createdAt) - timeValue(b.createdAt));
  return { ...ticket, conversation, priority: value.priority };
}

function upsert(tickets, ticket) {
  return [ticket, ...(tickets || []).filter(item => item.id !== ticket.id)];
}

function timeValue(value) {
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
}

function SupportTime({ value }) {
  if (!value || !timeValue(value)) return null;
  return <time dateTime={new Date(value).toISOString()}>{formatSupportDate(value)}</time>;
}

function TicketStatus({ status }) {
  return (
    <span className={`sf-support-status sf-support-status--${badgeLabels[status] || "neutral"}`}>
      {supportStatusLabels[status] || status}
    </span>
  );
}

function Message({ entry }) {
  const customer = entry.senderType === "CUSTOMER";
  return (
    <li className={`sf-support-message${customer ? " is-customer" : ""}`}>
      <article>
        <div className="sf-support-message-meta">
          <strong>{customer ? "You" : (entry.senderName || "Support") + (entry.senderType === "ADMIN" ? " (Admin)" : " (Staff)")}</strong>
          <SupportTime value={entry.createdAt} />
        </div>
        <p>{entry.message || "No text in this message."}</p>
      </article>
    </li>
  );
}

export default function Support() {
  const {user}=useAuth();
  return user ? <CustomerSupport key={user.id}/> : null;
}

function CustomerSupport() {
  const [list, setList] = useState({ tickets: null, loading: true, error: "" });
  const [detail, setDetail] = useState(emptyDetail);
  const [threadView, setThreadView] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState("");
  const [drafts, setDrafts] = useState({});
  const [replyError, setReplyError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [sending, setSending] = useState(null);
  const selection = useRef(Number(new URLSearchParams(window.location.search).get("ticketId")) || null);
  const reads = useRef({ list: 0, detail: 0 });
  const writeLock = useRef(false);
  const mounted = useRef(false);
  const newButton = useRef(null);
  const subjectInput = useRef(null);
  const listPanel = useRef(null);
  const threadPanel = useRef(null);

  const saveDetail = useCallback(ticket => {
    selection.current = ticket.id;
    setDetail({ id: ticket.id, ticket, loading: false, error: "" });
    setList(current => ({ ...current, tickets: upsert(current.tickets, ticket) }));
  }, []);

  const loadDetail = useCallback(async id => {
    const request = ++reads.current.detail;
    selection.current = id;
    if (id === null) {
      setDetail(emptyDetail);
      return;
    }
    setDetail(current => ({ id, ticket: current.id === id ? current.ticket : null, loading: true, error: "" }));
    try {
      const data = await supportApi.getMyTicketDetail(id);
      const ticket = readTicket(data.ticket || data.message || data);
      if (String(ticket.id) !== String(id)) throw new Error("Conversation ID mismatch");
      if (request === reads.current.detail) saveDetail(ticket);
    } catch (error) {
      if (request !== reads.current.detail) return;
      const canKeepHistory = ![401, 403, 404].includes(error.response?.status);
      setDetail(current => ({
        ...current,
        ticket: canKeepHistory ? current.ticket : null,
        loading: false,
        error: error.response?.data?.message || "Could not load this conversation.",
      }));
    }
  }, [saveDetail]);

  const loadList = useCallback(async ({ announce = false } = {}) => {
    const request = ++reads.current.list;
    setList(current => ({ ...current, loading: true, error: "" }));
    try {
      const data = await supportApi.getMyTickets();
      const records = data.tickets ?? data.messages ?? data.data?.tickets ?? data.data?.messages;
      if (!Array.isArray(records)) throw new Error("Invalid conversation list");
      const tickets = records.map(readTicket);
      if (request !== reads.current.list) return;
      const selected = tickets.find(ticket => ticket.id === selection.current) || tickets[0];
      setList({ tickets, loading: false, error: "" });
      if (!selected) setThreadView(false);
      if (announce) setFeedback("Conversations refreshed.");
      await loadDetail(selected?.id ?? null);
    } catch (error) {
      if (request !== reads.current.list) return;
      setList(current => ({
        ...current,
        loading: false,
        error: error.response?.data?.message || "Could not load support conversations.",
      }));
    }
  }, [loadDetail]);

  useEffect(() => {
    const requests = reads.current;
    mounted.current = true;
    const timer = window.setTimeout(loadList, 0);
    return () => {
      window.clearTimeout(timer);
      mounted.current = false;
      requests.list++;
      requests.detail++;
    };
  }, [loadList]);

  useEffect(() => {
    if (formOpen) subjectInput.current?.focus();
  }, [formOpen]);

  const showThread = (moveFocus = false) => {
    setThreadView(true);
    if (moveFocus || window.matchMedia("(max-width: 899px)").matches) {
      window.requestAnimationFrame(() => threadPanel.current?.focus());
    }
  };

  const selectConversation = id => {
    setReplyError("");
    setFeedback("");
    showThread();
    if (id !== detail.id || detail.error) loadDetail(id);
  };

  const returnToList = () => {
    setThreadView(false);
    window.requestAnimationFrame(() => {
      listPanel.current?.querySelector('[aria-pressed="true"]')?.focus();
    });
  };

  const closeForm = () => {
    if (writeLock.current) return;
    setFormOpen(false);
    setFormError("");
    newButton.current?.focus();
  };

  const createTicket = async event => {
    event.preventDefault();
    if (writeLock.current || list.loading) return;
    if (!form.subject.trim() || !form.message.trim()) {
      setFormError("Enter a subject and a message.");
      return;
    }

    writeLock.current = true;
    setSending("create");
    setFormError("");
    setFeedback("");
    try {
      const data = await supportApi.submitContactForm(form);
      if (!mounted.current) return;
      if (data.ticket?.id && typeof data.ticket.subject === "string") {
        reads.current.detail++;
        saveDetail(readTicket(data.ticket));
      } else {
        await loadList();
      }
      if (!mounted.current) return;
      setForm(emptyForm);
      setFormOpen(false);
      setReplyError("");
      setFeedback("Conversation started.");
      showThread(true);
    } catch (error) {
      if (mounted.current) setFormError(error.response?.data?.message || "Could not start a conversation. Please try again.");
    } finally {
      writeLock.current = false;
      if (mounted.current) setSending(null);
    }
  };

  const ticket = detail.ticket;
  const draft = ticket ? drafts[ticket.id] || "" : "";
  const canReply = ticket && ticket.status !== "CLOSED";

  const reply = async event => {
    event.preventDefault();
    if (!canReply || detail.loading || detail.error || list.loading || writeLock.current || !draft.trim()) return;
    writeLock.current = true;
    setSending("reply");
    setReplyError("");
    setFeedback("");
    try {
      const data = await supportApi.replyToMyTicket(ticket.id, draft);
      if (!mounted.current) return;
      if (String(data.ticket?.id) === String(ticket.id) && typeof data.ticket.subject === "string") {
        saveDetail(readTicket(data.ticket));
      } else {
        await loadDetail(ticket.id);
      }
      if (!mounted.current) return;
      setDrafts(current => ({ ...current, [ticket.id]: "" }));
      setFeedback("Reply sent to support.");
    } catch (error) {
      if (mounted.current) setReplyError(error.response?.data?.message || "Could not send your reply. Please try again.");
    } finally {
      writeLock.current = false;
      if (mounted.current) setSending(null);
    }
  };

  useEffect(() => {
    if (!ticket || detail.loading || detail.error || list.loading || sending || ticket.status === "CLOSED") return;
    const timer = setInterval(() => { if (!document.hidden && !writeLock.current) void loadDetail(ticket.id); }, 20000);
    return () => clearInterval(timer);
  }, [ticket, detail.loading, detail.error, list.loading, sending, loadDetail]);

  const refresh = () => {
    if (list.loading || writeLock.current) return;
    setFeedback("");
    loadList({ announce: true });
  };

  const tickets = [...(list.tickets || [])].sort((a, b) =>
    timeValue(b.updatedAt || b.createdAt) - timeValue(a.updatedAt || a.createdAt),
  );
  const messages = ticket?.conversation || [];
  const busy = sending !== null;
  const creating = sending === "create";
  const canShowThread = threadView && detail.id !== null;

  return (
    <AccountLayout section="Customer Support">
      <section className="sf-support" aria-labelledby="support-heading">
        <header className="sf-support-heading">
          <div>
            <h2 id="support-heading">Customer Support</h2>
            <p>Ask about an order or continue a conversation with the NexStyle team.</p>
          </div>
          <div className="sf-support-actions">
            <button type="button" className="sf-button sf-button--secondary"
              onClick={refresh} disabled={list.loading || busy}>
              <FiRefreshCw aria-hidden="true" />{list.loading && list.tickets ? "Refreshing…" : "Refresh"}
            </button>
            <button type="button" className="sf-button" ref={newButton} aria-expanded={formOpen}
              aria-controls="support-new-conversation" disabled={busy}
              onClick={() => formOpen ? closeForm() : setFormOpen(true)}>
              <FiPlus aria-hidden="true" />New Conversation
            </button>
          </div>
        </header>

        <section id="support-new-conversation" className="sf-support-new" hidden={!formOpen}
          aria-labelledby="support-new-heading" onKeyDown={event => {
            if (event.key === "Escape" && !creating) closeForm();
          }}>
          <h3 id="support-new-heading">New conversation</h3>
          <form onSubmit={createTicket} className="sf-support-form">
            <label><span>Subject</span>
              <input className="sf-form-control" name="subject" ref={subjectInput} required
                value={form.subject} readOnly={creating}
                onChange={event => setForm(current => ({ ...current, subject: event.target.value }))} />
            </label>
            <label><span>Message</span>
              <textarea className="sf-form-control" name="message" rows={3} required
                value={form.message} readOnly={creating}
                onChange={event => setForm(current => ({ ...current, message: event.target.value }))} />
            </label>
            {formError && <p className="sf-support-feedback is-error" role="alert">{formError}</p>}
            <div className="sf-support-actions">
              <button type="submit" className="sf-button" disabled={busy || list.loading}>
                <FiSend aria-hidden="true" />{creating ? "Sending…" : "Send message"}
              </button>
              <button type="button" className="sf-button sf-button--secondary" disabled={creating}
                onClick={closeForm}>Cancel</button>
            </div>
          </form>
        </section>

        {feedback && <p className="sf-support-feedback" role="status">{feedback}</p>}
        {list.error && <p className="sf-support-feedback is-error" role="alert">
          {list.error}{list.tickets?.length ? " Showing the last loaded conversations." : ""}
        </p>}
        {list.loading && !list.tickets && <p className="sf-support-state" role="status">Loading conversations…</p>}
        {list.tickets && !tickets.length && !list.error && (
          <div className="sf-support-state sf-support-empty">
            <h3>No conversations yet</h3>
            <p>Start a conversation when you need help.</p>
          </div>
        )}

        {tickets.length > 0 && (
          <div className={`sf-support-workspace${canShowThread ? " is-thread-view" : ""}`}>
            <section ref={listPanel} className="sf-support-list" aria-labelledby="support-list-heading">
              <header><h3 id="support-list-heading">Conversations</h3></header>
              <ul>
                {tickets.map(item => {
                  const preview = item.conversation.at(-1)?.message || item.message;
                  return (
                    <li key={item.id}>
                      <button type="button" aria-pressed={item.id === detail.id} disabled={busy}
                        onClick={() => selectConversation(item.id)} className="sf-support-ticket"
                        aria-label={`Ticket #${item.id}: ${item.subject}`}>
                        <span className="sf-support-ticket-meta"><span>#{item.id}</span><TicketStatus status={item.status} /></span>
                        <strong>{item.subject}</strong>
                        {preview && <span className="sf-support-preview">{getMessagePreview(preview, 100)}</span>}
                        <span className="sf-support-ticket-meta">
                          <SupportTime value={item.updatedAt || item.createdAt} /><FiChevronRight aria-hidden="true" />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className="sf-support-thread" ref={threadPanel} tabIndex={-1} aria-label="Selected conversation">
              <button type="button" className="sf-text-link sf-support-back" onClick={returnToList} disabled={busy}>
                <FiArrowLeft aria-hidden="true" />Back to conversations
              </button>
              {detail.error && (
                <div className="sf-support-state">
                  <p className="sf-support-feedback is-error" role="alert">
                    {detail.error}{ticket ? " Showing the last loaded messages." : ""}
                  </p>
                  <button type="button" className="sf-text-link" onClick={() => loadDetail(detail.id)} disabled={busy || list.loading}>
                    Retry conversation
                  </button>
                </div>
              )}
              {detail.loading && <p className="sf-support-state" role="status">
                {ticket ? "Refreshing message history…" : "Loading message history…"}
              </p>}
              {!ticket && !detail.loading && !detail.error && <p className="sf-support-state">Select a conversation to read its messages.</p>}
              {ticket && (
                <>
                  <header className="sf-support-thread-head">
                    <p>Ticket #{ticket.id}</p>
                    <h3>{ticket.subject}</h3>
                    <div><TicketStatus status={ticket.status} />
                      {ticket.priority && <span>Priority: {priorityLabels[ticket.priority] || ticket.priority}</span>}
                    </div>
                  </header>
                  <ol className="sf-support-messages" aria-label="Message history">
                    {messages.map(entry => <Message key={entry.id} entry={entry} />)}
                  </ol>
                  {canReply ? (
                    <form onSubmit={reply} className="sf-support-form sf-support-composer">
                      <label><span>Your reply</span>
                        <textarea className="sf-form-control" rows={3} required value={draft}
                          disabled={detail.loading || Boolean(detail.error)} readOnly={sending === "reply"}
                          onChange={event => setDrafts(current => ({ ...current, [ticket.id]: event.target.value }))} />
                      </label>
                      {replyError && <p className="sf-support-feedback is-error" role="alert">{replyError}</p>}
                      {detail.error && <p>Refresh this conversation before sending a reply.</p>}
                      <button type="submit" className="sf-button"
                        disabled={busy || detail.loading || Boolean(detail.error) || list.loading || !draft.trim()}>
                        <FiSend aria-hidden="true" />{sending === "reply" ? "Sending…" : "Send reply"}
                      </button>
                    </form>
                  ) : (
                    <p className="sf-support-closed"><FiLock aria-hidden="true" />This conversation is closed and cannot accept replies.</p>
                  )}
                </>
              )}
            </section>
          </div>
        )}
      </section>
    </AccountLayout>
  );
}
