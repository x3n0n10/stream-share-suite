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
// iOS cold-starts home screen apps with a viewport a status bar short, so bottom: 0 bars
// float too high until the user overscrolls. Anchor them to the screen height instead.
if (standalone) {
  const setAppHeight = () => {
    const portrait = window.matchMedia("(orientation: portrait)").matches;
    const h = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
    // Only trust the screen when it is the app's window give or take the status bar (not iPad split view).
    const fits = h >= window.innerHeight && h - window.innerHeight <= 80;
    document.documentElement.style.setProperty("--app-h", fits ? `${h}px` : "100lvh");
  };
  setAppHeight();
  window.addEventListener("resize", setAppHeight);
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Suspense fallback={null}>
      <RouterProvider router={router} />
    </Suspense>
  </React.StrictMode>
);
