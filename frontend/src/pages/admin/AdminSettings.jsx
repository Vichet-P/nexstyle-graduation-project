import { useAuth } from "../../hooks";
import AdminPasswordForm from "../../components/admin/settings/AdminPasswordForm";
import "./admin-settings.css";

export default function AdminSettings() {
  const { user } = useAuth();

  return (
    <div className="admin-settings">
      <header>
        <h1 className="nx-admin-page-title">Settings</h1>
        <p className="aset-muted">Review your administrator account and manage your sign-in password.</p>
      </header>

      <section className="nx-admin-panel aset-panel" aria-labelledby="aset-account-title">
        <div className="aset-panel-top">
          <h2 className="nx-admin-section-title" id="aset-account-title">Administrator account</h2>
          <span className="nx-admin-status aset-read-only">Read-only</span>
        </div>
        <dl className="aset-account">
          <div><dt>Name</dt><dd>{user?.name?.trim() || "Unavailable"}</dd></div>
          <div><dt>Email</dt><dd>{user?.email?.trim() || "Unavailable"}</dd></div>
          <div><dt>Role</dt><dd>{user?.role === "ADMIN" ? "Administrator" : "Unavailable"}</dd></div>
        </dl>
      </section>

      <AdminPasswordForm />
    </div>
  );
}
