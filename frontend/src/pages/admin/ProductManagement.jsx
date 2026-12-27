import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
  FiArchive,
  FiChevronLeft,
  FiChevronRight,
  FiEdit2,
  FiImage,
  FiPlus,
  FiSearch,
  FiStar,
} from "react-icons/fi";

import { productApi } from "../../api/productApi";
import { categoryApi } from "../../api/categoryApi";
import { formatCurrency } from "../../utils/formatCurrency";
import { getProductImage } from "../../utils/getProductImage";
import { classifyStock, stockStates } from "../../utils/stockStatus";
import "./product-management.css";

const PAGE_SIZE = 100;
const SORT_OPTIONS = [
  ["newest", "Newest first"],
  ["price_asc", "Price: low to high"],
  ["price_desc", "Price: high to low"],
];

function matchesSearch(product, keyword) {
  return [
    product.name,
    product.brand,
    product.category?.name,
    product.gender,
    product.id,
  ].some((value) => String(value ?? "").toLowerCase().includes(keyword));
}

function Thumbnail({ src }) {
  const [failed, setFailed] = useState(false);

  return (
    <span className="nx-products-thumb">
      {src && !failed ? (
        <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <FiImage role="img" aria-label="No product photograph" />
      )}
    </span>
  );
}

function ProductRow({ product, pending, locked, onAction, workspace }) {
  const image = getProductImage(product);
  const discount = Number(product.discountPrice);
  const hasSale = discount > 0 && discount < Number(product.price);
  const stock = classifyStock(product.stock);
  const [stockLabel, stockTone] = stockStates[stock];
  const editing = pending?.id === product.id;
  const featuredLabel = product.isFeatured ? "Unfeature" : "Feature";

  return (
    <tr>
      <th scope="row">
        <div className="nx-products-identity">
          <Thumbnail key={image} src={image} />
          <div>
            {product.isActive ? (
              <Link className="nx-products-name" to={`/products/${product.id}`}
                aria-label={`View ${product.name}`}>
                {product.name}
              </Link>
            ) : (
              <p className="nx-products-name">{product.name}</p>
            )}
            <p className="nx-products-meta">ID {product.id}{product.gender ? ` · ${product.gender.toLowerCase()}` : ""}</p>
          </div>
        </div>
      </th>
      <td>{product.brand || "—"}</td>
      <td>{product.category?.name || "Uncategorized"}</td>
      <td className="nx-products-price">
        <strong>{formatCurrency(hasSale ? product.discountPrice : product.price)}</strong>
        {hasSale && (
          <span className="nx-products-original-price">
            <s>{formatCurrency(product.price)}</s>
            <span>Sale</span>
          </span>
        )}
      </td>
      <td>
        <span className="nx-admin-status" data-tone={stockTone}>{stockLabel}</span>
        {stock !== "UNAVAILABLE" && <p className="nx-products-meta">{product.stock} units</p>}
      </td>
      <td>
        <span className="nx-admin-status" data-tone={product.isActive ? "success" : ""}>
          {product.isActive ? "Active" : "Inactive"}
        </span>
      </td>
      <td>
        <div className="nx-products-row-actions">
          <button type="button" className="nx-products-action nx-products-feature"
            disabled={locked} aria-pressed={Boolean(product.isFeatured)}
            aria-label={`${featuredLabel} ${product.name}`} title={featuredLabel}
            onClick={() => onAction("feature", product)}>
            <FiStar aria-hidden="true" />
          </button>
          <Link className="nx-products-action" to={`/${workspace}/products/edit/${product.id}`}
            aria-label={`Edit ${product.name}`} title="Edit">
            <FiEdit2 aria-hidden="true" />
          </Link>
          {product.isActive && (
            <button type="button" className="nx-products-action nx-products-archive"
              disabled={locked} aria-label={`Archive ${product.name}`} title="Archive"
              onClick={() => onAction("archive", product)}>
              <FiArchive aria-hidden="true" />
            </button>
          )}
        </div>
        {editing && <p className="nx-products-meta">{pending.action === "archive" ? "Archiving…" : "Saving…"}</p>}
      </td>
    </tr>
  );
}

export default function ProductManagement({ workspace = "admin", inventoryAccess = true }) {
  const [params, setParams] = useSearchParams();
  const category = params.get("category") || "";
  const brand = params.get("brand") || "";
  const includeInactive = params.get("includeInactive") === "true";
  const sortParam = params.get("sort");
  const sort = SORT_OPTIONS.some(([value]) => value === sortParam) ? sortParam : "newest";
  const parsedPage = Number(params.get("page"));
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const queryKey = JSON.stringify([category, brand, includeInactive, sort, page]);

  const [result, setResult] = useState(null);
  const [categoryResult, setCategoryResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const [categoryRevision, setCategoryRevision] = useState(0);
  const [search, setSearch] = useState("");
  const [stock, setStock] = useState("");
  const [pending, setPending] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const mutationLock = useRef(false);
  const brandForm = useRef(null);

  useEffect(() => {
    let ignore = false;
    productApi.getManagedProducts({
      limit: PAGE_SIZE,
      page,
      category: category || undefined,
      brand: brand || undefined,
      includeInactive: includeInactive ? "true" : undefined,
      sort,
    }).then((data) => {
      if (ignore) return;
      if (!data.success || !Array.isArray(data.products) || !data.pagination) {
        throw new Error("Unexpected product response");
      }
      setResult({ queryKey, revision, includeInactive, data });
    }).catch(() => {
      if (ignore) return;
      setResult((previous) => ({
        queryKey,
        revision,
        includeInactive,
        data: previous?.queryKey === queryKey ? previous.data : null,
        failed: true,
      }));
    });
    return () => { ignore = true; };
  }, [brand, category, includeInactive, page, queryKey, revision, sort]);

  useEffect(() => {
    let ignore = false;
    categoryApi.getCategories().then(({ categories }) => {
      if (ignore) return;
      if (!Array.isArray(categories)) throw new Error("Unexpected category response");
      setCategoryResult({ categories });
    }).catch(() => {
      if (!ignore) setCategoryResult({ failed: true });
    });
    return () => { ignore = true; };
  }, [categoryRevision]);

  const current = result?.queryKey === queryKey ? result : null;
  const loading = current?.revision !== revision;
  const data = current?.data;
  const pagination = data?.pagination;
  const keyword = search.trim().toLowerCase();
  const rows = (data?.products ?? []).filter((product) =>
    (!keyword || matchesSearch(product, keyword)) &&
    (!stock || classifyStock(product.stock) === stock),
  );
  const categories = categoryResult?.categories ?? [];
  const filtered = Boolean(keyword || stock || category || brand || includeInactive || sort !== "newest");
  const pageFiltered = Boolean(keyword || stock);

  function updateQuery(changes) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (next.toString() !== params.toString()) setParams(next);
  }

  function clearFilters() {
    setSearch("");
    setStock("");
    brandForm.current?.reset();
    updateQuery({ category: "", brand: "", includeInactive: "", sort: "", page: "" });
  }

  async function runAction(action, product) {
    if (mutationLock.current || loading) return;
    if (action === "archive" && !window.confirm(
      `Archive ${product.name}? It will be removed from the storefront.`,
    )) return;

    mutationLock.current = true;
    setPending({ id: product.id, action });
    setFeedback(null);
    try {
      const archiving = action === "archive";
      const isFeatured = !product.isFeatured;
      const response = archiving
        ? await productApi.deleteProduct(product.id)
        : await productApi.updateProduct(product.id, { isFeatured });
      if (!response.success) throw new Error("Product action failed");

      setResult((previous) => {
        if (!previous?.data?.products.some((item) => item.id === product.id)) return previous;
        const products = previous.data.products.flatMap((item) => {
          if (item.id !== product.id) return [item];
          if (!archiving) return [{ ...item, isFeatured: response.product?.isFeatured ?? isFeatured }];
          return previous.includeInactive ? [{ ...item, isActive: false }] : [];
        });
        return { ...previous, data: { ...previous.data, products } };
      });
      setFeedback({ message: archiving ? "Product archived." : "Featured status updated." });
      setRevision((value) => value + 1);
    } catch {
      setFeedback({
        failed: true,
        message: action === "archive" ? "Could not archive the product. Try again." : "Could not update featured status. Try again.",
      });
    } finally {
      mutationLock.current = false;
      setPending(null);
    }
  }

  return (
    <div className="nx-products">
      <header className="nx-products-heading">
        <div>
          <h1 className="nx-admin-page-title">Products</h1>
          <p>Manage catalog listings, prices and storefront visibility.</p>
        </div>
        <div className="nx-admin-toolbar">
          {workspace === "admin" && <Link to="/admin/categories" className="nx-admin-button nx-products-secondary">Categories</Link>}
          {inventoryAccess && <Link to={`/${workspace}/inventory`} className="nx-admin-button nx-products-secondary">Inventory</Link>}
          <Link to={`/${workspace}/products/create`} className="nx-admin-button nx-admin-button--primary">
            <FiPlus aria-hidden="true" /> Add Product
          </Link>
        </div>
      </header>

      <section className="nx-admin-panel nx-products-panel" aria-labelledby="nx-products-catalog">
        <div className="nx-products-filters">
          <div className="nx-products-panel-heading">
            <div>
              <h2 id="nx-products-catalog" className="nx-admin-section-title">Catalog</h2>
              {pagination && (
                <p className="nx-products-meta">
                  {pageFiltered && `${rows.length} shown on this page · `}
                  {pagination.total} {pagination.total === 1 ? "product" : "products"} in this view
                </p>
              )}
            </div>
            <button type="button" className="nx-admin-button nx-products-secondary" onClick={clearFilters}
              disabled={!filtered && page === 1}>
              Reset filters
            </button>
          </div>
          <div className="nx-products-searches">
            <label className="nx-products-field">
              <span>Search this page</span>
              <span className="nx-products-search">
                <FiSearch aria-hidden="true" />
                <input className="nx-admin-control" type="search" placeholder="Name, brand, category or ID"
                  value={search} onChange={(event) => setSearch(event.target.value)} />
              </span>
            </label>
            <form ref={brandForm} className="nx-products-brand" onSubmit={(event) => {
              event.preventDefault();
              const value = new FormData(event.currentTarget).get("brand").trim();
              updateQuery({ brand: value, page: "" });
            }}>
              <label className="nx-products-field">
                <span>Brand</span>
                <input key={brand} className="nx-admin-control" name="brand" defaultValue={brand} placeholder="Any brand" />
              </label>
              <button className="nx-admin-button nx-products-secondary" type="submit">Apply</button>
            </form>
          </div>
          <div className="nx-products-filter-grid">
            <div className="nx-products-field">
              <label htmlFor="nx-products-category">Category</label>
              <select id="nx-products-category" className="nx-admin-control" value={category}
                onChange={(event) => updateQuery({ category: event.target.value, page: "" })}>
                <option value="">All categories</option>
                {category && !categories.some((item) => String(item.id) === category) && (
                  <option value={category}>Category {category}</option>
                )}
                {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </div>
            <div className="nx-products-field">
              <label htmlFor="nx-products-status">Status</label>
              <select id="nx-products-status" className="nx-admin-control" value={includeInactive ? "all" : "active"}
                onChange={(event) => updateQuery({ includeInactive: event.target.value === "all" ? "true" : "", page: "" })}>
                <option value="active">Active only</option>
                <option value="all">Active and inactive</option>
              </select>
            </div>
            <div className="nx-products-field">
              <label htmlFor="nx-products-stock">Stock on this page</label>
              <select id="nx-products-stock" className="nx-admin-control" value={stock} onChange={(event) => setStock(event.target.value)}>
                <option value="">All stock levels</option>
                {["IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK"].map((value) => <option key={value} value={value}>{stockStates[value][0]}</option>)}
              </select>
            </div>
            <div className="nx-products-field">
              <label htmlFor="nx-products-sort">Sort by</label>
              <select id="nx-products-sort" className="nx-admin-control" value={sort}
                onChange={(event) => updateQuery({ sort: event.target.value, page: "" })}>
                {SORT_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          </div>
          {categoryResult?.failed && (
            <p className="nx-products-notice" role="status">
              Categories could not be loaded.
              <button className="nx-admin-button nx-products-secondary" type="button"
                onClick={() => setCategoryRevision((value) => value + 1)}>Retry categories</button>
            </p>
          )}
        </div>

        {feedback && (
          <p className="nx-products-notice" data-error={feedback.failed || undefined} role={feedback.failed ? "alert" : "status"}>
            {feedback.message}
          </p>
        )}
        {loading && <p className="nx-products-notice" role="status">{data ? "Refreshing products…" : "Loading products…"}</p>}
        {!loading && current?.failed && (
          <div className="nx-products-notice" data-error="true">
            <p role="alert">{data ? "Could not refresh products. Showing previously loaded results." : "Could not load products."}</p>
            <button className="nx-admin-button nx-products-secondary" type="button"
              onClick={() => setRevision((value) => value + 1)}>Retry</button>
          </div>
        )}

        {rows.length > 0 && (
          <>
            <p className="nx-products-scroll-hint" id="nx-products-scroll-hint">Scroll the table to see all columns and actions.</p>
            <div className="nx-admin-table-scroll nx-products-scroll" role="region" aria-label="Product table"
              aria-describedby="nx-products-scroll-hint" tabIndex={0} aria-busy={loading}>
              <table className="nx-admin-table">
                <thead>
                  <tr>
                    {["Product", "Brand", "Category", "Price", "Inventory", "Status", "Actions"].map((label) =>
                      <th key={label} scope="col">{label}</th>,
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((product) => (
                    <ProductRow workspace={workspace} key={product.id} product={product} pending={pending}
                      locked={Boolean(pending) || loading} onAction={runAction} />
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {!loading && !current?.failed && data && rows.length === 0 && (
          <div className="nx-admin-state nx-products-empty">
            <h3>{page > 1 && page > pagination.pages ? "This page is no longer available" : (
              filtered ? "No matching products" : "No products in the active catalog"
            )}</h3>
            <p>{filtered ? "Try different filters or reset the current view." : "Add a product or choose Active and inactive to see archived listings."}</p>
          </div>
        )}

        {pagination && (pagination.pages > 1 || page > 1) && (
          <nav className="nx-products-pagination" aria-label="Product pagination">
            <p className="nx-products-meta">
              {page > Math.max(1, pagination.pages) ? `Last available page: ${Math.max(1, pagination.pages)}` : (
                `Page ${pagination.page} of ${Math.max(1, pagination.pages)}`
              )}
            </p>
            <div className="nx-admin-toolbar">
              <button className="nx-admin-button nx-products-secondary" type="button" disabled={page <= 1 || loading}
                onClick={() => updateQuery({ page: Math.min(page - 1, Math.max(1, pagination.pages)) })}>
                <FiChevronLeft aria-hidden="true" /> Previous
              </button>
              <button className="nx-admin-button nx-products-secondary" type="button" disabled={page >= pagination.pages || loading}
                onClick={() => updateQuery({ page: page + 1 })}>
                Next <FiChevronRight aria-hidden="true" />
              </button>
            </div>
          </nav>
        )}
      </section>
    </div>
  );
}
