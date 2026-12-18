import Tickets from "./Tickets";
import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { loadSales } from "../services/loadSales";
import { db } from "../db";
import { Download } from "lucide-react";
const money = (n) =>
  n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
const day = (d) => new Date(d).toLocaleDateString("sv-SE");
export default function ManagerView({ tick, navigate }) {
  const { user } = useAuth(),
    owner = user.role === "owner";
  const [branch, B] = useState(owner ? "" : user.branchId),
    [date, D] = useState(day(Date.now())),
    [status, S] = useState("Local"),
    [sales, set] = useState([]),
    [branches, L] = useState([]),
    [checks, C] = useState([]),
    [refresh, R] = useState(0);
  useEffect(() => {
    let live = true;
    loadSales(
      (r) =>
        live && set(r.filter((s) => owner || s.branchId === user.branchId)),
      (s) => live && S(s),
    );
    db.branches.toArray().then(L);
    db.auditLogs
      .toArray()
      .then((r) => C(r.filter((x) => x.action === "cash.check")));
    return () => {
      live = false;
    };
  }, [tick, refresh]);
  const rows = sales.filter(
    (x) => day(x.date) === date && (!branch || branch === x.branchId),
  );
  const valid = rows.filter((x) => !x.cancelled);
  const sum = (xs) => xs.reduce((a, x) => a + x.total, 0);
  const total = sum(valid),
    cash = sum(valid.filter((x) => x.paymentMethod === "Efectivo"));
  const best = new Map();
  for (const x of valid)
    for (const i of x.items) best.set(i.name, (best.get(i.name) || 0) + i.qty);
  const names = new Map([
    ...branches.map((b) => [b.id, b.name]),
    ...sales.filter((x) => x.branchName).map((x) => [x.branchId, x.branchName]),
  ]);
  const previous = checks
    .filter((x) => x.branchId === branch && x.date === date)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  async function reconcile(e) {
    e.preventDefault();
    if (!branch || !date) return;
    const f = new FormData(e.currentTarget),
      opening = Number(f.get("opening")),
      counted = Number(f.get("counted")),
      withdrawals = Number(f.get("withdrawals"));
    const expected = opening + cash - withdrawals;
    await db.auditLogs.add({
      id: crypto.randomUUID(),
      action: "cash.check",
      actorId: user.id,
      actor: user.name,
      branchId: branch,
      date,
      createdAt: new Date().toISOString(),
      opening,
      cash,
      withdrawals,
      counted,
      expected,
      note: f.get("note"),
    });
    R((x) => x + 1);
  }
  function csv() {
    const content = [
      "Fecha,Folio,Total,Pago,Estado",
      ...rows.map((x) =>
        [
          x.date,
          x.id,
          x.total,
          x.paymentMethod,
          x.cancelled ? "Cancelado" : "Vigente",
        ].join(","),
      ),
    ].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([content], { type: "text/csv" }));
    a.download = "ventas-" + date + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <div className="manager desk">
      <section className="card">
        <h2>Administración de tienda</h2>
        <div className="deskTools">
          <button
            onClick={() =>
              document.querySelector('[title="Corte de caja"]').click()
            }
          >
            Hacer corte de caja
          </button>
          <button onClick={() => navigate("inventory")}>
            Inventario y bitácora
          </button>
          <button onClick={() => navigate("users")}>Alta de usuarios</button>
        </div>
        <p>
          {status} ·{" "}
          {owner ? "Dueño" : "Gerente de " + (names.get(branch) || branch)}
        </p>
        <div className="deskTools">
          {owner && (
            <select value={branch} onChange={(e) => B(e.target.value)}>
              <option value="">Todas las sucursales</option>
              {[...names].map(([id, n]) => (
                <option key={id} value={id}>
                  {n}
                </option>
              ))}
            </select>
          )}
          <input type="date" value={date} onChange={(e) => D(e.target.value)} />
          <button onClick={() => D(day(Date.now()))}>Hoy</button>
          <button onClick={() => R((x) => x + 1)}>Actualizar</button>
          <button onClick={csv}>
            <Download size={16} /> CSV
          </button>
        </div>
        <div className="deskTools">
          <button onClick={() => navigate("reports")}>
            Tickets y ventas por cajero
          </button>
          {owner && (
            <button onClick={() => navigate("catalog")}>
              Productos, promociones y personal
            </button>
          )}
        </div>
      </section>
      <div className="stats">
        {[
          ["Ventas netas", money(total)],
          ["Tickets cobrados", valid.length],
          ["Ticket promedio", money(total / (valid.length || 1))],
          ["Cancelados", rows.length - valid.length],
        ].map(([k, v]) => (
          <div className="stat" key={k}>
            <span>{k}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="managerGrid">
        <section className="card">
          <h3>Ventas por método</h3>
          {["Efectivo", "Tarjeta", "Transferencia"].map((m) => {
            const amount = sum(valid.filter((x) => x.paymentMethod === m));
            return (
              <div className="method" key={m}>
                <span>{m}</span>
                <b>{money(amount)}</b>
                <div className="bar">
                  <i
                    style={{
                      width: (total ? (100 * amount) / total : 0) + "%",
                    }}
                  />
                </div>
              </div>
            );
          })}
          <h3>Más vendidos</h3>
          {!best.size && <p>Sin ventas vigentes</p>}
          {[...best]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(([n, q]) => (
              <div className="best" key={n}>
                {n}
                <b>{q} uds.</b>
              </div>
            ))}
        </section>
        <section className="card">
          <h3>Arqueo diario de efectivo</h3>
          {!branch ? (
            <p>Elige una sucursal para contar el efectivo.</p>
          ) : (
            <>
              <p>
                Ventas en efectivo {money(cash)} · Registro local de esta caja.
                Incluye todas las ventas disponibles de la sucursal para el día
                elegido.
              </p>
              <form
                className="deskTools"
                key={branch + date}
                onSubmit={reconcile}
              >
                {[
                  ["opening", "Fondo inicial"],
                  ["withdrawals", "Retiros y gastos"],
                  ["counted", "Efectivo contado"],
                ].map(([key, label]) => (
                  <label key={key}>
                    {label}
                    <input
                      name={key}
                      type="number"
                      required
                      min="0"
                      step=".01"
                      defaultValue={key === "counted" ? "" : 0}
                    />
                  </label>
                ))}
                <input name="note" placeholder="Observaciones" />
                <button disabled={!date}>Guardar arqueo</button>
              </form>
              {previous.map((x) => (
                <details key={x.id}>
                  <summary>
                    {x.actor} ·{" "}
                    {new Date(x.createdAt).toLocaleTimeString("es-MX")} ·
                    Diferencia {money(x.counted - x.expected)}
                  </summary>
                  Fondo {money(x.opening)} + ventas {money(x.cash)} − retiros{" "}
                  {money(x.withdrawals)} = esperado {money(x.expected)} ·
                  Contado {money(x.counted)} · {x.note}
                </details>
              ))}
            </>
          )}
        </section>
      </div>
      <section className="card">
        <h3>Actividad del día</h3>
        <Tickets
          sales={rows.sort((a, b) => b.date.localeCompare(a.date))}
          stores={names}
        />
      </section>
    </div>
  );
}
