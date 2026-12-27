import { useEffect, useMemo, useState } from "react";
import { Outlet, useLocation } from "react-router";
import Footer from "./Footer";
import Navbar from "./Navbar";
import { categoryApi } from "../../api/categoryApi";
import { homepageContentApi } from "../../api/homepageContentApi";
import "../../styles/storefront.css";

export default function CustomerLayout() {
  const { pathname } = useLocation();
  const [content, setContent] = useState({ contents: [], categories: [], loading: true, failed: false, categoriesFailed: false });
  useEffect(() => {
    let ignore = false;
    Promise.allSettled([homepageContentApi.getPublicContent(), categoryApi.getCategories()])
      .then(([homepage, categories]) => {
        if (ignore) return;
        const categoryList = categories.value?.categories ?? categories.value?.data;
        const categoriesFailed = categories.value?.success === false || !Array.isArray(categoryList);
        setContent({
          contents: homepage.status === "fulfilled" ? homepage.value.contents || homepage.value.data || [] : [],
          categories: categoriesFailed ? [] : categoryList,
          loading: false,
          failed: homepage.status === "rejected" || categoriesFailed,
          categoriesFailed,
        });
      });
    return () => { ignore = true; };
  }, [pathname]);
  // The public API owns publication/scheduling rules. Never request admin drafts.
  const announcement = useMemo(() => content.contents.filter(item => item.section === "SALE_BANNER")
    .sort((a, b) => Number(a.displayOrder || 0) - Number(b.displayOrder || 0))[0], [content.contents]);

  return (
    <div className="storefront flex min-h-screen min-w-0 flex-col bg-gray-50">
      <a href="#storefront-main" className="sf-skip-link">Skip to content</a>
      <Navbar announcement={announcement} categories={content.categories}
        categoriesLoading={content.loading} categoriesFailed={content.categoriesFailed} />
      <main id="storefront-main" tabIndex={-1} className="min-w-0 flex-1">
        <Outlet context={content} />
      </main>
      <Footer />
    </div>
  );
}
