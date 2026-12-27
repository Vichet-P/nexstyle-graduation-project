import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router";

import App from "./App.jsx";
import ToastHandler from "./components/common/ToastHandler.jsx";
import { AppProviders } from "./context/AppProviders.jsx";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppProviders>
        <App />
        <ToastHandler />
      </AppProviders>
    </BrowserRouter>
  </React.StrictMode>,
);
