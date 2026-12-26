import React, { Suspense } from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import "./lib/i18n.js";
import { routes } from "./routes.jsx";
import { installNavDirection } from "./lib/transitions.js";
import "./index.css";

const router = createBrowserRouter(routes);
installNavDirection(router, document.documentElement);
// iOS home screen apps installed via the Apple meta tags report navigator.standalone,
// but WebKit only matches (display-mode: standalone) when a web manifest asks for it.
const standalone = navigator.standalone || window.matchMedia("(display-mode: standalone)").matches;
document.documentElement.classList.toggle("standalone", standalone);
// iOS cold-starts home screen apps with fixed bottom bars placed a status bar too high,
// and only re-lays them out on scroll. A 1px scroll nudge triggers that right away.
if (standalone) {
  const nudge = () => requestAnimationFrame(() => { window.scrollBy(0, 1); window.scrollBy(0, -1); });
  window.addEventListener("pageshow", nudge);
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Suspense fallback={null}>
      <RouterProvider router={router} />
    </Suspense>
  </React.StrictMode>
);
