import React, { useState } from "react";
import { folio, matches } from "../services/drawer";
import Tickets from "./Tickets";
import { db } from "../db";
import { fault } from "../services/log";
export default function CutTickets({ s }) {
  const [query, Q] = useState(""),
    [page, P] = useState(0),
    [method, M] = useState(""),
    [error, E] = useState("");
  const rows = s.tickets
    .filter((x) => matches(x, query) && (!method || x.paymentMethod === method))
    .sort((a, b) => b.date.localeCompare(a.date));
  const pages = Math.max(1, Math.ceil(rows.length / 6)),
    n = Math.min(pages - 1, page);
  async function inspect(t, open) {
    try {
      const current = await db.sales.get(t.id);
      if (!current && !t.items)
        return E("No se encontró el detalle en esta caja.");
      E("");
      await open(current || t);
    } catch (err) {
      fault("Consultar ticket", err, s.branchId);
      E("No se pudo consultar este ticket.");
    }
  }
  const money = (x) =>
    x.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
  function table(data, open) {
    return (
      <table>
        <thead>
          <tr>
            <th>Folio y fecha</th>
            <th>Pago</th>
            <th>Total MXN</th>
          </tr>
        </thead>
        <tbody>
          {data.map((t) => (
            <tr key={t.id} onClick={open ? () => inspect(t, open) : undefined}>
              <td>
                {open ? (
                  <button type="button" className="cutRef">
                    #{folio(t)}
                  </button>
                ) : (
                  "#" + folio(t)
                )}
                <small>
                  {new Date(t.date).toLocaleString("es-MX", { hour12: false })}
                </small>
              </td>
              <td>{t.paymentMethod}</td>
              <td>
                {money(t.total)} {open && "›"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  return (
    <section className="cutTickets">
      <h3>Tickets cobrados · {s.tickets.length}</h3>
      <div className="cutBrowser">
        <div className="ticketFilters">
          <input
            type="search"
            aria-label="Buscar folio del corte"
            placeholder="Buscar folio"
            value={query}
            onChange={(e) => {
              Q(e.target.value);
              P(0);
            }}
          />
          <select
            aria-label="Pago del corte"
            value={method}
            onChange={(e) => {
              M(e.target.value);
              P(0);
            }}
          >
            <option value="">Todos los pagos</option>
            {[...new Set(s.tickets.map((t) => t.paymentMethod))].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
        <Tickets
          sales={rows}
          renderList={(open) => (
            <div className="cutScroll">
              {table(rows.slice(n * 6, n * 6 + 6), open)}
            </div>
          )}
        />
        {error && <p role="alert">{error}</p>}
        {pages > 1 && (
          <div className="pageCut">
            <button disabled={!n} onClick={() => P(n - 1)}>
              Anterior
            </button>
            {n + 1} / {pages}
            <button disabled={n === pages - 1} onClick={() => P(n + 1)}>
              Siguiente
            </button>
          </div>
        )}
      </div>
      <div className="allTickets">{table(s.tickets)}</div>
    </section>
  );
}
