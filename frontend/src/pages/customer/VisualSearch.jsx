import { useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { FiArrowRight, FiChevronRight, FiImage, FiLoader, FiSearch, FiUpload, FiX } from "react-icons/fi";

import ProductCard from "../../components/product/ProductCard";
import { useVisualSearch } from "../../context/VisualSearchContext";

function SimilarStyles({ results }) {
  const { products, metadata } = results;
  const count = products.length;
  const hasScores = products.some(product => Number.isFinite(product.similarity));
  let emptyTitle = "No matching products";
  let emptyMessage = "Try a different photograph or explore the catalog.";
  if (metadata?.indexedImages === 0) {
    emptyTitle = "No catalog photographs are ready for image search";
    emptyMessage = "You can still look for styles by name in the catalog.";
  } else if (metadata?.eligibleImages === 0) {
    emptyTitle = "No indexed products are currently available";
    emptyMessage = "Browse the catalog to see what is in stock.";
  }

  return (
    <section className="sf-visual-results" aria-labelledby="visual-results-heading">
      <header>
        <h2 id="visual-results-heading">Similar Styles</h2>
        <p className="sf-visual-count" role="status">{count} {count === 1 ? "result" : "results"}</p>
      </header>
      {count > 0 ? (
        <>
          <p className="sf-visual-score-note">
            {hasScores ? "Cosine similarity compares image features. Higher scores indicate closer visual matches." : "Closest visual matches first."}
          </p>
          <p className="sf-visual-score-note">Results reflect the last image search. Product prices and availability may change.</p>
          <ol className="sf-visual-grid">
            {products.map(product => (
              <li key={product.id}>
                <ProductCard product={product} />
                {Number.isFinite(product.similarity) && <p className="sf-visual-score">Cosine similarity {product.similarity.toFixed(3)}</p>}
              </li>
            ))}
          </ol>
        </>
      ) : (
        <div className="sf-visual-empty">
          <h3>{emptyTitle}</h3>
          <p>{emptyMessage}</p>
          <Link to="/products" className="sf-text-link">Browse all products<FiArrowRight aria-hidden="true" /></Link>
        </div>
      )}
    </section>
  );
}

export default function VisualSearch() {
  const { image, results, feedback, busy, choose: selectImage, search: runSearch,
    markReady, imageFailed, readScroll, rememberScroll } = useVisualSearch();
  const [dragging, setDragging] = useState(false);
  const input = useRef(null);
  const picker = useRef(null);
  const { key } = useLocation();

  useLayoutEffect(() => {
    const previous = readScroll();
    const restore = () => {
      if (previous !== null) window.scrollTo({ top: previous, behavior: "instant" });
    };
    // Restore after the result grid has committed and again after native history
    // restoration. Product cards reserve their image dimensions in CSS.
    restore();
    let frame = requestAnimationFrame(() => {
      restore();
      frame = requestAnimationFrame(restore);
    });
    const save = () => {
      if (window.location.pathname.replace(/\/+$/, "") === "/visual-search") {
        rememberScroll(window.scrollY);
      }
    };
    window.addEventListener("scroll", save, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", save);
    };
  }, [key, readScroll, rememberScroll]);

  function choose(next, rejection) {
    if (input.current) input.current.value = "";
    selectImage(next, rejection);
  }

  function onDrop(event) {
    event.preventDefault();
    setDragging(false);
    const { files } = event.dataTransfer;
    if (files.length === 1) choose(files[0]);
    if (files.length > 1) {
      choose(null, { title: "Choose one photograph", message: "Image search accepts one image at a time." });
    }
  }

  function search(event) {
    event.preventDefault();
    void runSearch();
  }

  return (
    <div className="sf-visual-page" onClickCapture={event => {
      if (event.target.closest('a[href^="/products/"]')) rememberScroll(window.scrollY);
    }}>
      <div className="sf-container">
        <nav aria-label="Breadcrumb" className="sf-listing-breadcrumb">
          <Link to="/">Home</Link><FiChevronRight size={12} aria-hidden="true" /><span aria-current="page">Image Search</span>
        </nav>
        <header className="sf-visual-heading">
          <h1>Find your style by image</h1>
          <p>Upload a clothing photograph to discover visually similar products in the NexStyle catalog.</p>
        </header>

        <div className="sf-visual-layout">
          <form onSubmit={search} className="sf-visual-form" aria-labelledby="visual-upload-heading">
            <div className={`sf-visual-drop${image ? " has-image" : ""}${dragging ? " is-dragging" : ""}`}
              onDragOver={event => {
                event.preventDefault();
                if (Array.from(event.dataTransfer.types).includes("Files")) setDragging(true);
              }}
              onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
              onDrop={onDrop}>
              {image ? (
                <div className="sf-visual-preview">
                  <img key={image.url} src={image.url} alt="Selected clothing photograph"
                    onLoad={() => markReady(image.url)}
                    onError={() => imageFailed(image.url)} />
                </div>
              ) : (
                <span className="sf-visual-upload-icon"><FiImage aria-hidden="true" /></span>
              )}

              <div className="sf-visual-file">
                <h2 id="visual-upload-heading">{image ? "Selected photograph" : "Upload a clothing photograph"}</h2>
                {image ? <p className="sf-visual-filename" title={image.file.name}>{image.file.name}</p> :
                  <p>Choose a file or drop it here. A photo of the garment alone works.</p>}

                <label className="sr-only" htmlFor="visual-image">Clothing photograph</label>
                <input type="file" id="visual-image" name="image" ref={input} className="sr-only" tabIndex={-1}
                  accept=".jpg,.jpeg,.png,.webp" aria-describedby="visual-image-limits"
                  onChange={event => { if (event.target.files[0]) choose(event.target.files[0]); }} />
                <div className="sf-visual-picker-actions">
                  <button type="button" ref={picker} className="sf-button sf-button--secondary" aria-controls="visual-image"
                    aria-describedby="visual-image-limits" onClick={() => input.current?.click()}>
                    <FiUpload aria-hidden="true" />{image ? "Replace Image" : "Choose Photograph"}
                  </button>
                  {image && <button type="button" className="sf-text-link" onClick={() => {
                    choose(null);
                    picker.current?.focus();
                  }}><FiX aria-hidden="true" />Remove Image</button>}
                </div>
                <p id="visual-image-limits" className="sf-visual-limits">JPEG, PNG, or WebP · Up to 5 MB and 16 megapixels.</p>
              </div>
            </div>

            {image && (
              <div className="sf-visual-submit">
                <button type="submit" className="sf-button" disabled={!image.ready || busy}>
                  <FiSearch aria-hidden="true" />{busy ? "Searching…" : "Find Similar Products"}
                </button>
              </div>
            )}
            {busy && (
              <div className="sf-visual-progress" role="status">
                <FiLoader aria-hidden="true" />
                <div>
                  <strong>Finding similar styles…</strong>
                  <p>The first search can take a few seconds while image search gets ready.</p>
                </div>
              </div>
            )}
            {feedback && (
              <div className="sf-visual-feedback" role="alert">
                <strong>{feedback.title}</strong>
                <p>{feedback.message}</p>
              </div>
            )}
          </form>

          {results && <SimilarStyles results={results} />}

          <section className="sf-visual-guide" aria-labelledby="visual-guide-heading">
            <h2 id="visual-guide-heading">How it works</h2>
            <ol>
              <li>Upload a clothing photograph.</li>
              <li>Discover visually similar products.</li>
              <li>Explore and shop the results.</li>
            </ol>
            <Link to="/products" className="sf-text-link">Continue with keyword search<FiArrowRight aria-hidden="true" /></Link>
          </section>
        </div>
      </div>
    </div>
  );
}
