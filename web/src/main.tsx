import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/manrope";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@xyflow/react/dist/style.css";
import "./app/styles.css";
import App from "./app/App";
import { applyTheme } from "./app/theme";
import { ErrorBoundary } from "./components/ErrorBoundary";

applyTheme();
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
