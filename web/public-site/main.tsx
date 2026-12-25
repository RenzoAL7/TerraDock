import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "../src/landing/theme.css";
import "../src/landing/styles.css";
import { LandingPage } from "../src/landing/LandingPage";
import { applySiteTheme } from "../src/landing/siteTheme";
import { pageLanguage } from "../src/landing/text";

applySiteTheme();
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <LandingPage language={pageLanguage()} />
  </React.StrictMode>,
);
