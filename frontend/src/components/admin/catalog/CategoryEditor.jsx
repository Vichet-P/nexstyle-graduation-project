import { useEffect, useRef, useState } from "react";
import { FiImage, FiX } from "react-icons/fi";

export function CategoryPhoto({ src, label }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="nx-category-photo">
      {src && !failed ? (
        <img src={src} alt={label} onError={() => setFailed(true)} />
      ) : (
        <span role="img" aria-label={src ? "Category photograph unavailable" : "No category photograph"}>
          <FiImage aria-hidden="true" />
        </span>
      )}
    </div>
  );
}

export function CategoryEditor({ category, trigger, saving, onClose, onSave }) {
  const dialog = useRef(null);
  const nameInput = useRef(null);
  const [name, setName] = useState(category?.name ?? "");
  const [description, setDescription] = useState(category?.description ?? "");
  const [error, setError] = useState(null);

  useEffect(() => {
    const panel = dialog.current;
    const bodyOverflow = document.body.style.overflow;
    panel.showModal();
    nameInput.current.focus();
    document.body.style.overflow = "hidden";

    return () => {
      panel.close();
      document.body.style.overflow = bodyOverflow;
      if (trigger?.isConnected) trigger.focus();
    };
  }, [trigger]);

  async function submit(event) {
    event.preventDefault();
    if (saving) return;
    setError(null);
    const trimmedName = name.trim();

    if (!trimmedName || (!category && trimmedName.length < 2)) {
      setError({
        field: "name",
        message: category ? "Enter a category name." : "Enter a category name with at least two characters.",
      });
      nameInput.current.focus();
      return;
    }

    const failure = await onSave({ name: trimmedName, description: description.trim() });
    if (failure) {
      setError(failure);
      if (failure.field === "name") nameInput.current.focus();
    }
  }

  return (
    <dialog ref={dialog} className="nx-category-dialog"
      aria-labelledby="nx-category-editor-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}>
      <form onSubmit={submit} aria-busy={saving || undefined}>
        <header className="nx-category-dialog-head">
          <h2 id="nx-category-editor-title">{category ? "Edit Category" : "Add Category"}</h2>
          <button type="button" className="nx-admin-icon-button nx-category-icon"
            aria-label="Close category editor" disabled={saving} onClick={onClose}>
            <FiX aria-hidden="true" />
          </button>
        </header>
        <div className="nx-category-fields">
          <div className="nx-category-field">
            <label htmlFor="nx-category-name">Name <span aria-hidden="true">*</span></label>
            <input ref={nameInput} id="nx-category-name" className="nx-admin-control"
              required minLength={category ? undefined : 2} type="text" value={name} disabled={saving}
              aria-invalid={error?.field === "name" ? true : undefined}
              aria-describedby={error?.field === "name" ? "nx-category-name-error" : undefined}
              onChange={(event) => {
                setName(event.target.value);
                if (error?.field === "name") setError(null);
              }} />
            {error?.field === "name" && (
              <p className="nx-category-form-error" id="nx-category-name-error" role="alert">{error.message}</p>
            )}
          </div>
          <div className="nx-category-field">
            <label htmlFor="nx-category-description">Description <span className="nx-category-optional">(optional)</span></label>
            <textarea id="nx-category-description" className="nx-admin-control" rows={4}
              value={description} disabled={saving} onChange={(event) => setDescription(event.target.value)} />
          </div>
          {category && (
            <div className="nx-category-preview">
              <CategoryPhoto src={category.imageUrl} label="Current category photograph" />
              <div>
                <p>Category photograph</p>
                <p className="nx-category-muted">{category.imageUrl ? "Read-only in this editor." : "No photograph is assigned."}</p>
              </div>
            </div>
          )}
          {error && !error.field && <p className="nx-category-form-error" role="alert">{error.message}</p>}
        </div>
        <footer className="nx-category-dialog-actions">
          <button type="button" className="nx-admin-button nx-category-secondary"
            disabled={saving} onClick={onClose}>Cancel</button>
          <button type="submit" className="nx-admin-button nx-admin-button--primary" disabled={saving}>
            {saving ? "Saving…" : category ? "Save Changes" : "Create Category"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
