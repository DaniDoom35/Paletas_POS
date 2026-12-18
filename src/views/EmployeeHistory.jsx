import React, { useState } from "react";
import Tickets from "./Tickets";
export default function EmployeeHistory({ rows, stores, names }) {
  const [mode, M] = useState("Por día"),
    [from, F] = useState(""),
    [to, T] = useState("");
  const day = (x) => new Date(x.date).toLocaleDateString("sv-SE");
  const filtered = rows
    .filter((x) => (!from || day(x) >= from) && (!to || day(x) <= to))
    .sort((a, b) => b.date.localeCompare(a.date));
  const groups = new Map();
  for (const x of filtered) {
    const k = mode === "Por día" ? day(x) : x.paymentMethod;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(x);
  }
  return (
    <div className="history">
      <h4>Historial del empleado</h4>
      <div className="saleFilters">
        <select value={mode} onChange={(e) => M(e.target.value)}>
          {["Por día", "Por pago", "Solo cancelados", "Todos"].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <label>
          Desde
          <input type="date" value={from} onChange={(e) => F(e.target.value)} />
        </label>
        <label>
          Hasta
          <input type="date" value={to} onChange={(e) => T(e.target.value)} />
        </label>
      </div>
      {mode.startsWith("Por") ? (
        <>
          {!filtered.length && <p>Sin ventas en esas fechas.</p>}
          {[...groups].map(([key, items]) => (
            <details key={key}>
              <summary>
                {mode === "Por día"
                  ? new Date(key + "T12:00").toLocaleDateString("es-MX", {
                      dateStyle: "full",
                    })
                  : key}{" "}
                · {items.length} tickets ·{" "}
                {items
                  .filter((x) => !x.cancelled)
                  .reduce((n, x) => n + x.total, 0)
                  .toLocaleString("es-MX", {
                    style: "currency",
                    currency: "MXN",
                  })}
              </summary>
              <Tickets sales={items} stores={stores} names={names} />
            </details>
          ))}
        </>
      ) : (
        <Tickets
          sales={filtered.filter((x) => mode === "Todos" || x.cancelled)}
          stores={stores}
          names={names}
        />
      )}
    </div>
  );
}
