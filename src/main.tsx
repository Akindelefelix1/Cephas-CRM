import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import AuthApp from "./AuthApp";
import "./styles.css";

const publicForm = window.location.pathname.match(/^\/forms\/([^/]+)\/?$/);
const publicFormSlug = publicForm?.[1];
let decodedPublicFormSlug = publicFormSlug;
if (publicFormSlug) {
  try {
    decodedPublicFormSlug = decodeURIComponent(publicFormSlug);
  } catch {
    decodedPublicFormSlug = publicFormSlug;
  }
}
const PublicLeadFormPage = lazy(() =>
  import("./pages/LeadFormsPage").then((module) => ({
    default: module.PublicLeadFormPage,
  })),
);
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {publicForm ? (
      <Suspense
        fallback={<main className="public-form-shell">Loading form</main>}
      >
        <PublicLeadFormPage slug={decodedPublicFormSlug!} />
      </Suspense>
    ) : (
      <AuthApp />
    )}
  </React.StrictMode>,
);
