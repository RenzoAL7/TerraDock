import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/manrope";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@xyflow/react/dist/style.css";
import "../../src/app/styles.css";
import "../../src/demo/styles.css";
import { applyTheme } from "../../src/app/theme";
import { ErrorBoundary } from "../../src/components/ErrorBoundary";
import { DemoPage } from "../../src/demo/DemoPage";

applyTheme();
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <DemoPage />
    </ErrorBoundary>
  </React.StrictMode>,
);
