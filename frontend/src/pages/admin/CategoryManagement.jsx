import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { FiEdit2, FiPlus, FiSearch, FiTrash2 } from "react-icons/fi";

import { CategoryEditor, CategoryPhoto } from "../../components/admin/catalog/CategoryEditor";
import { categoryApi } from "../../api/categoryApi";
import { formatDate } from "../../components/staff/orders/staffOrders.helpers";
import "./category-management.css";

function productCountLabel(count) {
  if (!Number.isInteger(count)) return "View products";
  return `${count} ${count === 1 ? "product" : "products"}`;
}

function ProductCountLink({ category }) {
  return (
    <Link className="nx-category-product-link" to={`/admin/products?category=${category.id}`}
      aria-label={`View products in ${category.name}`}>
      {productCountLabel(category._count?.products)}
    </Link>
  );
}

function CategoryRow({ category, busy, onEdit, onDelete }) {
  const deleting = busy?.action === "delete" && busy.id === category.id;
  return (
    <tr>
      <th scope="row">
        <div className="nx-category-identity">
          <CategoryPhoto key={category.imageUrl} src={category.imageUrl} label="" />
          <div>
            <strong>{category.name}</strong>
            <p className="nx-category-muted">ID {category.id}</p>
            {category.description && <p className="nx-category-description">{category.description}</p>}
            <div className="nx-category-mobile-count"><ProductCountLink category={category} /></div>
          </div>
        </div>
      </th>
      <td className="nx-category-desktop-count"><ProductCountLink category={category} /></td>
      <td className="nx-category-created">{formatDate(category.createdAt)}</td>
      <td>
        <div className="nx-category-row-actions">
          <button type="button" className="nx-admin-icon-button nx-category-icon"
            aria-label={`Edit ${category.name}`} title="Edit category"
            disabled={Boolean(busy)} onClick={(event) => onEdit(category, event.currentTarget)}>
            <FiEdit2 aria-hidden="true" />
          </button>
          <button type="button" className="nx-admin-icon-button nx-category-icon nx-category-delete"
            aria-label={`Delete ${category.name}`} title="Delete category"
            disabled={Boolean(busy)} onClick={() => onDelete(category)}>
            <FiTrash2 aria-hidden="true" />
          </button>
        </div>
        {deleting && <p className="nx-category-muted" role="status">Deleting…</p>}
      </td>
    </tr>
  );
}

const initialList = { categories: null, revision: -1, failed: false };

export default function CategoryManagement() {
  const [list, setList] = useState(initialList);
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState("");
  const [editor, setEditor] = useState(null);
  const [busy, setBusy] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const lock = useRef(false);

  useEffect(() => {
    let ignore = false;
    categoryApi.getCategories().then((response) => {
      if (ignore) return;
      if (!response.success || !Array.isArray(response.categories)) {
        throw new Error("Unexpected category response");
      }
      setList({ categories: response.categories, revision, failed: false });
    }).catch(() => {
      if (!ignore) setList((previous) => ({ ...previous, revision, failed: true }));
    });
    return () => { ignore = true; };
  }, [revision]);

  const loading = list.revision !== revision;
  const categories = list.categories;
  const keyword = query.trim().toLowerCase();
  const visible = (categories ?? []).filter(({ name, description }) =>
    !keyword || [name, description].some((value) => value?.toLowerCase().includes(keyword)),
  );

  function startEditor(category, trigger) {
    setFeedback(null);
    setEditor({ category, trigger });
  }

  function refresh() {
    setRevision((value) => value + 1);
  }

  async function saveCategory(payload) {
    if (lock.current) return;
    lock.current = true;
    const currentCategory = editor.category;
    setBusy({ action: "save" });
    try {
      const response = currentCategory
        ? await categoryApi.updateCategory(currentCategory.id, payload)
        : await categoryApi.createCategory(payload);
      if (!response.success || !response.category) throw new Error("Unexpected category save response");

      const saved = response.category;
      setList((previous) => {
        if (!previous.categories) return previous;
        const rows = currentCategory
          ? previous.categories.map((row) => row.id === currentCategory.id ? saved : row)
          : [...previous.categories, saved];
        return { ...previous, categories: rows };
      });
      setFeedback({ message: currentCategory ? "Category updated." : "Category created." });
      setEditor(null);
      refresh();
    } catch (error) {
      const status = error.response?.status;
      if (!currentCategory && status === 409) {
        return { field: "name", message: "A category with this name already exists." };
      }
      if (status === 422 && error.response?.data?.errors?.name) {
        return { field: "name", message: "Check the category name and try again." };
      }
      if (currentCategory && status === 404) {
        return { message: "This category no longer exists. Refresh the list before editing again." };
      }
      return { message: currentCategory
        ? "Could not update the category. Your changes are still here."
        : "Could not create the category. Your entries are still here." };
    } finally {
      setBusy(null);
      lock.current = false;
    }
  }

  async function deleteCategory(category) {
    if (lock.current || !window.confirm(
      `Delete “${category.name}”? This removes it from the storefront. Any homepage links to this category may need updating.`,
    )) return;

    lock.current = true;
    setBusy({ action: "delete", id: category.id });
    setFeedback(null);
    try {
      const response = await categoryApi.deleteCategory(category.id);
      if (!response?.success) throw new Error("Unexpected category deletion response");
      setList((previous) => ({
        ...previous,
        categories: previous.categories?.filter((row) => row.id !== category.id) ?? null,
      }));
      setFeedback({ message: "Category deleted." });
      refresh();
    } catch (error) {
      const status = error.response?.status;
      setFeedback({
        failed: true,
        message: status === 409
          ? "This category contains products and cannot be deleted."
          : "Could not delete the category. It is still shown in the list.",
      });
    } finally {
      setBusy(null);
      lock.current = false;
    }
  }

  const countLabel = categories && `${categories.length} ${categories.length === 1 ? "category" : "categories"}`;

  return (
    <div className="nx-categories">
      <header className="nx-category-heading">
        <div>
          <h1 className="nx-admin-page-title">Categories</h1>
          <p>Organize products and help shoppers browse the catalog.</p>
        </div>
        <div className="nx-admin-toolbar">
          <Link className="nx-admin-button nx-category-secondary" to="/admin/products">Products</Link>
          <button type="button" className="nx-admin-button nx-admin-button--primary"
            disabled={Boolean(busy)} onClick={(event) => startEditor(null, event.currentTarget)}>
            <FiPlus aria-hidden="true" /> Add Category
          </button>
        </div>
      </header>

      <section className="nx-admin-panel nx-category-panel" aria-label="Category catalog">
        {categories && (
          <div className="nx-category-toolbar">
            <p className="nx-category-count">
              {keyword ? `${visible.length} of ${countLabel}` : countLabel}
            </p>
            {(categories.length > 0 || keyword) && (
              <div className="nx-admin-toolbar">
                <div className="nx-category-search">
                  <FiSearch aria-hidden="true" />
                  <input className="nx-admin-control" type="search" aria-label="Search categories"
                    placeholder="Search name or description" value={query} onChange={(event) => setQuery(event.target.value)} />
                </div>
                {keyword && (
                  <button type="button" className="nx-admin-button nx-category-secondary" onClick={() => setQuery("")}>
                    Clear search
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {feedback && (
          <p className="nx-category-notice" data-error={feedback.failed || undefined}
            role={feedback.failed ? "alert" : "status"}>{feedback.message}</p>
        )}
        {loading && (
          <p className="nx-category-notice" role="status">{categories ? "Refreshing categories…" : "Loading categories…"}</p>
        )}
        {!loading && list.failed && (
          <div className="nx-category-notice" data-error="true">
            <p role="alert">{categories ? "Could not refresh categories. Showing the available list." : "Could not load categories."}</p>
            <button type="button" className="nx-admin-button nx-category-secondary" onClick={refresh}>Retry</button>
          </div>
        )}

        {visible.length > 0 && (
          <table className="nx-admin-table">
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th className="nx-category-desktop-count" scope="col">Products</th>
                <th className="nx-category-created" scope="col">Created</th>
                <th className="nx-category-actions-title" scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((category) => (
                <CategoryRow key={category.id} category={category} busy={busy}
                  onEdit={startEditor} onDelete={deleteCategory} />
              ))}
            </tbody>
          </table>
        )}
        {!loading && !list.failed && categories && !visible.length && (
          <div className="nx-admin-state nx-category-empty">
            <h2>{keyword ? "No matching categories" : "No categories yet"}</h2>
            <p>{keyword ? "Try a different name or description." : "Add a category to start organizing products."}</p>
          </div>
        )}
      </section>

      {editor && (
        <CategoryEditor category={editor.category} trigger={editor.trigger}
          saving={busy?.action === "save"} onClose={() => setEditor(null)} onSave={saveCategory} />
      )}
    </div>
  );
}
