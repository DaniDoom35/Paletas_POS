import {prefs,demo} from "../mode";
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
  async function login(pin) {
    const found = await loginPin(pin);
    if (!found) {
      setError("PIN incorrecto");
      return false;
    }
    found.sessionId = crypto.randomUUID();
    setUser(found);
    prefs.setItem("paletas-user", JSON.stringify(found));
    setError("");
    return true;
  }
  function logout() {
    setUser(null);
    prefs.removeItem("paletas-user");
  }
  return (
    <Auth.Provider value={{ user, login, logout, error }}>
      {children}
    </Auth.Provider>
  );
}
