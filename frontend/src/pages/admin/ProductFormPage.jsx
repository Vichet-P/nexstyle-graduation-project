import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { toast } from "react-toastify";
import { FiArrowLeft } from "react-icons/fi";

import ProductForm from "../../components/admin/catalog/ProductForm";
import ProductVariants from "../../components/admin/catalog/ProductVariants";
import SizeGuideEditor from "../../components/admin/catalog/SizeGuideEditor";
import { isUnspecifiedVariant } from "../../utils/productVariants";
import {
  getProductFormInitialValues,
  getTotalStock,
  PRODUCT_FORM_SIZES,
} from "../../components/admin/catalog/productForm.helpers";
import { categoryApi } from "../../api/categoryApi";
import { productApi } from "../../api/productApi";
import { productSizeApi } from "../../api/productSizeApi";
import { uploadApi } from "../../api/uploadApi";
import { getSessionGeneration } from "../../api/axiosClient";
import { useAuth } from "../../hooks";
import "./product-editor.css";

const FORM_ID = "nx-product-editor-form";
const MAX_STOCK = 2_147_483_647;
const EMPTY_DRAFT = getProductFormInitialValues(null);

// A draft can survive a sign-in redirect in this tab for the same administrator.
let reauthenticationDraft = null;
let navigationInventoryDraft = null;
const FIELD_MESSAGES = {
  name: "Enter a product name with at least two characters.",
  description: "Enter a description with at least five characters.",
  price: "Enter a positive whole-VND price.",
  discountPercent: "Enter a discount that produces a positive sale price below the regular price.",
  discountPrice: "Enter a discount that produces a positive sale price below the regular price.",
  categoryId: "Select an available category.",
  stock: "Check that stock quantities are nonnegative whole numbers within the supported range.",
};

function SaveButton({ editing, stage, disabled }) {
  const label = stage || (editing ? "Save product details" : "Save product and continue");
  return (
    <button type="submit" form={FORM_ID}
      className="nx-admin-button nx-admin-button--primary" disabled={disabled}>
      {label}
    </button>
  );
}

function ProductEditor({ id, accountId, workspace, inventoryAccess }) {
  const editing = Boolean(id);
  const staff = workspace === "staff";
  const productsPath = `/${workspace}/products`;
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [loaded, setLoaded] = useState(null);
  const [revision, setRevision] = useState(0);
  const [values, setValues] = useState(EMPTY_DRAFT.values);
  const [sizeStocks, setSizeStocks] = useState(EMPTY_DRAFT.sizeStocks);
  const [imageFiles, setImageFiles] = useState([]);
  const [stage, setStage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [saveError, setSaveError] = useState("");
  const [partialProductId, setPartialProductId] = useState(null);
  const [uncertainCreate, setUncertainCreate] = useState(false);
  const [uncertainUpload, setUncertainUpload] = useState(null);
  const [variantDrafts, setVariantDrafts] = useState({});
  const [variantBlocked, setVariantBlocked] = useState(false);
  const [variantNotice, setVariantNotice] = useState(null);
  const submitLock = useRef(false);
  const uploadedImages = useRef(null);
  const productWriteStarted = useRef(false);
  const mounted = useRef(false);
  const feedback = useRef(null);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let ignore = false;
    Promise.allSettled([
      categoryApi.getCategories(),
      editing ? productApi.getManagedProduct(id) : Promise.resolve(null),
    ]).then(([categoryResult, productResult]) => {
      if (ignore) return;

      const categories = categoryResult.value?.categories;
      const product = productResult.value?.product ?? null;
      const errors = [];

      if (editing && productResult.status === "rejected") {
        errors.push(productResult.reason.response?.status === 404
          ? "Product not found."
          : "Could not load the product.");
      } else if (editing && String(product?.id) !== id) {
        errors.push("Could not load the product.");
      }
      if (!Array.isArray(categories)) errors.push("Could not load categories.");

      if (!errors.length) {
        const draft = reauthenticationDraft;
        reauthenticationDraft = null;
        if (draft?.accountId === accountId && draft.id === id) {
          setValues(draft.values);
          setSizeStocks(draft.sizeStocks);
          setImageFiles(draft.imageFiles);
          setVariantDrafts(draft.variantDrafts ?? {});
          setVariantBlocked(Boolean(draft.variantBlocked));
          uploadedImages.current = draft.uploadedImages;
          setSaveError(draft.reviewSave
            ? "Your draft was restored. Check Products and stock before saving again because the previous save was interrupted."
            : "Your draft was restored after signing in. Review it before saving.");
        } else {
          const initial = getProductFormInitialValues(product);
          setValues(initial.values);
          setSizeStocks(initial.sizeStocks);
          if (navigationInventoryDraft?.accountId === accountId && navigationInventoryDraft.id === id) {
            setVariantDrafts({ "inventory-matrix": navigationInventoryDraft.value });
          }
        }
      }
      setLoaded({ revision, errors, categories: categories ?? [], product });
    });
    return () => { ignore = true; };
  }, [accountId, editing, id, revision]);

  useEffect(() => {
    if (saveError) feedback.current?.focus();
  }, [saveError]);

  const loading = loaded?.revision !== revision;
  const ready = !loading && !loaded.errors.length;
  const product = ready ? loaded.product : null;
  const variantSupported = Array.isArray(product?.colors);
  const legacySizes = (product?.sizes ?? []).filter(isUnspecifiedVariant);
  const otherSizes = legacySizes.filter(({ size }) => !PRODUCT_FORM_SIZES.includes(size));
  const stockTotal = getTotalStock(sizeStocks);
  const otherStock = getTotalStock(otherSizes.map(({ stock }) => stock));
  const savedStockMismatch = Boolean(product) && Number(product.stock) !==
    getTotalStock((product.sizes ?? []).map(({ stock }) => stock));
  const saveDisabled = !ready || Boolean(stage || partialProductId || uncertainCreate || variantBlocked || (imageFiles.length && uncertainUpload === imageFiles)) || !loaded.categories.length;

  useEffect(() => {
    if (ready && editing && hash === "#nx-editor-variants") document.getElementById("nx-editor-variant-title")?.focus();
  }, [editing, hash, ready]);

  useEffect(() => {
    if (!ready) return;
    const preserveDraft = event => {
      if (event.detail !== "expired") {
        navigationInventoryDraft = null;
        return;
      }
      const initial = getProductFormInitialValues(product);
      if (!imageFiles.length && !productWriteStarted.current && !Object.keys(variantDrafts).length &&
          !partialProductId && !variantBlocked &&
          JSON.stringify([values, sizeStocks]) === JSON.stringify([initial.values, initial.sizeStocks])) return;
      reauthenticationDraft = {
        accountId, id, values, sizeStocks, imageFiles, uploadedImages: uploadedImages.current, variantDrafts,
        variantBlocked: variantBlocked || (Boolean(product) && submitLock.current && !productWriteStarted.current),
        reviewSave: productWriteStarted.current || Boolean(partialProductId),
      };
    };
    window.addEventListener("auth:invalid", preserveDraft);
    return () => window.removeEventListener("auth:invalid", preserveDraft);
  }, [accountId, id, imageFiles, partialProductId, product, ready, sizeStocks, values, variantBlocked, variantDrafts]);

  const matrixDirty = Boolean(variantDrafts["inventory-matrix"]);
  const inventoryOrGuideDirty = matrixDirty || Boolean(variantDrafts["size-guide"]);
  useEffect(() => {
    if (!inventoryOrGuideDirty) return;
    const warn = event => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [inventoryOrGuideDirty]);

  function confirmLeave(event) {
    if (!inventoryOrGuideDirty) return;
    if (!window.confirm("Leave this product with unsaved inventory or size guide changes?")) event.preventDefault();
    else navigationInventoryDraft = null;
  }

  async function readSavedProduct(session) {
    const response = await productApi.getManagedProduct(id);
    if (String(response?.product?.id) !== id) throw new Error("Unexpected product response");
    if (!mounted.current || getSessionGeneration() !== session) return false;
    setLoaded(current => ({ ...current, product: response.product }));
    return true;
  }

  function setVariantDraft(key, value) {
    if (key === "inventory-matrix") navigationInventoryDraft = value ? { accountId, id, value } : null;
    setVariantDrafts(current => {
      const next = { ...current };
      if (value === undefined) delete next[key];
      else next[key] = value;
      return next;
    });
  }

  function removeColor(color) {
    const prefix = color.id + ":";
    const removedIds = new Set((product.sizes ?? []).filter(size => size.colorId === color.id).map(size => size.id));
    const matrix = variantDrafts["inventory-matrix"];
    return runVariant("Remove color", () => productSizeApi.removeColor(product.id, color.id), "color-" + color.id, false, () => {
      if (!matrix) return;
      const savedStock = new Map((product.sizes ?? []).map(size => [size.id, size.stock]));
      const baselineMatches = matrix.baseline.productStock === product.stock &&
        matrix.baseline.variants.length === savedStock.size &&
        matrix.baseline.variants.every(row => savedStock.get(row.id) === row.stock);
      // Keep unrelated edits. A concurrent stock change still fails the matrix baseline check after refresh.
      setVariantDraft("inventory-matrix", {
        ...matrix,
        baseline: baselineMatches ? {
          ...matrix.baseline, variants: matrix.baseline.variants.filter(row => !removedIds.has(row.id)),
        } : matrix.baseline,
        entries: Object.fromEntries(Object.entries(matrix.entries).filter(([key]) => !key.startsWith(prefix))),
      });
    });
  }

  async function runVariant(label, request, draftKey, changesStock = false, onConfirmed) {
    if (submitLock.current || stage || partialProductId || variantBlocked) return false;
    const area = draftKey === "size-guide" ? "size-guide" : draftKey.startsWith("photo-") ? "media" : "inventory";
    if (changesStock && savedStockMismatch && !window.confirm(
      "Saved product stock differs from the variant total. This stock operation will recalculate the saved product total. Continue?",
    )) return;

    submitLock.current = true;
    const session = getSessionGeneration();
    const current = () => mounted.current && getSessionGeneration() === session;
    setStage(label + "…");
    setVariantNotice(null);
    try {
      try {
        const response = await request();
        if (response?.success !== true) throw new Error("Unconfirmed change");
      } catch (error) {
        if (!current()) return;
        const status = error.response?.status;
        const uncertain = !status || status >= 500;
        if (uncertain || error.response?.data?.code === "STALE_INVENTORY") setVariantBlocked(true);
        setVariantNotice({ area, tone: "error", text: uncertain
          ? "The change could not be confirmed. Reload the saved product and compare it with your draft before trying again."
          : error.response?.data?.message || "The server rejected the change. Your draft is still available." });
        return false;
      }
      if (!current()) return false;
      if (draftKey === "inventory-matrix") navigationInventoryDraft = null;
      onConfirmed?.();
      setVariantDrafts(previous => {
        const next = { ...previous };
        delete next[draftKey];
        return next;
      });
      try {
        const text = { "Save inventory": "Inventory saved.", "Save size guide": "Size guide saved." }[label] ?? label + " confirmed.";
        if (await readSavedProduct(session)) setVariantNotice({ area, text });
      } catch {
        if (current()) {
          setVariantBlocked(true);
          setVariantNotice({ area, tone: "warning", text: "Change saved. Reload the saved product to see the updated values." });
        }
      }
      return true;
    } finally {
      submitLock.current = false;
      if (current()) setStage("");
    }
  }

  async function reloadSavedVariants() {
    if (submitLock.current) return;
    submitLock.current = true;
    const session = getSessionGeneration();
    setStage("Reloading variants…");
    try {
      if (await readSavedProduct(session)) {
        setVariantBlocked(false);
        setVariantNotice({ text: "Saved variants reloaded. Review the current values before submitting any draft." });
      }
    } catch {
      if (mounted.current && getSessionGeneration() === session) {
        setVariantNotice({ tone: "error", text: "Saved variants are still unavailable. Try reloading again." });
      }
    } finally {
      submitLock.current = false;
      if (mounted.current && getSessionGeneration() === session) setStage("");
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitLock.current || saveDisabled) return;
    setSaveError("");

    const existing = new Map(legacySizes.map(variant => [variant.size, variant]));
    const sizeChanges = !staff && editing && !variantSupported ? PRODUCT_FORM_SIZES.filter(size =>
      Number(sizeStocks[size]) !== (existing.get(size)?.stock ?? 0)) : [];
    const name = values.name.trim();
    const description = values.description.trim();
    const price = Number(values.price);
    const discountPercent = values.discountPercent === "" ? null : Number(values.discountPercent);
    const errors = {};
    if (name.length < 2) errors.name = FIELD_MESSAGES.name;
    if (description.length < 5) errors.description = FIELD_MESSAGES.description;
    if (!Number.isSafeInteger(price) || price <= 0) errors.price = FIELD_MESSAGES.price;
    if (discountPercent !== null &&
        (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100)) {
      errors.discountPercent = "Enter a discount from 0 to 100.";
    }
    if (!loaded.categories.some((category) => String(category.id) === String(values.categoryId))) {
      errors.categoryId = FIELD_MESSAGES.categoryId;
    }
    for (const size of sizeChanges) {
      const stock = Number(sizeStocks[size]);
      if (!Number.isSafeInteger(stock) || stock < 0 || stock > MAX_STOCK) {
        errors[size] = "Enter a nonnegative whole number.";
      }
    }
    if (sizeChanges.length && (!Number.isSafeInteger(stockTotal + otherStock) || stockTotal + otherStock > MAX_STOCK)) {
      errors.stock = FIELD_MESSAGES.stock;
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setSaveError("Check the highlighted fields and try again.");
      return;
    }

    if (sizeChanges.length && savedStockMismatch && !window.confirm(
      `Saved product stock is ${product.stock}. The existing size save will update it to ${stockTotal + otherStock}. Continue?`,
    )) return;

    submitLock.current = true;
    const session = getSessionGeneration();
    const canContinue = () => mounted.current && getSessionGeneration() === session;
    let activeStage = "Uploading photographs…";
    let savedProductId = null;
    try {
      let imageUrls = [];
      if (imageFiles.length) {
        setStage(activeStage);
        if (uploadedImages.current?.files === imageFiles) {
          imageUrls = uploadedImages.current.urls;
        } else {
          const upload = await uploadApi.uploadMultipleImages({ folder: "products", files: imageFiles });
          if (!upload?.success || upload.imageUrls?.length !== imageFiles.length ||
              !upload.imageUrls.every((url) => typeof url === "string" && url)) {
            throw new Error("Incomplete upload response");
          }
          imageUrls = upload.imageUrls;
          uploadedImages.current = { files: imageFiles, urls: imageUrls };
        }
      }

      if (!canContinue()) return;
      activeStage = "Saving product…";
      setStage(activeStage);
      const payload = {
        name,
        description,
        price,
        discountPercent,
        ...(!editing && { stock: 0 }),
        categoryId: Number(values.categoryId),
        brand: values.brand.trim() || null,
        gender: values.gender,
        isFeatured: values.isFeatured,
        images: [...values.imageUrls, ...imageUrls],
      };

      productWriteStarted.current = true;
      const response = editing
        ? await productApi.updateProduct(id, payload)
        : await productApi.createProduct(payload);
      savedProductId = response?.product?.id;
      if (!response?.success || !savedProductId) throw new Error("Incomplete product response");
      if (!canContinue()) return;
      setValues(current => ({ ...current, imageUrls: response.product.images?.map(image => image.imageUrl) ?? payload.images }));
      setImageFiles([]);
      uploadedImages.current = null;

      activeStage = "Saving size stock…";
      setStage(activeStage);
      for (const size of sizeChanges) {
        if (!canContinue()) return;
        const stock = Number(sizeStocks[size] || 0);
        const variant = existing.get(size);
        if (variant) {
          const result = await productSizeApi.updateProductSize(variant.id, stock);
          if (!result?.success) throw new Error("Unconfirmed size stock");
        } else {
          const result = await productSizeApi.addProductSizes(savedProductId, [{ size, stock }]);
          if (!result?.success || result.skipped?.includes(size)) throw new Error("Unconfirmed size creation");
        }
      }

      if (canContinue()) {
        toast.success(editing ? "Product updated." : "Product created.");
        if (!editing) navigate(`${productsPath}/edit/${savedProductId}#nx-editor-variants`);
        else {
          try {
            await readSavedProduct(session);
          } catch {
            if (canContinue()) {
              setVariantBlocked(true);
              setVariantNotice({ tone: "warning", text: "The product save was confirmed. Reload saved variants before making further changes." });
            }
          }
        }
      }
    } catch (error) {
      if (!canContinue()) return;
      const status = error.response?.status;
      const uncertain = !status || status >= 500;
      if (savedProductId) {
        setPartialProductId(savedProductId);
        setSaveError("Product details were saved. Some size changes may be incomplete. Review saved stock before submitting your draft again.");
      } else if (activeStage === "Uploading photographs…") {
        if (uncertain) setUncertainUpload(imageFiles);
        setSaveError(uncertain
          ? "The upload could not be confirmed. Clear or replace this selection before saving."
          : "Could not upload the photographs. Check that they are valid JPEG, PNG or WebP files within the size limits.");
      } else if (uncertain) {
        if (editing) setPartialProductId(id);
        else setUncertainCreate(true);
        setSaveError(editing
          ? "The product save could not be confirmed. Review the saved product before submitting your draft again."
          : "The product save could not be confirmed. Check Products for the new record before attempting another creation.");
      } else {
        const serverFields = error.response?.data?.errors;
        const knownErrors = Object.fromEntries(Object.keys(FIELD_MESSAGES)
          .filter((key) => serverFields?.[key])
          .map((key) => [key === "discountPrice" ? "discountPercent" : key, FIELD_MESSAGES[key]]));
        setFieldErrors(knownErrors);
        if (Object.keys(knownErrors).length) {
          setSaveError("Check the highlighted fields and try again.");
        } else if (error.response?.status === 422) {
          setSaveError("Check the price and discount. The sale price must be a positive whole-VND amount below the regular price.");
        } else {
          setSaveError(editing
            ? "Could not update the product. Your changes are still here."
            : "Could not confirm that the product was created. Check Products before trying again.");
        }
      }
    } finally {
      productWriteStarted.current = false;
      submitLock.current = false;
      setStage("");
    }
  }

  async function reopenProduct() {
    if (submitLock.current) return;
    if (String(partialProductId) !== id) {
      reauthenticationDraft = {
        accountId, id: String(partialProductId), values, sizeStocks, imageFiles,
        uploadedImages: uploadedImages.current, variantDrafts, reviewSave: true,
      };
      navigate(`${productsPath}/edit/${partialProductId}`);
      return;
    }
    submitLock.current = true;
    const session = getSessionGeneration();
    const current = () => mounted.current && getSessionGeneration() === session;
    setStage("Reviewing saved product…");
    try {
      const { product: saved } = await productApi.getManagedProduct(id);
      if (!current()) return;
      if (String(saved?.id) !== id) throw new Error("Unexpected product response");
      setLoaded(previous => ({ ...previous, product: saved }));
      const confirmed = uploadedImages.current?.urls;
      const savedUrls = saved.images?.map(image => image.imageUrl) ?? [];
      if (confirmed?.length && confirmed.every(url => savedUrls.includes(url))) {
        setValues(previous => ({ ...previous, imageUrls: [...previous.imageUrls, ...confirmed] }));
        setImageFiles([]);
        uploadedImages.current = null;
      }
      setPartialProductId(null);
      setSaveError("Saved product reloaded. Your draft is still here. Compare it with the saved values before submitting again.");
    } catch {
      if (current()) setSaveError("The saved product could not be read. Review it again before retrying a save.");
    } finally {
      submitLock.current = false;
      if (current()) setStage("");
    }
  }

  return (
    <div className="nx-product-editor">
      <header className="nx-editor-header">
        <div>
          <Link className="nx-admin-button nx-editor-back" to={productsPath} onClick={confirmLeave}>
            <FiArrowLeft aria-hidden="true" /> Back to Products
          </Link>
          <h1 className="nx-admin-page-title">{editing ? "Edit Product" : "Add Product"}</h1>
          {product && <p>{product.name}</p>}
        </div>
        {ready && (
          <div className="nx-editor-desktop-save">
            <SaveButton editing={editing} stage={stage} disabled={saveDisabled} />
          </div>
        )}
      </header>

      {loading ? (
        <div className="nx-admin-panel nx-editor-load-state" role="status">
          {editing ? "Loading product…" : "Loading categories…"}
        </div>
      ) : !ready ? (
        <div className="nx-admin-panel nx-editor-load-state">
          <div role="alert">{loaded.errors.map((error) => <p key={error}>{error}</p>)}</div>
          <button type="button" className="nx-admin-button nx-editor-secondary"
            onClick={() => setRevision((value) => value + 1)}>Retry</button>
        </div>
      ) : (
        <>
          {!loaded.categories.length && (
            <p className="nx-editor-feedback" data-tone="error" role="alert">
              No categories are available. A category is required before saving a product.
            </p>
          )}
          {saveError && (
            <div className="nx-editor-feedback" data-tone="error" ref={feedback} tabIndex={-1}>
              <p role="alert">{saveError}</p>
              {partialProductId && (
                <button type="button" className="nx-admin-button nx-editor-secondary" disabled={Boolean(stage)} onClick={reopenProduct}>
                  Review saved product
                </button>
              )}
            </div>
          )}
          {stage && <p className="nx-editor-feedback" role="status">{stage}</p>}
          <ProductForm
            formId={FORM_ID}
            values={values}
            setValues={setValues}
            sizeStocks={sizeStocks}
            setSizeStocks={setSizeStocks}
            product={product}
            otherSizes={otherSizes}
            variantSupported={variantSupported}
            stockReadOnly={staff}
            inventoryAccess={inventoryAccess}
            photoControls={{
              blocked: variantBlocked,
              notice: variantNotice?.area === "media" ? variantNotice : null,
              assign: (imageId, colorId) => void runVariant("Photo color", () =>
                productApi.assignImageColor(product.id, imageId, colorId), "photo-" + imageId),
            }}
            stockTotal={stockTotal}
            savedStockMismatch={savedStockMismatch}
            categories={loaded.categories}
            imageFiles={imageFiles}
            setImageFiles={setImageFiles}
            disabled={Boolean(stage) || Boolean(partialProductId)}
            fieldErrors={fieldErrors}
            onSubmit={handleSubmit}
          />
          {variantSupported && <ProductVariants manageMatrix={!staff} context={{ product, drafts: variantDrafts, setDraft: setVariantDraft, run: runVariant, removeColor }}
            disabled={Boolean(stage || partialProductId)} notice={!variantNotice?.area || variantNotice.area === "inventory" ? variantNotice : null} blocked={variantBlocked}
            refresh={reloadSavedVariants} mismatch={savedStockMismatch} />}
          <SizeGuideEditor product={product} drafts={variantDrafts} setDraft={setVariantDraft} run={runVariant}
            notice={variantNotice?.area === "size-guide" ? variantNotice : null}
            disabled={Boolean(stage || partialProductId)} blocked={variantBlocked} refresh={reloadSavedVariants} />
          {editing && !variantSupported && hash === "#nx-editor-variants" &&
            <p className="nx-editor-muted" role="status">Color management is unavailable on the current backend.</p>}
          <div className="nx-editor-footer">
            <Link className="nx-admin-button nx-editor-secondary" to={productsPath} onClick={confirmLeave}>Back to Products</Link>
            <div className="nx-editor-mobile-save">
              <SaveButton editing={editing} stage={stage} disabled={saveDisabled} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function ProductFormPage({ workspace = "admin", inventoryAccess = true }) {
  const { id } = useParams();
  const { user } = useAuth();
  return <ProductEditor key={`${user.id}:${id ?? "new-product"}`} id={id} accountId={user.id} workspace={workspace} inventoryAccess={inventoryAccess} />;
}
