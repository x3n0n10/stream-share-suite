import React, { Suspense } from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import "./lib/i18n.js";
import { routes } from "./routes.jsx";
import { installNavDirection } from "./lib/transitions.js";
import "./index.css";

const router = createBrowserRouter(routes);
installNavDirection(router, document.documentElement);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Suspense fallback={null}>
      <RouterProvider router={router} />
    </Suspense>
  </React.StrictMode>
);
