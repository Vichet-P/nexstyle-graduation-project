import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { searchByImage } from "../api/visualSearchApi";
import { getSessionGeneration } from "../api/axiosClient";
import { useAuth } from "../hooks";
import { VisualSearchContext } from "./VisualSearchContext";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const allowedExtensions = /\.(jpe?g|png|webp)$/i;

function describeSearchFailure(error) {
  const { status, data } = error.response || {};
  const message = typeof data?.message === "string" ? data.message : "";
  if (status === 413 || data?.code === "INVALID_IMAGE_SIZE") {
    return { title: "Photograph is too large", message: "Choose a JPEG, PNG, or WebP up to 5 MB and 16 megapixels." };
  }
  if (data?.code === "INVALID_IMAGE_TYPE") {
    return { title: "Photograph could not be processed", message: "Choose a valid, still JPEG, PNG, or WebP within the upload limits." };
  }
  if (status === 503 || data?.code === "VISUAL_SEARCH_UNAVAILABLE") {
    return {
      title: "Image search is temporarily unavailable",
      message: message || "Please try again shortly or browse the catalog.",
    };
  }
  if (status === 408 || error.code === "ECONNABORTED") {
    return { title: "Image search timed out", message: "Try this photograph again or choose a different image." };
  }
  return {
    title: "Image search could not finish",
    message: message || "Check your connection and try again, or browse products by name.",
  };
}

// One memory-only search snapshot for the current authenticated account or guest session.
function SearchSession({ children, owner }) {
  const [scope, setScope] = useState(owner);
  const [image, setImage] = useState(null);
  const [results, setResults] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);
  const request = useRef(null);
  const previewUrl = useRef("");
  const scrollPosition = useRef(null);

  const releaseImage = useCallback(() => {
    const previousRequest = request.current;
    request.current = null;
    previousRequest?.abort();
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = "";
  }, []);
  // Reset only the visual-search snapshot when the account changes. Keep other
  // route components and their transient state mounted.
  if (scope !== owner) {
    setScope(owner);
    setImage(null);
    setResults(null);
    setFeedback(null);
    setBusy(false);
  }
  useLayoutEffect(() => () => {
    releaseImage();
    scrollPosition.current = null;
  }, [owner, releaseImage]);

  function choose(next, rejection) {
    releaseImage();
    setBusy(false);
    setResults(null);
    setFeedback(null);
    setImage(null);
    scrollPosition.current = null;

    if (rejection) {
      setFeedback(rejection);
      return;
    }
    if (!next) return;
    if (!allowedExtensions.test(next.name)) {
      setFeedback({ title: "Unsupported image format", message: "Choose a JPEG, PNG, or WebP photograph." });
      return;
    }
    if (next.size > MAX_IMAGE_BYTES) {
      setFeedback({ title: "Photograph is too large", message: "Choose a file up to 5 MB." });
      return;
    }
    if (!next.size) {
      setFeedback({ title: "Photograph is empty", message: "Choose a different image file." });
      return;
    }

    const url = URL.createObjectURL(next);
    previewUrl.current = url;
    setImage({ file: next, url, ready: false });
  }

  async function search() {
    if (!image?.ready || image.url !== previewUrl.current || request.current) return;

    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setFeedback(null);
    setResults(null);
    try {
      const data = await searchByImage(image.file, controller.signal);
      if (request.current !== controller) return;
      if (!Array.isArray(data?.products)) throw new Error("Invalid visual search response");
      setResults(data);
    } catch (error) {
      if (request.current === controller && !controller.signal.aborted) setFeedback(describeSearchFailure(error));
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }


  function markReady(url) {
    if (previewUrl.current === url) {
      setImage(current => current?.url === url ? { ...current, ready: true } : current);
    }
  }

  function imageFailed(url) {
    if (previewUrl.current === url) {
      choose(null, {
        title: "Photograph could not be opened",
        message: "The image could not be decoded. Choose another photograph.",
      });
    }
  }

  const readScroll = useCallback(() => scrollPosition.current, []);
  const rememberScroll = useCallback(value => { scrollPosition.current = value; }, []);

  return <VisualSearchContext.Provider value={{
    image, results, feedback, busy, choose, search, markReady, imageFailed, readScroll, rememberScroll,
  }}>{children}</VisualSearchContext.Provider>;
}

export function VisualSearchProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const owner = isAuthenticated && user ? user.role + ":" + user.id : "guest";
  return <SearchSession owner={owner + ":" + getSessionGeneration()}>{children}</SearchSession>;
}
