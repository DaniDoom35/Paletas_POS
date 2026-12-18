import { record } from "../services/log";
import { prefs, demo } from "../mode";
import React, { createContext, useContext, useState } from "react";
import { loginPin, db } from "../db";
const Auth = createContext(null);
export const useAuth = () => useContext(Auth);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
      try {
        return JSON.parse(prefs.getItem("paletas-user"));
      } catch {
        return null;
      }
    }),
    [error, setError] = useState("");
  React.useEffect(() => {
    function changed(e) {
      if (e.key === null || e.key === (demo ? "demo:" : "") + "paletas-user")
        setUser(null);
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  async function login(pin) {
    const found = await loginPin(pin);
    if (!found) {
      record("Acceso rechazado", "", "", "Sistema");
      setError("PIN incorrecto");
      return false;
    }
    found.sessionId = crypto.randomUUID();
    record("Inicio de sesión", "", found.branchId, found.id);
    setUser(found);
    prefs.setItem("paletas-user", JSON.stringify(found));
    setError("");
    return true;
  }
  function logout() {
    record("Fin de sesión");
    setUser(null);
    prefs.removeItem("paletas-user");
  }
  return (
    <Auth.Provider value={{ user, login, logout, error }}>
      {children}
    </Auth.Provider>
  );
}
