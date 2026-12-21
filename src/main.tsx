import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./index.css";
import { WidgetApp } from "./widget/WidgetApp";

const isWidget = new URLSearchParams(window.location.search).get("mode") === "widget";

if (isWidget) {
  document.documentElement.style.background = "transparent";
  document.body.style.background = "transparent";
  document.body.style.overflow = "hidden";
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>{isWidget ? <WidgetApp /> : <App />}</StrictMode>
);
