import { Link } from "react-router";
import { useEffect, useRef, useState } from "react";
import { FiImage, FiX } from "react-icons/fi";
import { formatCurrency } from "../../../utils/formatCurrency";
import { UNSPECIFIED_COLOR } from "../../../utils/productVariants";
import { PRODUCT_FORM_SIZES } from "./productForm.helpers";

const GENDERS = [
  ["MEN", "Men"],
  ["WOMEN", "Women"],
  ["KIDS", "Kids"],
  ["UNISEX", "Unisex"],
];
const MAX_IMAGES = 10;
const BYTES_PER_MB = 1024 * 1024;
const MAX_IMAGE_BYTES = 5 * BYTES_PER_MB;
const fileSize = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

function Field({ id, label, required, help, error, children }) {
  return (
    <div className="nx-editor-field">
      <label htmlFor={id}>
        {label}{required && <span className="nx-editor-required" aria-hidden="true"> *</span>}
      </label>
      {children}
      {(error || help) && (
        <p id={`${id}-help`} data-error={error ? "true" : undefined}>{error || help}</p>
      )}
    </div>
  );
}

function Panel({ id, title, children }) {
  return (
    <section className="nx-admin-panel nx-editor-panel" aria-labelledby={id}>
      <h2 className="nx-admin-section-title" id={id}>{title}</h2>
      {children}
    </section>
  );
}

function Photo({ url, file, label }) {
  const img = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = img.current;
    if (!file || !element) return;
    const preview = URL.createObjectURL(file);
    element.src = preview;
    return () => URL.revokeObjectURL(preview);
  }, [file]);

  return (
    <div className="nx-editor-photo">
      {failed ? (
        <span role="img" aria-label={`${label} unavailable`}><FiImage aria-hidden="true" /> Preview unavailable</span>
      ) : (
        <img ref={img} src={url} alt={label} onError={() => setFailed(true)} />
      )}
    </div>
  );
}

function ProductMedia({ existing, onRemove, imageFiles, setImageFiles, product, photoControls }) {
  const colors = product?.colors?.filter(color => color.key !== UNSPECIFIED_COLOR) ?? [];
  const savedImages = new Map((product?.images ?? []).map(image => [image.imageUrl, image]));
  const input = useRef(null);
  const [imageErrors, setImageErrors] = useState([]);

  function selectFiles(event) {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;
    const valid = [];
    const errors = [];
    for (const file of files) {
      const reasons = [];
      if (!/\.(jpe?g|png|webp)$/i.test(file.name)) {
        reasons.push("Unsupported format. Use JPEG, PNG or WebP.");
      }
      if (!file.size) reasons.push("This file is empty.");
      if (file.size > MAX_IMAGE_BYTES) {
        reasons.push(`This file is ${fileSize.format(file.size / BYTES_PER_MB)} MB (${fileSize.format(file.size)} bytes). The limit is 5 MB per photograph.`);
      }
      if (reasons.length) errors.push(`${file.name} — ${reasons.join(" ")}`);
      else valid.push(file);
    }
    if (valid.length > MAX_IMAGES) {
      const extra = valid.slice(MAX_IMAGES).map(file => file.name).join(", ");
      errors.push(`Only ${MAX_IMAGES} new photographs can be uploaded at once. Left out: ${extra}.`);
    }
    setImageErrors(errors);
    if (valid.length) setImageFiles(valid.slice(0, MAX_IMAGES));
    event.target.value = "";
  }

  function clearSelection() {
    input.current.value = "";
    setImageFiles([]);
    setImageErrors([]);
  }

  return (
    <Panel id="nx-editor-media" title="Product media">
      <div className="nx-editor-upload">
        <FiImage aria-hidden="true" />
        <div className="nx-editor-field">
          <label htmlFor="nx-editor-photos">Choose product images</label>
          <input id="nx-editor-photos" ref={input} type="file"
            accept="image/jpeg,image/jpg,image/png,image/webp" multiple
            aria-describedby={imageErrors.length ? "nx-editor-image-limits nx-editor-image-error" : "nx-editor-image-limits"}
            aria-invalid={imageErrors.length ? true : undefined} onChange={selectFiles} />
          <p id="nx-editor-image-limits">JPEG, PNG or WebP. Up to 10 new photos per upload, 5 MB each.</p>
        </div>
      </div>
      {imageErrors.length > 0 && (
        <div className="nx-editor-feedback nx-editor-image-errors" data-tone="error" role="alert" id="nx-editor-image-error">
          <ul>{imageErrors.map((error, index) => <li key={index}>{error}</li>)}</ul>
        </div>
      )}
      {existing.length > 0 && (
        <div className="nx-editor-gallery">
          <h3>Current photographs <span>{existing.length}</span></h3>
          <ul className="nx-editor-photos">
            {existing.map((url, index) => {
              const image = savedImages.get(url);
              return <li key={image?.id ?? `${url}-${index}`}>
                <Photo url={url} label={`Retained product image ${index + 1}`} />
                <div className="nx-editor-photo-actions">
                  <span>{index === 0 ? "First image" : `Photo ${index + 1}`}</span>
                  <button type="button" className="nx-admin-icon-button"
                    aria-label={`Remove retained image ${index + 1}`} title="Remove from product"
                    onClick={() => onRemove(index)}><FiX aria-hidden="true" /></button>
                </div>
                {image && colors.length > 0 && <label className="nx-editor-photo-color">
                  <span>Photo {index + 1} color</span>
                  <select className="nx-admin-control" value={image.colorId ?? ""} disabled={photoControls.blocked}
                    onChange={event => photoControls.assign(image.id, event.target.value ? Number(event.target.value) : null)}>
                    <option value="">Shared</option>
                    {colors.map(color => <option key={color.id} value={color.id}>{color.name}</option>)}
                  </select>
                </label>}
              </li>;
            })}
          </ul>
          {colors.length > 0 && <p className="nx-editor-muted">Photo color changes save immediately. Newly uploaded photos start as shared.</p>}
          {photoControls.notice && <p className="nx-editor-feedback" data-tone={photoControls.notice.tone}
            role={photoControls.notice.tone === "error" ? "alert" : "status"}>{photoControls.notice.text}</p>}
        </div>
      )}
      {imageFiles.length > 0 && (
        <div className="nx-editor-gallery">
          <div className="nx-editor-gallery-header">
            <h3>Selected for upload <span>{imageFiles.length}</span></h3>
            <button type="button" className="nx-admin-button nx-editor-secondary" onClick={clearSelection}>
              Clear selection
            </button>
          </div>
          <ul className="nx-editor-photos">
            {imageFiles.map((file, index) => (
              <li key={`${file.name}-${file.lastModified}-${file.size}-${index}`}>
                <Photo file={file} label={file.name} />
                <p className="nx-editor-file-name">{file.name}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="nx-editor-media-guidance">
        {existing.length > 0 && <p>New photos follow the retained ones. Removing a photo takes it off the listing when you save.</p>}
        <p>Use clear, approved photos of this product. After saving image changes, refresh the index in Admin Visual Search.</p>
      </div>
    </Panel>
  );
}

export default function ProductForm({
  formId, values, setValues, sizeStocks, setSizeStocks, product, otherSizes,
  stockTotal, savedStockMismatch, variantSupported, stockReadOnly, inventoryAccess, categories, imageFiles, setImageFiles, photoControls,
  disabled, fieldErrors, onSubmit,
}) {
  function updateValue(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function inputProps(field, help) {
    const error = fieldErrors[field];
    return {
      id: `nx-editor-${field}`,
      className: "nx-admin-control",
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error || help ? `nx-editor-${field}-help` : undefined,
      value: values[field],
      onChange: (event) => updateValue(field, event.target.value),
    };
  }

  const missingCategory = values.categoryId &&
    !categories.some((category) => String(category.id) === String(values.categoryId));

  return (
    <form id={formId} onSubmit={onSubmit} aria-busy={disabled || undefined}>
      <fieldset className="nx-editor-grid" disabled={disabled} aria-label="Product information">
        <div className="nx-editor-column">
          <Panel id="nx-editor-general" title="General information">
            <Field id="nx-editor-name" label="Product name" required error={fieldErrors.name}>
              <input {...inputProps("name")} required minLength={2} />
            </Field>
            <Field id="nx-editor-description" label="Description" required error={fieldErrors.description}>
              <textarea {...inputProps("description")} required minLength={5} rows={4} />
            </Field>
          </Panel>

          <Panel id="nx-editor-pricing" title="Pricing">
            <div className="nx-editor-price-grid">
              <Field id="nx-editor-price" label="Regular price (VND)" required error={fieldErrors.price}>
                <input {...inputProps("price")} type="number" inputMode="numeric" min="1" step="1" required />
              </Field>
              <Field id="nx-editor-discountPercent" label="Discount percent (optional)"
                help="Leave blank for no discount." error={fieldErrors.discountPercent}>
                <input {...inputProps("discountPercent", true)} type="number" inputMode="decimal" min="0" max="100" step="0.01" />
              </Field>
            </div>
            {product?.discountPrice != null && Number(product.discountPrice) > 0 && (
              <p className="nx-editor-muted">Saved sale price: {formatCurrency(product.discountPrice)}</p>
            )}
          </Panel>

          <ProductMedia existing={values.imageUrls}
            onRemove={(index) => updateValue("imageUrls", values.imageUrls.filter((_, position) => position !== index))}
            imageFiles={imageFiles} setImageFiles={setImageFiles} product={product} photoControls={photoControls} />
        </div>
        <div className="nx-editor-column">
          <Panel id="nx-editor-organization" title="Organization">
            <Field id="nx-editor-categoryId" label="Category" required error={fieldErrors.categoryId}>
              <select {...inputProps("categoryId")} required>
                <option value="">Select category</option>
                {missingCategory && <option value={values.categoryId} disabled>Unavailable category</option>}
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </Field>
            <Field id="nx-editor-brand" label="Brand (optional)">
              <input {...inputProps("brand")} />
            </Field>
            <Field id="nx-editor-gender" label="Gender">
              <select {...inputProps("gender")}>
                {!GENDERS.some(([value]) => value === values.gender) && <option value={values.gender}>{values.gender}</option>}
                {GENDERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </Field>
          </Panel>

          {stockReadOnly ? <Panel id="nx-editor-inventory" title="Size and stock">
            {product && <p className="nx-editor-muted">Saved product stock: {product.stock}</p>}
            <p className="nx-editor-muted">Stock changes require inventory permissions.</p>
            {inventoryAccess && <Link to="/staff/inventory" className="nx-admin-button nx-editor-secondary">Open Inventory</Link>}
          </Panel> : !product ? <Panel id="nx-editor-inventory" title="Size and stock">
            <p className="nx-editor-muted">Save the product details first. Then choose colors and sizes and enter starting quantities.</p>
          </Panel> : variantSupported ? <Panel id="nx-editor-inventory" title="Size and stock">
            <p className="nx-editor-muted">Inventory saves separately from product details.</p>
            <a href="#nx-editor-variants" className="nx-admin-button nx-editor-secondary">Go to inventory</a>
          </Panel> : <Panel id="nx-editor-inventory" title="Size and stock">
            <div className="nx-editor-stock-summary">
              <div><span>Editable size total</span><strong>{stockTotal}</strong></div>
              {product && <div><span>Saved product stock</span><strong>{product.stock}</strong></div>}
            </div>
            {product && <p className="nx-editor-muted">Unassigned stock. No color is assigned to these sizes.</p>}
            {savedStockMismatch && (
              <p className="nx-editor-feedback" data-tone="warning">
                Saved product stock differs from the recorded sizes. Saving requires confirmation before the existing stock sync runs.
              </p>
            )}
            <div className="nx-editor-stock-rows">
              {PRODUCT_FORM_SIZES.map((size) => (
                <div className="nx-editor-stock-row" key={size}>
                  <label htmlFor={`nx-editor-size-${size}`}>{size}<span className="sr-only"> stock</span></label>
                  <input id={`nx-editor-size-${size}`} className="nx-admin-control" type="number" inputMode="numeric"
                    min="0" step="1" value={sizeStocks[size]}
                    aria-invalid={fieldErrors[size] ? true : undefined}
                    aria-describedby={fieldErrors[size] ? `nx-editor-size-error-${size}` : undefined}
                    onChange={(event) => {
                      const value = event.target.value;
                      setSizeStocks((current) => ({ ...current, [size]: value }));
                    }} />
                  {fieldErrors[size] && (
                    <p className="nx-editor-field-error" id={`nx-editor-size-error-${size}`}>{fieldErrors[size]}</p>
                  )}
                </div>
              ))}
            </div>
            {fieldErrors.stock && <p className="nx-editor-field-error">{fieldErrors.stock}</p>}
            {otherSizes.length > 0 && (
              <div className="nx-editor-other-sizes">
                <p className="nx-editor-muted">Other recorded sizes</p>
                <dl>
                  {otherSizes.map(({ id, size, stock }) => (
                    <div className="nx-editor-stock-row" key={id}><dt>{size}</dt><dd>{stock}</dd></div>
                  ))}
                </dl>
              </div>
            )}
          </Panel>}

          <Panel id="nx-editor-visibility" title="Storefront visibility">
            {product && (
              <div className="nx-editor-status-row">
                <span>Status</span>
                <span className={`nx-admin-status${product.isActive ? " nx-admin-status--success" : ""}`}>
                  {product.isActive ? "Active" : "Archived"}
                </span>
              </div>
            )}
            <label className="nx-editor-checkbox">
              <input type="checkbox" checked={values.isFeatured}
                onChange={(event) => updateValue("isFeatured", event.target.checked)} />
              <span>Featured product</span>
            </label>
          </Panel>
        </div>
      </fieldset>
    </form>
  );
}
