import { useEffect, useMemo, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { FiArrowRight, FiCamera } from "react-icons/fi";
import ProductCard from "../../components/product/ProductCard";
import { productApi } from "../../api/productApi";
import { recommendationApi } from "../../api/recommendationApi";
import { useAuth } from "../../hooks";
import { categoryIdFromProductsPath, categoryProductsPath } from "../../utils/categoryNavigation";

const CATEGORY_PREVIEW_COUNT = 6;

const productsFrom = data => data?.products || data?.data || [];
const sectionItems = (contents, section) => contents.filter(item => item.section === section)
  .sort((a, b) => Number(a.displayOrder || 0) - Number(b.displayOrder || 0));

function SectionHeading({ eyebrow, title, to, action }) {
  return <div className="sf-section-heading">
    <div>{eyebrow && <p className="sf-eyebrow">{eyebrow}</p>}<h2 className="sf-heading">{title}</h2></div>
    {to && <Link className="sf-text-link" to={to}>{action}<FiArrowRight aria-hidden="true" /></Link>}
  </div>;
}

function EditorialImage({ src, alt, className = "", eager = false }) {
  const [failed, setFailed] = useState(null);
  return <div className={"sf-image " + className}>
    {src && failed !== src
      ? <img src={src} alt={alt} loading={eager ? "eager" : "lazy"} onError={() => setFailed(src)} />
      : <span className="sf-image-fallback">{alt}<span>Image unavailable</span></span>}
  </div>;
}

function ProductGrid({ products, loading }) {
  if (loading) return <div className="sf-product-grid" role="status" aria-label="Loading products">
    {[1, 2, 3, 4].map(id => <div key={id} className="sf-skeleton"><div /><span /><span /></div>)}
  </div>;
  return <div className={"sf-product-grid" + (products.length < 4 ? " sf-product-grid--few" : "")}>
    {products.map(product => <ProductCard key={product.id} product={product} />)}
  </div>;
}

function ContentActions({ content }) {
  return <div className="sf-actions">
    {content.ctaLabel && content.ctaLink && <Link to={content.ctaLink} className="sf-button">{content.ctaLabel}<FiArrowRight aria-hidden="true" /></Link>}
    {content.secondaryCtaLabel && content.secondaryCtaLink && <Link to={content.secondaryCtaLink} className="sf-button sf-button--secondary">{content.secondaryCtaLabel}</Link>}
  </div>;
}

export default function Home() {
  const { contents: homepageContents, categories, loading: contentLoading, failed: contentFailed } = useOutletContext();
  const { isAuthenticated } = useAuth();
  const authenticated = Boolean(isAuthenticated);
  const [newProducts, setNewProducts] = useState([]);
  const [saleProducts, setSaleProducts] = useState([]);
  const [recommendedProducts, setRecommendedProducts] = useState([]);
  const [recommendationLoading, setRecommendationLoading] = useState(false);
  const [recommendationFailed, setRecommendationFailed] = useState(false);
  const [productLoading, setProductLoading] = useState(true);
  const [productsFailed, setProductsFailed] = useState(false);

  useEffect(() => {
    let ignore = false;
    Promise.allSettled([
      productApi.getProducts({ limit: 8, sort: "newest" }),
      productApi.getProducts({ limit: 4, sort: "newest", filterType: "sale" }),
    ]).then(([latest, sale]) => {
      if (ignore) return;
      if (latest.status === "fulfilled") setNewProducts(productsFrom(latest.value));
      if (sale.status === "fulfilled") setSaleProducts(productsFrom(sale.value));
      setProductsFailed(latest.status === "rejected");
      setProductLoading(false);
    });
    return () => { ignore = true; };
  }, []);

  useEffect(() => {
    let ignore = false;
    if (!authenticated) {
      Promise.resolve().then(() => {
        if (!ignore) { setRecommendedProducts([]); setRecommendationLoading(false); setRecommendationFailed(false); }
      });
      return () => { ignore = true; };
    }
    Promise.resolve().then(() => {
      if (!ignore) { setRecommendationLoading(true); setRecommendationFailed(false); }
    });
    recommendationApi.getRecommendations({ limit: 4 })
      .then(data => { if (!ignore) setRecommendedProducts(data.products || []); })
      .catch(() => { if (!ignore) { setRecommendedProducts([]); setRecommendationFailed(true); } })
      .finally(() => { if (!ignore) setRecommendationLoading(false); });
    return () => { ignore = true; };
  }, [authenticated]);

  const hero = useMemo(() => sectionItems(homepageContents, "HERO")[0], [homepageContents]);
  const banners = useMemo(() => sectionItems(homepageContents, "SALE_BANNER"), [homepageContents]);
  const collections = useMemo(() => sectionItems(homepageContents, "COLLECTION_CARD"), [homepageContents]);
  const categoryCards = useMemo(() => {
    const managed = sectionItems(homepageContents, "CATEGORY_CARD").slice(0, CATEGORY_PREVIEW_COUNT);
    const managedIds = new Set(managed.map(card => categoryIdFromProductsPath(card.ctaLink)));
    const fallback = categories
      .filter(category => !managedIds.has(String(category.id)))
      .sort((a, b) => a.name.localeCompare(b.name, "en") || a.id - b.id)
      .slice(0, CATEGORY_PREVIEW_COUNT - managed.length)
      .map(category => ({
        key: "catalog-" + category.id, title: category.name, description: category.description, imageUrl: category.imageUrl,
        ctaLink: categoryProductsPath(category.id), ctaLabel: "Explore " + category.name,
      }));
    return [...managed.map(card => ({ ...card, key: "managed-" + card.id })), ...fallback];
  }, [categories, homepageContents]);

  return (
    <div className="sf-home">
      <section className="sf-container sf-hero-section" aria-label="NexStyle introduction">
        {contentLoading ? <div className="sf-hero-skeleton" role="status" aria-label="Loading homepage" /> : hero ? (
          <div className={"sf-hero" + (!hero.imageUrl ? " sf-hero--text" : "")}>
            <div className="sf-hero-copy">
              {hero.eyebrow && <p className="sf-eyebrow">{hero.eyebrow}</p>}
              <h1 className="sf-display">{hero.title}</h1>
              {hero.description && <p className="sf-description">{hero.description}</p>}
              <ContentActions content={hero} />
            </div>
            {hero.imageUrl && <EditorialImage src={hero.imageUrl} alt={hero.title} className="sf-hero-image" eager />}
          </div>
        ) : (
          <div className="sf-intro">
            <p className="sf-eyebrow">NexStyle</p>
            <h1 className="sf-display">Find your next<br /><em>everyday favorite.</em></h1>
            <p className="sf-description">Explore the catalog, or find a style with a clothing photograph.</p>
            <div className="sf-actions">
              <Link to="/products" className="sf-button">Explore the collection<FiArrowRight aria-hidden="true" /></Link>
              <Link to="/visual-search" className="sf-text-link"><FiCamera aria-hidden="true" />Search by image</Link>
            </div>
          </div>
        )}
        {contentFailed && <p className="sf-status" role="status">Some homepage content could not load. You can still browse the catalog.</p>}
      </section>

      {(contentLoading || categoryCards.length > 0) && <section className="sf-container sf-section" aria-labelledby="categories-title">
        <div className="sf-section-heading">
          <div><p className="sf-eyebrow">Find your direction</p><h2 id="categories-title" className="sf-heading">Shop by category</h2></div>
          <Link to="/products" className="sf-text-link">All products<FiArrowRight aria-hidden="true" /></Link>
        </div>
        {contentLoading ? <div className="sf-category-skeleton" role="status" aria-label="Loading categories" /> :
          <div id="homepage-category-cards" className="sf-category-grid">
            {categoryCards.map(card => <Link key={card.key} to={card.ctaLink || "/products"} className={"sf-category-card" + (!card.imageUrl ? " sf-category-card--text" : "")}>
              {card.imageUrl && <EditorialImage src={card.imageUrl} alt={card.title} />}
              <div className="sf-card-caption"><h3>{card.title}</h3><FiArrowRight aria-hidden="true" /></div>
              {card.description && <p>{card.description}</p>}
              <span className="sf-card-action">{card.ctaLabel || "Explore category"}</span>
            </Link>)}
          </div>}
      </section>}

      <section className="sf-container sf-section sf-section--ruled" aria-label="New arrivals">
        <SectionHeading eyebrow="The latest" title="New arrivals" to="/new-arrivals" action="View all new arrivals" />
        {productLoading || newProducts.length > 0 ? <ProductGrid products={newProducts} loading={productLoading} /> :
          <div className="sf-empty" role="status">
            <h3>{productsFailed ? "The collection is taking a moment." : "There are no products to show just yet."}</h3>
            <p>{productsFailed ? "Please try again shortly, or open the catalog." : "Check back for new additions to the catalog."}</p>
            <Link to="/products" className="sf-text-link">Browse the catalog<FiArrowRight aria-hidden="true" /></Link>
          </div>}
      </section>

      {banners.map(banner => <section key={banner.id} className="sf-container sf-section" aria-label={banner.title}>
        <div className={"sf-promotion" + (!banner.imageUrl ? " sf-promotion--text" : "")}>
          {banner.imageUrl && <EditorialImage src={banner.imageUrl} alt={banner.title} className="sf-promotion-image" />}
          <div className="sf-promotion-copy">
            {banner.eyebrow && <p className="sf-eyebrow">{banner.eyebrow}</p>}
            <h2 className="sf-heading">{banner.title}</h2>
            {banner.description && <p className="sf-description">{banner.description}</p>}
            <ContentActions content={banner} />
          </div>
        </div>
      </section>)}

      {saleProducts.length > 0 && <section className="sf-container sf-section" aria-label="Current offers">
        <SectionHeading eyebrow="In the collection" title="Current offers" to="/sale" action="View all offers" />
        <ProductGrid products={saleProducts} />
      </section>}

      {collections.length > 0 && <section className="sf-container sf-section sf-section--ruled" aria-label="Collections">
        <SectionHeading eyebrow="A closer look" title="Explore the collections" />
        <div className="sf-collection-grid">
          {collections.map(collection => <article key={collection.id} className="sf-collection-card">
            {collection.imageUrl && <Link to={collection.ctaLink || "/products"} aria-label={collection.title}>
              <EditorialImage src={collection.imageUrl} alt={collection.title} />
            </Link>}
            <div className="sf-collection-copy">
              {collection.eyebrow && <p className="sf-eyebrow">{collection.eyebrow}</p>}
              <h3>{collection.title}</h3>
              {collection.description && <p>{collection.description}</p>}
              {collection.ctaLink && <Link to={collection.ctaLink} className="sf-text-link">{collection.ctaLabel || "Explore collection"}<FiArrowRight aria-hidden="true" /></Link>}
            </div>
          </article>)}
        </div>
      </section>}

      <section className="sf-container sf-section sf-section--ruled" aria-label="Personalized recommendations">
        <SectionHeading eyebrow="Your perspective" title="Selected for you"
          to={authenticated && recommendedProducts.length ? "/recommendations" : null} action="View your recommendations" />
        {!authenticated ? <div className="sf-personalization">
          <div><h3>A collection that feels more like you.</h3><p>Sign in for suggestions based on your browsing and purchase history.</p></div>
          <Link to="/login" className="sf-button sf-button--secondary">Sign in to explore<FiArrowRight aria-hidden="true" /></Link>
        </div> : recommendationLoading || recommendedProducts.length > 0 ? <ProductGrid products={recommendedProducts} loading={recommendationLoading} /> :
          <div className="sf-personalization" role="status">
            <div><h3>{recommendationFailed ? "Your picks are temporarily unavailable." : "Discover what speaks to you."}</h3>
              <p>{recommendationFailed ? "Please try again shortly. The catalog is still available." : "Explore the catalog and save favorites to help shape your suggestions."}</p></div>
            <Link to="/products" className="sf-text-link">Explore products<FiArrowRight aria-hidden="true" /></Link>
          </div>}
      </section>
    </div>
  );
}
