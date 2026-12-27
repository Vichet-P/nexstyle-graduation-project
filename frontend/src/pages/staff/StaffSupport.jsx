import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { useAuth } from "../../hooks";
import StaffSupportDetailPanel from "../../components/staff/support/StaffSupportDetailPanel";
import StaffSupportTicketList from "../../components/staff/support/StaffSupportTicketList";
import { useStaffSupport } from "../../components/staff/support/useStaffSupport";
import "./staff-support.css";

function SupportWorkspace({ ticketId, onDenied, workspace }) {
  const support = useStaffSupport(onDenied);
  const inboxHeading = useRef(null);
  const previousTicketId = useRef(ticketId);
  const isConversation = ticketId !== undefined;

  useEffect(() => {
    const previous = previousTicketId.current;
    previousTicketId.current = ticketId;
    if (previous && ticketId === undefined) {
      (document.getElementById(`ss-ticket-${previous}`) || inboxHeading.current)?.focus();
    }
  }, [ticketId]);

  return (
    <div className="staff-support-page" data-conversation={isConversation}>
      <header className="ss-page-header">
        <div>
          <h1>Customer Support</h1>
          <p>Review customer conversations and follow up on open issues.</p>
        </div>
        <button type="button" className="nxs-action ss-refresh" onClick={() => void support.loadInbox()}
          disabled={support.inbox.loading || Boolean(support.pending)}>
          <RefreshCw size={16} aria-hidden="true" />{support.inbox.loading ? "Refreshing…" : "Refresh inbox"}
        </button>
      </header>
      {support.feedback && <p role="status" className="ss-notice ss-success">{support.feedback}</p>}
      <div className="ss-workspace">
        <StaffSupportTicketList basePath={workspace + "/support"} inbox={support.inbox} selectedId={ticketId} headingRef={inboxHeading}
          onRetry={support.loadInbox} />
        {isConversation ? (
          <StaffSupportDetailPanel basePath={workspace + "/support"} key={ticketId} ticketId={ticketId} support={support} />
        ) : (
          <section className="ss-panel ss-conversation ss-placeholder" aria-labelledby="ss-empty-conversation">
            <h2 id="ss-empty-conversation">Select a conversation</h2>
            <p>Open a ticket to read its history or send a reply.</p>
          </section>
        )}
      </div>
    </div>
  );
}

function SupportAccess({ ticketId, workspace }) {
  const [denied, setDenied] = useState(false);

  if (denied) return (
    <section className="nxs-access-panel" aria-labelledby="ss-denied">
      <h1 id="ss-denied">Support access restricted</h1>
      <p role="alert">This account could not access support tickets.</p>
      <div className="nxs-access-actions">
        <Link to={workspace} className="nxs-action">Back to overview</Link>
        <button type="button" className="nxs-action" onClick={() => setDenied(false)}>Recheck access</button>
      </div>
    </section>
  );

  return <SupportWorkspace workspace={workspace} ticketId={ticketId} onDenied={setDenied} />;
}

export default function StaffSupport({ workspace = "/staff" }) {
  const { ticketId } = useParams();
  const { user, isAuthenticated } = useAuth();

  return isAuthenticated && user
    ? <SupportAccess workspace={workspace} key={`${user.id}:${user.role}`} ticketId={ticketId} />
    : null;
}
