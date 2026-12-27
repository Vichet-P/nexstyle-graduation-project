import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { SlidersHorizontal, X, ChevronRight, ChevronLeft, Search } from "lucide-react";
import ProductCard from "../../components/product/ProductCard";
import { categoryApi } from "../../api/categoryApi";
import { productApi } from "../../api/productApi";

const pageTitles = { women: "Women's collection", men: "Men's collection", kids: "Kids' collection",
  "new-arrivals": "New arrivals", sale: "Sale & offers", accessories: "Accessories", brands: "Brands", products: "All products" };
const PRODUCTS_PER_PAGE = 12;
const sortOptions = [["newest", "Newest arrivals"], ["price_asc", "Price: low to high"], ["price_desc", "Price: high to low"]];
const emptyPagination = { page: 1, limit: PRODUCTS_PER_PAGE, total: 0, pages: 1 };
const normalizePagination = data => ({
  page: Number(data?.pagination?.page || 1), limit: Number(data?.pagination?.limit || PRODUCTS_PER_PAGE),
  total: Number(data?.pagination?.total || 0), pages: Math.max(Number(data?.pagination?.pages || 1), 1),
});
const getPageNumbers = (current, total) => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const start = Math.max(current - 1, 2), end = Math.min(current + 1, total - 1);
  return [1, ...(start > 2 ? ["start-gap"] : []), ...Array.from({ length: Math.max(0, end - start + 1) }, (_, i) => start + i),
    ...(end < total - 1 ? ["end-gap"] : []), total];
};
// Seed/placeholder notes are not customer-facing category descriptions.
const categoryDescription = category => {
  const description = category?.description?.trim() || "";
  return /synthetic (?:final[- ]testing|demonstration|test)|final[- ]testing category|test fixture|placeholder (?:content|category|description)|demonstration catalog/i.test(description) ? "" : description;
};

function FilterOptions({ categories, categoryLoading, categoryFailed, retryCategories, selected, brand, updateQuery, active, clearAll }) {
  return <div className="sf-listing-filter-options">
    <fieldset><legend>Category</legend>
      {categoryLoading ? <p role="status">Loading categories…</p> : categoryFailed ? <div role="status"><p>Categories could not load.</p><button className="sf-text-link" onClick={retryCategories}>Try again</button></div> :
        <div className="sf-listing-filter-values">
          <button type="button" aria-pressed={!selected} onClick={() => updateQuery("category", "")}>All categories</button>
          {categories.map(category => <button type="button" key={category.id} aria-pressed={String(category.id) === String(selected)}
            onClick={() => updateQuery("category", String(category.id))}>{category.name}</button>)}
        </div>}
    </fieldset>
    <form key={brand} onSubmit={event => { event.preventDefault(); updateQuery("brand", new FormData(event.currentTarget).get("brand").trim()); }}>
      <label htmlFor="listing-brand">Brand</label>
      <div className="sf-listing-brand"><input id="listing-brand" name="brand" defaultValue={brand} maxLength={100} placeholder="Search a brand" />
        <button type="submit" aria-label="Filter by brand"><Search aria-hidden="true" size={16} /></button></div>
    </form>
    {active && <button type="button" className="sf-text-link" onClick={clearAll}>Clear all filters</button>}
  </div>;
}

export default function Products({ filterType = "products" }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const search = searchParams.get("search") || "", sort = searchParams.get("sort") || "";
  const selectedCategoryId = searchParams.get("category") || "", brand = searchParams.get("brand") || "";
  const pageValue = Number(searchParams.get("page") || 1);
  const currentPage = Number.isFinite(pageValue) ? Math.max(Math.floor(pageValue), 1) : 1;
  const [categories, setCategories] = useState([]);
  const [categoryLoading, setCategoryLoading] = useState(true), [categoryFailed, setCategoryFailed] = useState(false);
  const [categoryAttempt, setCategoryAttempt] = useState(0), [requestAttempt, setRequestAttempt] = useState(0);
  const [result, setResult] = useState({ key: null, products: [], pagination: emptyPagination, error: false });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [desktop, setDesktop] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  const filterPanel = useRef(null), filterTrigger = useRef(null);

  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!filtersOpen || desktop) return;
    const previousOverflow = document.body.style.overflow;
    const trigger = filterTrigger.current;
    document.body.style.overflow = "hidden";
    const frame = requestAnimationFrame(() => filterPanel.current?.querySelector("button")?.focus({ preventScroll: true }));
    const onKey = event => {
      if (event.key === "Escape") { event.preventDefault(); setFiltersOpen(false); }
      if (event.key !== "Tab") return;
      const controls = [...(filterPanel.current?.querySelectorAll('button:not([disabled]), input, a[href], select') || [])]
        .filter(element => element.getClientRects().length);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame); document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [filtersOpen, desktop]);

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      await Promise.resolve();
      if (ignore) return;
      setCategoryLoading(true); setCategoryFailed(false);
      try {
        const data = await categoryApi.getCategories();
        if (!ignore) setCategories(data.categories || data.data || []);
      } catch { if (!ignore) { setCategoryFailed(true); setCategories([]); } }
      finally { if (!ignore) setCategoryLoading(false); }
    };
    load(); return () => { ignore = true; };
  }, [categoryAttempt]);

  const routeCategoryId = useMemo(() => filterType === "accessories"
    ? String(categories.find(category => category.name.toLowerCase().includes("access"))?.id || "") : "", [categories, filterType]);
  const categoryIdForRequest = selectedCategoryId || routeCategoryId;
  const selectedCategory = categories.find(category => String(category.id) === categoryIdForRequest);
  const genderForRequest = ["women", "men", "kids"].includes(filterType) ? filterType : "";
  const sortForRequest = sort || (filterType === "sale" ? "price_asc" : "newest");
  // Never display the whole catalog as accessories while its category is unknown.
  const categoryGate = filterType === "accessories" && !selectedCategoryId
    ? categoryLoading ? "loading" : categoryFailed ? "error" : !routeCategoryId ? "empty" : "ready" : "ready";
  const params = useMemo(() => ({ page: currentPage, limit: PRODUCTS_PER_PAGE, sort: sortForRequest,
    ...(search.trim() && { search: search.trim() }), ...(categoryIdForRequest && { category: categoryIdForRequest }),
    ...(brand.trim() && { brand: brand.trim() }), ...(genderForRequest && { gender: genderForRequest }),
    ...(filterType === "sale" && { filterType: "sale" }), ...(filterType === "brands" && { hasBrand: "true" }),
  }), [currentPage, sortForRequest, search, categoryIdForRequest, brand, genderForRequest, filterType]);
  const requestKey = JSON.stringify([params, categoryGate, requestAttempt]);
  const loading = result.key !== requestKey;

  useEffect(() => {
    if (categoryGate === "loading") return;
    let ignore = false;
    const load = async () => {
      try {
        const data = categoryGate === "ready" ? await productApi.getProducts(params) : await Promise.resolve({});
        if (!ignore) setResult({ key: requestKey, products: data.products || data.data || [],
          pagination: normalizePagination(data), error: categoryGate === "error" });
      } catch {
        if (!ignore) setResult({ key: requestKey, products: [], pagination: emptyPagination, error: true });
      }
    };
    load(); return () => { ignore = true; };
  }, [params, requestKey, categoryGate]);

  const updateQuery = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== "page") next.delete("page");
    if (key === "category" && !value && filterType === "accessories") navigate("/products" + (next.size ? "?" + next : ""));
    else setSearchParams(next);
    if (!desktop) setFiltersOpen(false);
  };
  const clearAll = () => { setSearchParams({}); if (!desktop) setFiltersOpen(false); };
  const updatePage = page => {
    updateQuery("page", page <= 1 ? "" : String(page));
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const retry = () => { setRequestAttempt(value => value + 1); if (categoryFailed) setCategoryAttempt(value => value + 1); };
  const chips = [["search", search && 'Search: “' + search + '”'], ["category", selectedCategoryId && (selectedCategory?.name || "Selected category")],
    ["brand", brand && "Brand: " + brand], ["sort", sort && (sortOptions.find(([value]) => value === sort)?.[1] || "Custom sort")]].filter(([, label]) => label);
  const { products, pagination, error } = result;
  const title = search.trim() ? "Search results" : selectedCategory?.name || pageTitles[filterType] || "Products";
  const first = products.length ? (pagination.page - 1) * pagination.limit + 1 : 0;
  const last = products.length ? Math.min(first + products.length - 1, pagination.total) : 0;
  const description = categoryDescription(selectedCategory);
  const wrongPage = !products.length && pagination.total > 0;

  return <div className="sf-listing">
    <div className="sf-container">
      <header className="sf-listing-heading">
        <nav aria-label="Breadcrumb" className="sf-listing-breadcrumb"><Link to="/">Home</Link><ChevronRight aria-hidden="true" size={12} />
          {(search || selectedCategory) && <><Link to="/products">All products</Link><ChevronRight aria-hidden="true" size={12} /></>}
          <span aria-current="page">{title}</span></nav>
        <h1>{title}</h1>
        {search.trim() && <p>Results for <strong>“{search.trim()}”</strong>{selectedCategory && <> in {selectedCategory.name}</>}</p>}
        {!search.trim() && description && <p>{description}</p>}
      </header>
      {categories.length > 0 && <nav aria-label="Shop categories" className="sf-listing-categories">
        <button type="button" aria-pressed={!categoryIdForRequest} onClick={() => updateQuery("category", "")}>All categories</button>
        {categories.map(category => <button type="button" key={category.id} aria-pressed={String(category.id) === categoryIdForRequest}
          onClick={() => updateQuery("category", String(category.id))}>{category.name}</button>)}
      </nav>}
      <div className="sf-listing-toolbar">
        <button ref={filterTrigger} type="button" className="sf-listing-filter-toggle" aria-expanded={filtersOpen} aria-controls="listing-filters"
          onClick={() => setFiltersOpen(value => !value)}><SlidersHorizontal aria-hidden="true" size={17} />Filters{chips.length > 0 && <span>({chips.length})</span>}</button>
        <p role="status" className="sf-listing-count">{loading ? "Loading collection…" : error ? "Results unavailable" : pagination.total + (pagination.total === 1 ? " product" : " products")}</p>
        <label className="sf-listing-sort"><span>Sort by</span><select aria-label="Sort products" value={sort} onChange={event => updateQuery("sort", event.target.value)}>
          <option value="">{filterType === "sale" ? "Price: low to high (default)" : "Newest first (default)"}</option>
          {sortOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
      </div>
      {chips.length > 0 && <div className="sf-listing-chips" aria-label="Active filters">
        {chips.map(([key, label]) => <button key={key} type="button" aria-label={"Remove " + label} onClick={() => updateQuery(key, "")}><span>{label}</span><X aria-hidden="true" size={13} /></button>)}
        <button type="button" className="sf-listing-clear" onClick={clearAll}>Clear all</button>
      </div>}
      <div className={"sf-listing-body" + (filtersOpen && desktop ? " has-filters" : "")}>
        {filtersOpen && <>
          {!desktop && <div className="sf-listing-backdrop" aria-hidden="true" onClick={() => setFiltersOpen(false)} />}
          <aside ref={filterPanel} id="listing-filters" className="sf-listing-filters" role={desktop ? "complementary" : "dialog"}
            aria-modal={desktop ? undefined : "true"} aria-label="Product filters">
            <div className="sf-listing-filter-heading"><h2>Filter the collection</h2><button type="button" aria-label="Close filters" onClick={() => setFiltersOpen(false)}><X aria-hidden="true" size={19} /></button></div>
            <FilterOptions categories={categories} categoryLoading={categoryLoading} categoryFailed={categoryFailed}
              retryCategories={() => setCategoryAttempt(value => value + 1)} selected={categoryIdForRequest} brand={brand}
              updateQuery={updateQuery} active={chips.length > 0} clearAll={clearAll} />
          </aside>
        </>}
        <section className="sf-listing-results" aria-label="Product results" aria-busy={loading}>
          {loading ? <div className="sf-listing-grid" role="status" aria-label="Loading products">
            {Array.from({ length: PRODUCTS_PER_PAGE }, (_, i) => <div key={i} className="sf-listing-skeleton" aria-hidden="true"><div /><span /><span /><span /></div>)}
          </div> : error ? <div className="sf-listing-message" role="alert"><h2>The collection could not load.</h2><p>Please try again. Your filters are still in place.</p><button type="button" className="sf-button" onClick={retry}>Try again</button></div> :
            !products.length ? <div className="sf-listing-message" role="status"><h2>{wrongPage ? "This page is no longer available." : "No matching pieces."}</h2>
              <p>{wrongPage ? "Return to the first page of these results." : "Try a different search or explore another category."}</p>
              {wrongPage ? <button className="sf-button" onClick={() => updatePage(1)}>Back to first page</button> : chips.length ? <button className="sf-button" onClick={clearAll}>Clear filters</button> : <Link to="/products" className="sf-button">Browse all products</Link>}
            </div> : <>
              <div className="sf-listing-grid">{products.map(product => <ProductCard key={product.id} product={product} />)}</div>
              <div className="sf-listing-pagination">
                <p>Showing {first}–{last} of {pagination.total} products</p>
                {pagination.pages > 1 && <nav aria-label="Product pagination">
                  <p>Page {pagination.page} of {pagination.pages}</p><div>
                    <button type="button" disabled={pagination.page <= 1} onClick={() => updatePage(pagination.page - 1)} aria-label="Previous page"><ChevronLeft aria-hidden="true" size={17} /></button>
                    {getPageNumbers(pagination.page, pagination.pages).map(page => typeof page === "number" ? <button type="button" key={page} aria-label={"Page " + page} aria-current={page === pagination.page ? "page" : undefined} onClick={() => updatePage(page)}>{page}</button> : <span key={page} aria-hidden="true">…</span>)}
                    <button type="button" disabled={pagination.page >= pagination.pages} onClick={() => updatePage(pagination.page + 1)} aria-label="Next page"><ChevronRight aria-hidden="true" size={17} /></button>
                  </div>
                </nav>}
              </div>
            </>}
        </section>
      </div>
    </div>
  </div>;
}
