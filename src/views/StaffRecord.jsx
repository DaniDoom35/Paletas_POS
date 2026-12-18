import React, { useRef, useState } from "react";
import { db } from "../db";
import { fault } from "../services/log";
import { shiftLabel } from "../services/drawer";
import Tickets from "./Tickets";
import { loadSales } from "../services/loadSales";
export default function StaffRecord({ actor, u, load, bs }) {
  const dialog = useRef(),
    [mode, M] = useState(""),
    [error, E] = useState(""),
    [rows, R] = useState([]),
    [sales, S] = useState([]),
    [filter, F] = useState("Tickets");
  async function open(action) {
    M(action);
    E("");
    F("Tickets");
    dialog.current.showModal();
    if (action !== "Historial") return;
    const allowed = (x) =>
      actor.role === "owner" || actor.branchId === x.branchId;
    try {
      await loadSales(
        (list) =>
          S(
            list
              .filter((x) => x.userId === u.id && allowed(x))
              .sort((a, b) => b.date.localeCompare(a.date)),
          ),
        () => {},
      );
      const rows = [];
      for (const t of (
        await db.shifts.where("userId").equals(u.id).toArray()
      ).filter(allowed)) {
        rows.push([
          t.startedAt,
          "Cortes",
          "Apertura · " + shiftLabel(t) + " · $" + t.openingCash,
        ]);
        for (const m of t.moves || [])
          rows.push([
            m.date,
            "Cortes",
            (m.type || "Movimiento") + " · " + m.reason + " · $" + m.amount,
          ]);
        if (t.endedAt)
          rows.push([
            t.endedAt,
            "Cortes",
            "Cierre · " +
              shiftLabel(t) +
              " · Contado $" +
              t.countedCash +
              " · Diferencia $" +
              t.difference,
          ]);
      }
      for (const m of (await db.inventoryMovements.toArray()).filter(
        (x) => x.userId === u.id && allowed(x),
      ))
        rows.push([
          m.createdAt,
          "Inventario",
          [m.name, m.flavor, m.reason, m.delta + " uds."]
            .filter(Boolean)
            .join(" · "),
        ]);
      for (const a of (await db.auditLogs.toArray()).filter(
        (x) => (x.actorId === u.id || x.entityId === u.id) && allowed(x),
      ))
        rows.push([
          a.createdAt,
          "Actividad",
          a.action + " · " + (a.note || a.afterData?.name || ""),
        ]);
      R(rows.sort((a, b) => b[0].localeCompare(a[0])));
    } catch (err) {
      fault("Historial de usuario", err);
      E("No se pudo consultar el historial completo.");
    }
  }
  async function archive(e) {
    e.preventDefault();
    const reason = e.target.elements.reason.value.trim();
    if (!reason) return E("Indica el motivo de la baja.");
    try {
      await db.transaction(
        "rw",
        db.users,
        db.shifts,
        db.auditLogs,
        async () => {
          const owner = await db.users.get(actor.id),
            target = await db.users.get(u.id);
          if (
            !owner?.active ||
            owner.role !== "owner" ||
            actor.id === u.id ||
            target.deletedAt
          )
            throw Error("Baja no autorizada");
          if (
            await db.shifts
              .where("userId")
              .equals(u.id)
              .filter((t) => t.status === "open")
              .count()
          )
            throw Error("Cierra su turno antes de eliminar el usuario.");
          const date = new Date().toISOString();
          await db.users.update(u.id, {
            active: false,
            deletedAt: date,
            deletedBy: actor.id,
            deleteReason: reason,
          });
          await db.auditLogs.add({
            id: crypto.randomUUID(),
            action: "Usuario eliminado",
            actorId: actor.id,
            branchId: target.branchId,
            entityId: u.id,
            note: target.name + " · " + reason,
            createdAt: date,
          });
        },
      );
      dialog.current.close();
      load();
    } catch (err) {
      fault("Baja de usuario", err);
      E(err.message);
    }
  }
  return (
    <>
      <button onClick={() => open("Historial")}>Historial</button>
      {actor.role === "owner" && actor.id !== u.id && !u.deletedAt && (
        <button className="dangerStaff" onClick={() => open("Eliminar")}>
          Eliminar
        </button>
      )}
      <dialog className="saleDialog staffRecord" ref={dialog}>
        <div className="saleTitle">
          <b>
            {mode} · {u.name}
          </b>
          <button onClick={() => dialog.current.close()}>Cerrar</button>
        </div>
        <div className="receiptBody">
          {mode === "Eliminar" ? (
            <form className="correction" onSubmit={archive}>
              Se bloqueará el acceso y se conservará el historial.
              <label>
                Motivo de baja
                <input name="reason" required maxLength={300} />
              </label>
              <button className="redBtn">Confirmar baja</button>
            </form>
          ) : (
            <>
              {u.deletedAt && (
                <p>
                  Baja · {new Date(u.deletedAt).toLocaleString("es-MX")} ·{" "}
                  {u.deleteReason}
                </p>
              )}
              <div className="storeTabs">
                {["Tickets", "Cortes", "Inventario", "Actividad"].map((n) => (
                  <button
                    key={n}
                    aria-pressed={filter === n}
                    onClick={() => F(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
              {filter === "Tickets" ? (
                <Tickets
                  sales={sales}
                  stores={new Map(bs.map((b) => [b.id, b.name]))}
                />
              ) : rows.some((x) => x[1] === filter) ? (
                rows
                  .filter((x) => x[1] === filter)
                  .map(([date, , text], i) => (
                    <p key={i}>
                      {new Date(date).toLocaleString("es-MX")} · {text}
                    </p>
                  ))
              ) : (
                <p>Sin registros locales.</p>
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      </dialog>
    </>
  );
}
