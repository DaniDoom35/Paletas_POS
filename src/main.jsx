import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./style.css";
import "./touch.css";
import "./fresh.css";
import "./review.css";
import { examples } from "./demo";
import { ensureSeed } from "./db";
import { AuthProvider } from "./context/AuthContext";
ensureSeed()
  .then(examples)
  .then(() =>
    createRoot(document.getElementById("root")).render(
      <AuthProvider>
        <App />
      </AuthProvider>,
    ),
  );
if (import.meta.env.PROD && navigator.serviceWorker) {
  const sw = navigator.serviceWorker;
  let installed = !!sw.controller;
  sw.addEventListener("controllerchange", () => {
    if (!installed) {
      installed = true;
      return;
    }
    if (document.querySelector(".updatePos")) return;
    const btn = document.createElement("button");
    btn.className = "updatePos";
    btn.textContent = "Versión nueva · Actualizar al terminar";
    btn.onclick = () => {
      if (document.querySelector(".basket .entry,dialog[open]")) {
        btn.textContent =
          "Termina el ticket y cierra las ventanas antes de actualizar";
        return;
      }
      location.reload();
    };
    document.body.append(btn);
  });
  sw.ready.then((reg) => {
    window.addEventListener("focus", () => reg.update().catch(() => {}));
  });
}
