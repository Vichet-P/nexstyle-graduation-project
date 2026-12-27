import { BUSINESS_TIME_ZONE } from "../../utils/businessTime";
import { Link } from "react-router";
import { useAuth } from "../../hooks";
import StaffPersonalForm from "../../components/staff/profile/StaffPersonalForm";
import StaffPasswordForm from "../../components/staff/profile/StaffPasswordForm";
import { useStaffProfile } from "../../components/staff/profile/useStaffProfile";
import "./staff-profile.css";

const dateFormat = new Intl.DateTimeFormat(undefined, { timeZone: BUSINESS_TIME_ZONE, dateStyle: "medium" });

function AccountSummary({ profile }) {
  const joined = profile.createdAt ? new Date(profile.createdAt) : null;
  const role = { STAFF: "Staff", ADMIN: "Administrator" }[profile.role] ?? "Unavailable";
  const status = profile.isActive === true ? "Active" : profile.isActive === false ? "Inactive" : "Unavailable";

  return <aside className="stp-panel stp-account" aria-labelledby="stp-account">
    <h2 id="stp-account">Account summary</h2>
    <dl>
      <div><dt>Role</dt><dd>{role}</dd></div>
      <div><dt>Account status</dt><dd><span className="stp-badge" data-active={profile.isActive}>{status}</span></dd></div>
      <div><dt>Member since</dt><dd>{joined && Number.isFinite(joined.getTime())
        ? <time dateTime={joined.toISOString()}>{dateFormat.format(joined)}</time> : "Unavailable"}</dd></div>
    </dl>
    <p className="stp-muted">Role and account status are managed by an administrator.</p>
  </aside>;
}

function ProfileWorkspace({ account }) {
  const workspace = useStaffProfile(account);
  const { profile, pending, status, load } = workspace;
  return <div className="stp-workspace">
    <header className="stp-heading">
      <h1>My Profile</h1>
      <p className="stp-muted">Manage your contact details, profile photo and sign-in password.</p>
    </header>
    {!profile && <section className="stp-panel stp-load" aria-label="Profile status">
      {pending ? <p role="status">Loading your profile…</p> : <>
        <p role="alert">{status === "denied" ? "Access to your profile was denied." : "Could not load your profile."}</p>
        <div className="stp-actions">
          {status === "denied" && <Link className="nxs-action" to="/login" state={{ from: { pathname: "/staff/profile" } }}>Go to sign in</Link>}
          <button className="nxs-action" type="button" onClick={() => void load()}>Try again</button>
        </div>
      </>}
    </section>}
    {profile && <div className="stp-grid">
      <AccountSummary profile={profile} />
      <div className="stp-forms">
        <StaffPersonalForm workspace={workspace} />
        <StaffPasswordForm workspace={workspace} />
      </div>
    </div>}
  </div>;
}

export default function StaffProfile() {
  const { user, isAuthenticated } = useAuth();
  return isAuthenticated && user
    ? <ProfileWorkspace key={`${user.id}:${user.role}`} account={user} />
    : null;
}
