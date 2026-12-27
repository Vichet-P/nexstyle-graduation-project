import { useEffect, useState } from "react";
import { Link } from "react-router";
import { FiArrowRight, FiCamera, FiChevronRight, FiRefreshCw } from "react-icons/fi";

import ProductCard from "../../components/product/ProductCard";
import { recommendationApi } from "../../api/recommendationApi";
import { useAuth } from "../../hooks";

function getIntroduction(products) {
  if (products?.length && products.every(product => product.recommendationSource === "PERSONALIZED")) {
    return {
      title: "Thoughtfully selected for you",
      description: "Explore pieces suggested from your shopping activity on NexStyle.",
    };
  }

  if (products?.length && products.every(product => product.recommendationSource === "COLD_START")) {
    return {
      title: "Discover our collection",
      description: "Explore a general selection from the catalog while tailored picks are unavailable.",
    };
  }

  return {
    title: "Personalized Picks",
    description: "Discover pieces from the NexStyle catalog. Your shopping activity can help tailor future picks.",
  };
}

function PicksContent() {
  const [products, setProducts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let ignore = false;

    recommendationApi.getRecommendations({ limit: 12 })
      .then(data => {
        if (ignore) return;
        if (data?.success === false || !Array.isArray(data?.products)) {
          throw new Error("Invalid recommendation response");
        }
        setProducts(data.products);
      })
      .catch(failure => {
        if (ignore) return;
        const status = failure.response?.status;
        if (status === 401 || status === 403) setProducts(null);
        setError(status === 401 ? "sign-in" : "unavailable");
      })
      .finally(() => { if (!ignore) setLoading(false); });

    return () => { ignore = true; };
  }, [attempt]);

  const refresh = () => {
    if (loading) return;
    setError(null);
    setLoading(true);
    setAttempt(current => current + 1);
  };

  const { title, description } = getIntroduction(products);

  return (
    <div className="sf-picks">
      <div className="sf-container">
        <nav aria-label="Breadcrumb" className="sf-listing-breadcrumb">
          <Link to="/">Home</Link><FiChevronRight size={12} aria-hidden="true" />
          <span aria-current="page">Personalized Picks</span>
        </nav>

        <header className="sf-picks-heading">
          <div>
            <h1>{title}</h1>
            <p>{description}</p>
          </div>
          <button type="button" className="sf-button sf-button--secondary" onClick={refresh} disabled={loading}>
            <FiRefreshCw aria-hidden="true" />{loading && products ? "Refreshing…" : "Refresh Picks"}
          </button>
        </header>

        <section className="sf-picks-edit" aria-label="Recommended products">
          {products?.length > 0 && (
            <header className="sf-picks-toolbar">
              <p role="status">{products.length} {products.length === 1 ? "pick" : "picks"}</p>
            </header>
          )}

          {error && (
            <div className="sf-picks-feedback" role="alert">
              <h2>{error === "sign-in" ? "Sign in to see your picks" : "Recommendations could not load"}</h2>
              {error === "sign-in" ? (
                <Link to="/login" state={{ from: { pathname: "/recommendations" } }} className="sf-text-link">
                  Sign in<FiArrowRight aria-hidden="true" />
                </Link>
              ) : (
                <p>{products?.length ? "Showing your last loaded picks. Refresh to try again." : "Try refreshing, or explore the catalog below."}</p>
              )}
            </div>
          )}

          {loading && (
            <p role="status" className={products?.length ? "sr-only" : "sf-picks-status"}>
              {products?.length ? "Refreshing recommendations…" : "Loading recommendations…"}
            </p>
          )}

          {products?.length > 0 && (
            <ol className="sf-listing-grid sf-picks-grid">
              {products.map(product => <li key={product.id}><ProductCard product={product} /></li>)}
            </ol>
          )}

          {!loading && !error && products?.length === 0 && (
            <div className="sf-picks-empty">
              <h2>No recommendations available</h2>
              <p>Explore the catalog for more styles.</p>
            </div>
          )}
        </section>

        <nav className="sf-picks-discovery" aria-label="Explore more styles">
          <Link to="/products" className="sf-text-link">Browse all products<FiArrowRight aria-hidden="true" /></Link>
          <Link to="/new-arrivals" className="sf-text-link">New arrivals<FiArrowRight aria-hidden="true" /></Link>
          <Link to="/visual-search" className="sf-text-link"><FiCamera aria-hidden="true" />Search by image</Link>
        </nav>
      </div>
    </div>
  );
}

export default function Recommendations() {
  const { user } = useAuth();
  return <PicksContent key={user?.id} />;
}
