import { folio } from "../services/drawer";
import { Activity, CashCheck } from "./Daily";
import { StoreInfo } from "./StoreInfo";
import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { loadSales } from "../services/loadSales";
import { db } from "../db";
import { Download } from "lucide-react";
import DashboardBanner, { MetricRing } from "./DashboardBanner";
const money = (n) =>
  n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
const day = (d) => new Date(d).toLocaleDateString("sv-SE");
export default function ManagerView({ tick, navigate, store, setStore }) {
  const { user } = useAuth(),
    owner = user.role === "owner";
  const branch = owner ? store : user.branchId,
    B = setStore,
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
  function csv() {
    const content = [
      "Fecha,Folio,ID,Total,Pago,Estado",
      ...rows.map((x) =>
        [
          x.date,
          folio(x),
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
        <DashboardBanner
          section={names.get(branch) || "Todas las sucursales"}
          title="Resumen diario"
          description={status + " · " + (owner ? "Dueño" : "Gerente")}
        >
          <div className="bannerMetric">
            <MetricRing
              value={valid.length}
              total={rows.length}
              series={[
                { count: valid.length, color: "#16866f" },
                { count: rows.length - valid.length, color: "#c75774" },
              ]}
            />
            <div>
              <b>{money(total)} en ventas netas</b>
              <small>
                {valid.length} de {rows.length} tickets vigentes
              </small>
            </div>
          </div>
        </DashboardBanner>
        {owner && branch && (
          <StoreInfo key={branch} branch={branch} user={user} />
        )}{" "}
        <div className="deskTools">
          {owner && (
            <div className="storeTabs">
              {[["", "Todas las sucursales"], ...names].map(([id, n]) => (
                <button
                  key={id}
                  aria-pressed={branch === id}
                  onClick={() => B(id)}
                >
                  {n}
                </button>
              ))}
            </div>
          )}
          <input type="date" value={date} onChange={(e) => D(e.target.value)} />
          <button onClick={() => D(day(Date.now()))}>Hoy</button>
          <button onClick={() => R((x) => x + 1)}>Actualizar</button>
          <button onClick={csv}>
            <Download size={16} /> CSV
          </button>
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
              <CashCheck
                key={branch + date}
                {...{ branch, date, cash, user, refresh }}
                reload={() => R((x) => x + 1)}
              />
              {previous.map((x) => (
                <details key={x.id}>
                  <summary>
                    {x.operator || "Sucursal"} · {x.actor} ·{" "}
                    {new Date(x.createdAt).toLocaleTimeString("es-MX")} ·
                    Diferencia {money(x.counted - x.expected)}
                  </summary>
                  Fondo {money(x.opening)} + ventas {money(x.cash)} + entradas{" "}
                  {money(x.entries || 0)} − retiros {money(x.withdrawals)} =
                  esperado {money(x.expected)} · Contado {money(x.counted)} ·{" "}
                  {x.note}{" "}
                  {x.pieces &&
                    Object.entries(x.pieces)
                      .filter(([, n]) => n)
                      .map(([d, n]) => n + " × " + money(d / 100))
                      .join(" · ")}
                </details>
              ))}
            </>
          )}
        </section>
      </div>
      <Activity key={branch + date} rows={rows} names={names} />
    </div>
  );
}
