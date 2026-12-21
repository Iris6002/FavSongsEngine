import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";
import { TourPopoverApp } from "./widget/TourPopoverApp";
import { WidgetApp } from "./widget/WidgetApp";

const mode = new URLSearchParams(window.location.search).get("mode");
const isOverlay = mode === "widget" || mode === "tour";

if (isOverlay) {
  document.documentElement.style.background = "transparent";
  document.body.style.background = "transparent";
  document.body.style.overflow = "hidden";
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {mode === "widget" ? <WidgetApp /> : mode === "tour" ? <TourPopoverApp /> : <App />}
  </StrictMode>
);
