import { Link } from "react-router-dom";
import AccountNavigation from "./AccountNavigation";

// Opt in per page: other account screens keep their current layout.
export default function AccountLayout({ section, parent, children }) {
  return (
    <section className="sf-account-shell">
      <div className="sf-container">
        <nav aria-label="Breadcrumb" className="sf-account-breadcrumb">
          <Link to="/">Home</Link><span aria-hidden="true">/</span>
          <span>My account</span><span aria-hidden="true">/</span>
          {parent && <><Link to={parent.to}>{parent.label}</Link><span aria-hidden="true">/</span></>}
          <span aria-current="page">{section}</span>
        </nav>
        <header className="sf-account-heading">
          <h1>My account</h1>
          <p>A space for your details and everything you have saved.</p>
        </header>
        <div className="sf-account-grid">
          <AccountNavigation />
          <div className="sf-account-content">{children}</div>
        </div>
      </div>
    </section>
  );
}
