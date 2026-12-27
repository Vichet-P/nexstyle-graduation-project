import { Link } from "react-router";

const groups = [
  { title: "Explore", links: [["New arrivals", "/new-arrivals"], ["Women", "/women"], ["Men", "/men"], ["All products", "/products"], ["Sale & offers", "/sale"]] },
  { title: "Your NexStyle", links: [["My account", "/profile"], ["Wishlist", "/wishlist"], ["My orders", "/my-orders"], ["Rewards", "/rewards"]] },
  { title: "Here to help", links: [["Support center", "/support"], ["Order tracking", "/my-orders"], ["Image search", "/visual-search"], ["Personalized picks", "/recommendations"]] },
];

export default function Footer() {
  return (
    <footer className="sf-footer">
      <div className="sf-container">
        <div className="sf-footer-grid">
          <div className="sf-footer-brand">
            <Link to="/" className="sf-wordmark" aria-label="NexStyle home">NexStyle</Link>
            <p>Explore clothing, save your favorites and discover pieces through image search.</p>
            <span className="sf-eyebrow">Your style. Your perspective.</span>
          </div>
          {groups.map(group => <nav key={group.title} aria-label={group.title}>
            <h2>{group.title}</h2>
            <ul>{group.links.map(([label, to]) => <li key={label}><Link to={to}>{label}</Link></li>)}</ul>
          </nav>)}
        </div>
        <div className="sf-footer-bottom">
          <p>© {new Date().getFullYear()} NexStyle.</p>
          <Link to="/support">Need a hand? Visit support</Link>
        </div>
      </div>
    </footer>
  );
}
