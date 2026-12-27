import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search, X } from "lucide-react";
import {
  filterSupportTickets, formatSupportDate, getMessagePreview, priorityLabels, supportStatusLabels, supportStatuses,
} from "./staffSupport.helpers";

export default function StaffSupportTicketList({ basePath, inbox, selectedId, headingRef, onRetry }) {
  const [status, setStatus] = useState("ALL");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const visible = useMemo(() => filterSupportTickets({
    tickets: inbox.tickets ?? [], statusFilter: status, search,
  }), [inbox.tickets, status, search]);
  const unread = inbox.tickets?.filter(ticket => !ticket.isReadByStaff).length;

  function clearSearch() {
    setQuery("");
    setSearch("");
  }

  return (
    <section className="ss-panel ss-inbox" aria-labelledby="ss-inbox-heading">
      <header className="ss-inbox-controls">
        <h2 id="ss-inbox-heading" ref={headingRef} tabIndex={-1}>Ticket inbox</h2>
        {inbox.tickets && <p className="ss-muted">{inbox.tickets.length} tickets · {unread} unread</p>}
        <form className="ss-search" role="search" aria-label="Ticket inbox" onSubmit={event => {
          event.preventDefault();
          setSearch(query.trim());
        }}>
          <label htmlFor="ss-search">Search tickets</label>
          <div className="ss-search-row">
            <input id="ss-search" type="search" value={query} placeholder="ID, subject or customer"
              onChange={event => setQuery(event.target.value)} />
            <button type="submit" className="nxs-action" title="Search" aria-label="Search">
              <Search size={16} aria-hidden="true" />
            </button>
            {search && <button type="button" className="nxs-action" onClick={clearSearch}
              title="Clear search" aria-label="Clear search"><X size={16} aria-hidden="true" /></button>}
          </div>
        </form>
        <div className="ss-filter">
          <label htmlFor="ss-status">Status</label>
          <select id="ss-status" value={status} onChange={event => setStatus(event.target.value)}>
            {supportStatuses.map(value => <option key={value} value={value}>{supportStatusLabels[value]}</option>)}
          </select>
        </div>
        {inbox.tickets && (status !== "ALL" || search) && (
          <p className="ss-muted" role="status">{visible.length} matching tickets{search ? ` for “${search}”` : ""}</p>
        )}
      </header>
      {inbox.loading && !inbox.tickets && <p role="status" className="ss-state">Loading conversations…</p>}
      {inbox.error && <div className="ss-notice ss-error">
        <p role="alert">{inbox.tickets ? "Could not refresh the inbox. Showing the last loaded tickets." : "Could not load the inbox."}</p>
        <button type="button" className="nxs-action" onClick={() => void onRetry()}>Retry inbox</button>
      </div>}
      {inbox.tickets && visible.length === 0 && (
        <p className="ss-state">{inbox.tickets.length ? "No tickets match these filters." : "No support tickets yet."}</p>
      )}
      {visible.length > 0 && <ul className="ss-ticket-list" aria-label="Conversations">
        {visible.map(ticket => {
          const selected = String(ticket.id) === selectedId;
          return (
            <li key={ticket.id}>
              <Link className="ss-ticket" to={`${basePath}/${ticket.id}`}
                aria-current={selected ? "page" : undefined} id={`ss-ticket-${ticket.id}`}>
                <span className="ss-ticket-meta">
                  <strong>#{ticket.id}</strong> {ticket.name || "Customer"}
                  {!ticket.isReadByStaff && <span className="ss-unread">Unread</span>}
                </span>
                <span className="ss-ticket-subject">{ticket.subject || "Untitled ticket"}</span>
                <span className="ss-ticket-preview">{getMessagePreview(ticket.preview)}</span>
                <span className="ss-ticket-bottom">
                  <span className="ss-badge" data-state={ticket.status}>{supportStatusLabels[ticket.status] || ticket.status}</span>
                  <span className="ss-badge" data-state={ticket.priority}>{priorityLabels[ticket.priority] || ticket.priority}</span>
                  {ticket.updatedAt && <time dateTime={ticket.updatedAt}>{formatSupportDate(ticket.updatedAt)}</time>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>}
    </section>
  );
}
