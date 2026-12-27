import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Send } from "lucide-react";
import { formatSupportDate, priorityLabels, supportStatusLabels } from "./staffSupport.helpers";
import { useSupportConversation } from "./useStaffSupport";

const statusActions = [
  ["IN_PROGRESS", "In progress"],
  ["RESOLVED", "Resolve"],
  ["CLOSED", "Close ticket"],
];

export default function StaffSupportDetailPanel({ basePath, ticketId, support }) {
  const { view: { ticket, loading, error }, draft, setDraft, failure, needsRefresh, load, submit } =
    useSupportConversation(ticketId, support);
  const heading = useRef(null);
  const busy = Boolean(support.pending);
  const sending = support.pending?.id === ticketId && support.pending.action === "reply";
  const updating = support.pending?.id === ticketId && support.pending.action === "status";
  const closed = ticket?.status === "CLOSED";
  const blocked = busy || loading || Boolean(error) || needsRefresh;

  useEffect(() => {
    if (blocked || !ticket || closed) return;
    const timer = setInterval(() => { if (!document.hidden) void load(); }, 20000);
    return () => clearInterval(timer);
  }, [blocked, ticket, closed, load]);
  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <section className="ss-panel ss-conversation" aria-labelledby="ss-conversation-heading">
      <header className="ss-conversation-head">
        <Link className="nxs-action ss-back" to={basePath}>
          <ArrowLeft size={16} aria-hidden="true" />Back to conversations
        </Link>
        <p className="ss-muted">Ticket #{ticketId}</p>
        <h2 id="ss-conversation-heading" ref={heading} tabIndex={-1}>
          {ticket?.subject || "Conversation"}
        </h2>
        {ticket && <>
          <p className="ss-customer">{ticket.name || "Customer"}{ticket.email && <span>{ticket.email}</span>}</p>
          <div className="ss-detail-meta">
            <span className="ss-badge" data-state={ticket.status}>{supportStatusLabels[ticket.status] || ticket.status}</span>
            <span className="ss-badge" data-state={ticket.priority}>{priorityLabels[ticket.priority] || ticket.priority} priority</span>
            {ticket.createdAt && <time dateTime={ticket.createdAt}>Opened {formatSupportDate(ticket.createdAt)}</time>}
          </div>
          <div className="ss-actions" role="group" aria-label="Conversation actions">
            <button type="button" className="nxs-action" disabled={busy || loading} onClick={() => void load(true)}>
              Refresh conversation
            </button>
            {!closed && statusActions.map(([status, label]) => (
              <button type="button" className="nxs-action" key={status}
                disabled={blocked || ticket.status === status} onClick={() => void submit("status", status)}>{label}</button>
            ))}
            {updating && <span role="status">Updating status…</span>}
          </div>
        </>}
      </header>

      {loading && <p role="status" className="ss-state">Loading conversation…</p>}
      {(error || needsRefresh) && <div className="ss-notice ss-error">
        {error && <p role="alert">{error}{ticket && " Showing the last loaded messages."}</p>}
        <button type="button" className="nxs-action" onClick={() => void load(true)} disabled={loading || busy}>
          {needsRefresh ? "Check conversation" : "Retry conversation"}
        </button>
      </div>}

      {ticket && <>
        <div className="ss-history" role="region" aria-label="Message history" tabIndex={0}>
          <ol>
            {ticket.conversation.map((entry, index) => {
              const staff = entry.senderType !== "CUSTOMER";
              return (
                <li className="ss-message" data-staff={staff} key={`${entry.id}:${index}`}>
                  <div className="ss-message-meta">
                    <strong>{entry.senderName || (staff ? "Staff" : "Customer")}</strong>
                    <span>{entry.senderType === "ADMIN" ? "Admin" : staff ? "Staff" : "Customer"}</span>
                    {entry.createdAt && <time dateTime={entry.createdAt}>{formatSupportDate(entry.createdAt)}</time>}
                  </div>
                  <p>{entry.message || "No text in this message."}</p>
                </li>
              );
            })}
          </ol>
        </div>
        <form className="ss-compose" onSubmit={event => {
          event.preventDefault();
          if (draft.trim()) void submit("reply", draft);
        }}>
          {failure && <p className="ss-notice ss-error" role="alert">{failure}</p>}
          {closed && <p className="ss-muted">This conversation is closed. Replies are unavailable.</p>}
          {(!closed || draft) && <>
            <label htmlFor="ss-reply">{closed ? "Unsent reply" : "Reply to customer"}</label>
            <textarea id="ss-reply" rows={3} value={draft} readOnly={closed || sending}
              aria-disabled={sending || undefined} onChange={event => setDraft(event.target.value)}
              placeholder="Write a reply…" />
            {!closed && <button className="nxs-action ss-primary" type="submit" disabled={blocked || !draft.trim()}>
              <Send size={16} aria-hidden="true" />{sending ? "Sending…" : "Send reply"}
            </button>}
          </>}
        </form>
      </>}
    </section>
  );
}
