import { record } from "../services/log";
import { prefs, demo } from "../mode";
import React, { createContext, useContext, useState } from "react";
import { loginPin, db } from "../db";
const Auth = createContext(null);
export const useAuth = () => useContext(Auth);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const lock = React.useRef(false);
  React.useEffect(() => {
    if (demo) {
      const v = JSON.parse(prefs.getItem("paletas-user") || "null");
      if (v?.id === "user-owner" && !v.sessionId) {
        const { pinHash, ...safe } = v;
        safe.sessionId = crypto.randomUUID();
        prefs.setItem("paletas-user", JSON.stringify(safe));
        setUser(safe);
      }
    }
  }, []);
  React.useEffect(() => {
    function changed(e) {
      if (e.key === null || e.key === (demo ? "demo:" : "") + "paletas-user")
        setUser(null);
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  async function login(pin, branch) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    try {
      const found = await loginPin(pin, { branch });
      if (!found) {
        setError("PIN no válido para esta caja.");
        return false;
      }
      found.sessionId = crypto.randomUUID();
      await record(
        branch ? "Cambio de cajero" : "Inicio de sesión",
        branch ? user.name + " → " + found.name : "",
        found.branchId || branch,
        found.id,
      );
      prefs.setItem("paletas-user", JSON.stringify(found));
      setUser(found);
      setError("");
      return found;
    } catch (e) {
      setError(
        e.message.startsWith("Espera")
          ? e.message
          : "No se pudo comprobar el acceso.",
      );
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function logout() {
    setError("");
    record("Fin de sesión");
    setUser(null);
    prefs.removeItem("paletas-user");
  }
  return (
    <Auth.Provider value={{ user, login, logout, error, busy }}>
      {children}
    </Auth.Provider>
  );
}
