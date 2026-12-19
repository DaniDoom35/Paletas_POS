import React, { useState } from "react";
import { folio, matches } from "../services/drawer";
import { MetricRing } from "./DashboardBanner";
import Tickets from "./Tickets";

export const historyMoney = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
});
export const historyDate = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "short",
  timeStyle: "short",
  hourCycle: "h23",
});
export const historyPageSize = 8;

export function HistoryPager({ page, length, change }) {
  const pages = Math.max(1, Math.ceil(length / historyPageSize));
  if (pages === 1) return null;
  return (
    <div className="employeePager">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => change(page - 1)}
      >
        Anterior
      </button>
      <span>
        Página {page} de {pages} · {length} registros
      </span>
      <button
        type="button"
        disabled={page >= pages}
        onClick={() => change(page + 1)}
      >
        Siguiente
      </button>
    </div>
  );
}

export default function EmployeeHistory({ rows, stores, names }) {
  const [filters, update] = useState({
    term: "",
    status: "all",
    from: "",
    to: "",
  });
  const [currentPage, setPage] = useState(1);
  function change(key, value) {
    update((current) => ({ ...current, [key]: value }));
    setPage(1);
  }
  const filtered = rows
    .filter((ticket) => {
      const day = new Date(ticket.date).toLocaleDateString("sv-SE");
      return (
        (!filters.from || day >= filters.from) &&
        (!filters.to || day <= filters.to) &&
        (!filters.term || matches(ticket, filters.term)) &&
        (filters.status === "all" ||
          ticket.cancelled === (filters.status === "void") ||
          (!ticket.cancelled && filters.status === "paid"))
      );
    })
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const paid = filtered.filter((ticket) => !ticket.cancelled);
  const net = paid.reduce((sum, ticket) => sum + Number(ticket.total || 0), 0);
  const rate = filtered.length
    ? Math.round((100 * paid.length) / filtered.length) + "%"
    : "—";
  const page = Math.min(
    currentPage,
    Math.max(1, Math.ceil(filtered.length / historyPageSize)),
  );
  const visible = filtered.slice(
    (page - 1) * historyPageSize,
    page * historyPageSize,
  );

  return (
    <div className="history">
      <div className="historyMetrics">
        <div>
          <div>
            <span>Ventas netas</span>
            <b>{historyMoney.format(net)}</b>
          </div>
        </div>
        <div>
          <MetricRing
            value={rate}
            total={filtered.length}
            series={[
              { count: paid.length, color: "#11866d" },
              { count: filtered.length - paid.length, color: "#c75774" },
            ]}
          />
          <div>
            <span>Vigentes</span>
            <b>
              {paid.length} de {filtered.length}
            </b>
          </div>
        </div>
        <div>
          <div>
            <span>Ticket promedio</span>
            <b>{paid.length ? historyMoney.format(net / paid.length) : "—"}</b>
          </div>
        </div>
      </div>
      <div className="employeeFilters">
        <label>
          Folio
          <input
            type="search"
            value={filters.term}
            onChange={(e) => change("term", e.target.value)}
            placeholder="Buscar folio"
          />
        </label>
        <label>
          Estado
          <select
            aria-label="Estado del ticket"
            value={filters.status}
            onChange={(e) => change("status", e.target.value)}
          >
            <option value="all">Todos</option>
            <option value="paid">Vigentes</option>
            <option value="void">Cancelados</option>
          </select>
        </label>
        <label>
          Desde
          <input
            type="date"
            value={filters.from}
            onChange={(e) => change("from", e.target.value)}
          />
        </label>
        <label>
          Hasta
          <input
            type="date"
            min={filters.from || undefined}
            value={filters.to}
            onChange={(e) => change("to", e.target.value)}
          />
        </label>
      </div>
      <Tickets
        sales={visible}
        stores={stores}
        names={names}
        renderList={(open) =>
          !visible.length ? null : (
            <div className="employeeTable">
              <table aria-label="Tickets del empleado">
                <thead>
                  <tr>
                    <th scope="col">Folio</th>
                    <th scope="col">Fecha</th>
                    <th className="employeeSecondary" scope="col">
                      Pago
                    </th>
                    <th scope="col">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((ticket) => (
                    <tr key={ticket.id}>
                      <td>
                        <button
                          className="historyOpen"
                          onClick={() => open(ticket)}
                        >
                          #{folio(ticket)}
                        </button>
                      </td>
                      <td>
                        <time dateTime={ticket.date}>
                          {historyDate.format(new Date(ticket.date))}
                        </time>
                      </td>
                      <td className="employeeSecondary">
                        {ticket.paymentMethod}
                      </td>
                      <td>
                        <b>{historyMoney.format(ticket.total)}</b>
                        <small>
                          {ticket.cancelled
                            ? "Cancelado"
                            : ticket.cancelRequest?.status === "pending"
                              ? "Por revisar"
                              : "Vigente"}
                        </small>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      />
      <HistoryPager page={page} length={filtered.length} change={setPage} />
    </div>
  );
}
