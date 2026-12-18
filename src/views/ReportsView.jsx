import SendClose from "./SendClose";
import { Summary, ReviewCut } from "./Drawer";
import React, { useEffect, useState } from "react";
import { db } from "../db";
import { useAuth } from "../context/AuthContext";
const mx = (n) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(
    n,
  );
import Audit from "./Audit";
import { loadSales } from "../services/loadSales";
export default function ReportsView({ tick }) {
  const { user: actor } = useAuth();
  const [status, setStatus] = useState("Local");
  const [s, setS] = useState([]),
    [b, setB] = useState([]),
    [u, setU] = useState([]),
    [branch, setBranch] = useState(
      actor.role === "owner" ? "all" : actor.branchId,
    ),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [user, setUser] = useState("all"),
    [shifts, setShifts] = useState([]);
  async function load() {
    const allowed = (x) =>
      actor.role === "owner" || x.branchId === actor.branchId;
    const loading = loadSales((rows) => setS(rows.filter(allowed)), setStatus);
    setB(
      (await db.branches.toArray()).filter(
        (x) => actor.role === "owner" || x.id === actor.branchId,
      ),
    );
    setU((await db.users.toArray()).filter(allowed));
    setShifts((await db.shifts.toArray()).filter(allowed));
    await loading;
  }
  useEffect(() => {
    load();
  }, [tick]);
  let rows = s.filter(
    (x) =>
      (branch === "all" || x.branchId === branch) &&
      (user === "all" || x.userId === user) &&
      (!from || x.date >= new Date(from + "T00:00:00").toISOString()) &&
      (!to || x.date <= new Date(to + "T23:59:59.999").toISOString()),
  );
  const total = rows
    .filter((x) => !x.cancelled)
    .reduce((a, x) => a + x.total, 0);
  function exportCsv() {
    const rowsCsv = [
      "Sucursal,Fecha,Usuario,Turno,Ticket,Total,Metodo,Estado",
      ...rows.map(
        (x) =>
          `${b.find((y) => y.id === x.branchId)?.name || "Sin sucursal"},${x.date},${u.find((y) => y.id === x.userId)?.name || x.userName || ""},${x.shiftId || ""},${x.id},${x.total},${x.paymentMethod},${x.syncStatus}`,
      ),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([rowsCsv.join("\n")], { type: "text/csv" }),
    );
    a.download = "reporte-sucursales.csv";
    a.click();
  }
  const [section, show] = useState("Ventas");
  return (
    <div className="manager reports">
      <div className="reportNav">
        {["Ventas", "Resumen", "Cortes de caja"].map((n) => (
          <button key={n} aria-pressed={n === section} onClick={() => show(n)}>
            {n}
          </button>
        ))}
      </div>
      <div className="card filters">
        <label>
          Sucursal{" "}
          <select
            disabled={actor.role !== "owner"}
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
          >
            <option value="all">Todas</option>
            {[
              ...new Map(
                [
                  ...s.map((x) => ({
                    id: x.branchId,
                    name: x.branchName || x.branchId,
                  })),
                  ...b,
                ].map((x) => [x.id, x]),
              ).values(),
            ].map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Desde{" "}
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          Hasta{" "}
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <label>
          Cajero{" "}
          <select value={user} onChange={(e) => setUser(e.target.value)}>
            <option value="all">Todos</option>
            {[
              ...new Map(
                [
                  ...s.map((x) => ({ id: x.userId, name: x.userName })),
                  ...u,
                ].map((x) => [x.id, x]),
              ).values(),
            ].map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <button className="export" onClick={exportCsv}>
          CSV MXN
        </button>
      </div>
      <div className="stats">
        <div className="stat">
          <span>Ventas netas · MXN</span>
          <strong>{mx(total)}</strong>
          <small>{rows.length} tickets</small>
        </div>
        <div className="stat">
          <span>Sucursales en reporte</span>
          <strong>{branch === "all" ? b.length : 1}</strong>
          <small>Filtro aplicado</small>
        </div>
        <div className="stat">
          <span>Ticket promedio</span>
          <strong>
            {mx(total / (rows.filter((x) => !x.cancelled).length || 1))}
          </strong>
          <small>Por venta válida</small>
        </div>
        <div className="stat">
          <span>Pendiente de sincronizar</span>
          <strong>
            {rows.filter((x) => x.syncStatus !== "sincronizado").length}
          </strong>
          <small>Tickets locales</small>
        </div>
      </div>
      {section === "Ventas" && (
        <Audit {...{ s, branch, from, to, user, actor, status, load, b }} />
      )}
      {section === "Cortes de caja" && (
        <section className="card">
          <h3>Cortes en este dispositivo</h3>
          <button
            className="export"
            onClick={() =>
              document.querySelector('[title="Corte de caja"]').click()
            }
          >
            Hacer corte de caja
          </button>
          {shifts
            .filter(
              (x) =>
                x.endedAt &&
                (branch === "all" || branch === x.branchId) &&
                (user === "all" || user === x.userId) &&
                (!from ||
                  new Date(x.endedAt).toLocaleDateString("sv-SE") >= from) &&
                (!to || new Date(x.endedAt).toLocaleDateString("sv-SE") <= to),
            )
            .sort((a, b) => b.endedAt.localeCompare(a.endedAt))
            .map((x) => (
              <details key={x.id}>
                <summary>
                  {new Date(x.endedAt).toLocaleString("es-MX")} · {x.userName} ·{" "}
                  {b.find((y) => y.id === x.branchId)?.name} · Diferencia{" "}
                  {mx(x.difference)}{" "}
                  {!!x.difference &&
                    (x.review ? " · Revisado" : " · Pendiente de revisión")}
                </summary>
                <Summary
                  s={{
                    ...x,
                    branchName: b.find((y) => y.id === x.branchId)?.name,
                  }}
                />
                <ReviewCut
                  s={x}
                  actor={actor}
                  update={(updated) =>
                    setShifts((list) =>
                      list.map((t) => (t.id === updated.id ? updated : t)),
                    )
                  }
                />
                <SendClose s={x} />
              </details>
            ))}
          <p className="noCuts">Sin cortes cerrados para estos filtros.</p>
        </section>
      )}
      {section === "Resumen" && (
        <>
          <div className="card">
            <h3>Ventas por forma de pago</h3>
            {["Efectivo", "Tarjeta", "Transferencia"].map((m) => (
              <div className="best" key={m}>
                {m}
                <b>
                  {mx(
                    rows
                      .filter((x) => x.paymentMethod === m && !x.cancelled)
                      .reduce((a, x) => a + x.total, 0),
                  )}
                </b>
              </div>
            ))}
            <button className="export" onClick={() => window.print()}>
              Imprimir resumen
            </button>
          </div>
          <div className="card">
            <h3>Ventas por sucursal</h3>
            {b
              .filter((x) => branch === "all" || x.id === branch)
              .map((x) => (
                <div className="best" key={x.id}>
                  {x.name}
                  <b>
                    {mx(
                      rows
                        .filter((s) => s.branchId === x.id && !s.cancelled)
                        .reduce((a, s) => a + s.total, 0),
                    )}
                  </b>
                </div>
              ))}
          </div>
        </>
      )}
    </div>
  );
}
