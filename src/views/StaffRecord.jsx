import React, { useRef, useState } from "react";
import { db } from "../db";
import { fault } from "../services/log";
import { shiftLabel } from "../services/drawer";
import EmployeeHistory, {
  historyDate,
  historyMoney,
  historyPageSize,
  HistoryPager,
} from "./EmployeeHistory";
import { loadSales } from "../services/loadSales";
export default function StaffRecord({ actor, u, load, bs }) {
  const dialog = useRef(),
    [mode, M] = useState(""),
    [error, E] = useState(""),
    [rows, R] = useState([]),
    [sales, S] = useState([]),
    [filter, F] = useState("Tickets");
  const request = useRef(0);
  const [loading, setLoading] = useState(false);
  const stores = new Map(bs.map((branch) => [branch.id, branch.name]));
  async function open(action) {
    const sequence = ++request.current;
    M(action);
    E("");
    F("Tickets");
    if (action === "Historial") {
      R([]);
      S([]);
      setLoading(true);
    }
    dialog.current.showModal();
    if (action !== "Historial") return;
    const allowed = (record) =>
      actor.role === "owner" || actor.branchId === record.branchId;
    try {
      const [shifts, moves, audit] = await Promise.all([
        db.shifts.where("userId").equals(u.id).filter(allowed).toArray(),
        db.inventoryMovements
          .filter((record) => record.userId === u.id && allowed(record))
          .toArray(),
        db.auditLogs
          .filter(
            (record) =>
              (record.actorId === u.id || record.entityId === u.id) &&
              allowed(record),
          )
          .toArray(),
        loadSales(
          (list) => {
            if (request.current === sequence)
              S(
                list.filter(
                  (record) => record.userId === u.id && allowed(record),
                ),
              );
          },
          () => {},
        ),
      ]);
      const entries = [];
      function add(id, date, branchId, type, title, detail) {
        if (date && Number.isFinite(Date.parse(date)))
          entries.push({ id, date, branchId, type, title, detail });
      }
      for (const shift of shifts) {
        add(
          "open:" + shift.id,
          shift.startedAt,
          shift.branchId,
          "Cortes",
          "Apertura de turno",
          shiftLabel(shift) +
            " · Fondo " +
            historyMoney.format(shift.openingCash),
        );
        (shift.moves || []).forEach((move, index) =>
          add(
            shift.id + ":" + index,
            move.date,
            shift.branchId,
            "Cortes",
            move.type || "Movimiento de caja",
            [historyMoney.format(move.amount), move.reason, shiftLabel(shift)]
              .filter(Boolean)
              .join(" · "),
          ),
        );
        if (shift.endedAt)
          add(
            "close:" + shift.id,
            shift.endedAt,
            shift.branchId,
            "Cortes",
            "Cierre de turno",
            [
              shiftLabel(shift),
              "Esperado " + historyMoney.format(shift.expected),
              "Contado " + historyMoney.format(shift.countedCash),
              "Diferencia " + historyMoney.format(shift.difference),
              shift.explanation,
            ]
              .filter(Boolean)
              .join(" · "),
          );
      }
      for (const move of moves)
        add(
          "stock:" + move.id,
          move.createdAt,
          move.branchId,
          "Inventario",
          [move.name, move.flavor].filter(Boolean).join(" · "),
          [move.delta + " uds.", move.reason].filter(Boolean).join(" · "),
        );
      for (const entry of audit)
        add(
          "log:" + entry.id,
          entry.createdAt,
          entry.branchId,
          "Actividad",
          entry.action,
          [entry.note, entry.afterData?.name].filter(Boolean).join(" · "),
        );
      if (request.current === sequence)
        R(entries.sort((a, b) => Date.parse(b.date) - Date.parse(a.date)));
    } catch (err) {
      fault("Historial de usuario", err);
      if (request.current === sequence)
        E("No se pudo consultar el historial completo.");
    } finally {
      if (request.current === sequence) setLoading(false);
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
      <dialog
        className={
          mode === "Historial"
            ? "saleDialog staffRecord staffHistory"
            : "saleDialog staffRecord"
        }
        ref={dialog}
        aria-label={mode + " de " + u.name}
      >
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
              <div className="staffTabs" aria-label="Tipos de registro">
                {["Tickets", "Cortes", "Inventario", "Actividad"].map((n) => (
                  <button
                    key={n}
                    aria-pressed={filter === n}
                    onClick={() => F(n)}
                  >
                    {n} ·{" "}
                    {n === "Tickets"
                      ? sales.length
                      : rows.filter((row) => row.type === n).length}
                  </button>
                ))}
              </div>
              {loading ? (
                <p role="status">Consultando historial…</p>
              ) : filter === "Tickets" ? (
                <EmployeeHistory rows={sales} stores={stores} />
              ) : (
                <StaffEvents
                  key={filter}
                  rows={rows.filter((row) => row.type === filter)}
                  stores={stores}
                />
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
      </dialog>
    </>
  );
}

function StaffEvents({ rows, stores }) {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const detail = useRef(null);
  const visible = rows.slice(
    (page - 1) * historyPageSize,
    page * historyPageSize,
  );
  if (!visible.length)
    return <p className="noSales">Sin registros locales en esta sección.</p>;
  return (
    <>
      <div className="employeeTable">
        <table aria-label="Actividad del empleado">
          <thead>
            <tr>
              <th scope="col">Fecha</th>
              <th scope="col">Operación</th>
              <th className="employeeSecondary" scope="col">
                Sucursal
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((record) => (
              <tr key={record.id}>
                <td>
                  <time dateTime={record.date}>
                    {historyDate.format(new Date(record.date))}
                  </time>
                </td>
                <td>
                  <button
                    className="historyOpen"
                    onClick={() => {
                      setSelected(record);
                      detail.current.showModal();
                    }}
                  >
                    {record.title}
                  </button>
                </td>
                <td className="employeeSecondary">
                  {stores.get(record.branchId) || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <HistoryPager page={page} length={rows.length} change={setPage} />
      <dialog
        ref={detail}
        className="saleDialog"
        aria-label="Detalle del movimiento"
      >
        <div className="saleTitle">
          <h2>{selected?.title}</h2>
          <button onClick={() => detail.current.close()}>Cerrar detalle</button>
        </div>
        {selected && (
          <div className="receiptBody">
            <p>
              {historyDate.format(new Date(selected.date))} ·{" "}
              {stores.get(selected.branchId) || "Sin sucursal asignada"}
            </p>
            <p>{selected.detail || "Sin detalle adicional."}</p>
          </div>
        )}
      </dialog>
    </>
  );
}
