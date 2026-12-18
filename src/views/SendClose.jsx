import { prefs, demo } from "../mode";
import React, { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { db } from "../db";
import { folio, shiftLabel, secured } from "../services/drawer";
import { Mail } from "lucide-react";
const mx = (n) =>
  Number(n || 0).toLocaleString("es-MX", {
    style: "currency",
    currency: "MXN",
  });
export default function SendClose({ s, closedBy }) {
  const { user: activeUser } = useAuth();
  const user = closedBy || activeUser;
  const [email, set] = useState(prefs.getItem("closeEmail") || ""),
    [status, S] = useState("");
  if (demo) return null;
  async function send(e) {
    e.preventDefault();
    const to = email.trim();
    const branch = (await db.branches.get(s.branchId))?.name || s.branchId;
    const subject =
      "Corte " +
      s.userName +
      " · " +
      shiftLabel(s) +
      " · " +
      branch +
      " · " +
      new Date(s.endedAt).toLocaleDateString("es-MX");
    const body = [
      subject,
      "Responsable: " + s.userName,
      "Apertura: " + new Date(s.startedAt).toLocaleString("es-MX"),
      "Cierre: " + new Date(s.endedAt).toLocaleString("es-MX"),
      "Tickets: " + s.count,
      "Fondo: " + mx(s.openingCash),
      "Efectivo: " + mx(s.cash),
      "Tarjeta: " + mx(s.card),
      "Transferencia: " + mx(s.transfer),
      ...(s.moves || []).map(
        (m) =>
          (m.amount < 0 ? "Salida · " : "Entrada · ") +
          new Date(m.date).toLocaleTimeString("es-MX") +
          " " +
          m.reason +
          " " +
          mx(m.amount),
      ),
      ...(s.tickets || []).map(
        (t) =>
          "#" +
          folio(t) +
          " " +
          new Date(t.date).toLocaleString("es-MX") +
          " " +
          t.paymentMethod +
          " " +
          mx(t.total),
      ),
      "En resguardo: " + mx(secured(s)),
      "Esperado en cajón: " + mx(s.expected),
      "Contado: " + mx(s.countedCash),
      "Diferencia: " + mx(s.difference),
      s.explanation || "",
      s.review?.note || "",
    ].join("\n");
    if (user.role === "owner") prefs.setItem("closeEmail", to);
    await db.auditLogs.add({
      id: crypto.randomUUID(),
      actorId: user.id,
      branchId: s.branchId,
      action: "Borrador de corte · " + s.userName + " · " + shiftLabel(s),
      entityId: s.id,
      createdAt: new Date().toISOString(),
    });
    S("Confirma el envío en tu aplicación de correo.");
    window.location.href =
      "mailto:" +
      encodeURIComponent(to).replace("%40", "@") +
      "?subject=" +
      encodeURIComponent(subject) +
      "&body=" +
      encodeURIComponent(body);
  }
  return (
    <form className="deskTools sendClose" onSubmit={send}>
      <label>
        Correo para cierres
        <input
          required
          type="email"
          placeholder="Destinatario"
          value={email}
          readOnly={user.role !== "owner" && !!prefs.closeEmail}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <button>
        <Mail size={18} />
        Preparar correo
      </button>
      <small>{status}</small>
    </form>
  );
}
