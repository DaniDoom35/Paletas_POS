import React, { useEffect, useRef, useState } from "react";
import {
  Boxes,
  ClipboardList,
  Download,
  ReceiptText,
  Wallet,
  X,
} from "lucide-react";
import { branchActivity } from "../services/activity";
import { exportEvents, fault } from "../services/log";
import "./sales.css";
import "./operations.css";

const categories = [
  { name: "Ventas", icon: ReceiptText, tone: "green" },
  { name: "Caja", icon: Wallet, tone: "amber" },
  { name: "Inventario", icon: Boxes, tone: "blue" },
  { name: "Sistema", icon: ClipboardList, tone: "rose" },
];
const dateFormat = new Intl.DateTimeFormat("es-MX", { dateStyle: "medium" });
const timeFormat = new Intl.DateTimeFormat("es-MX", {
  timeStyle: "medium",
  hourCycle: "h23",
});
const startFilters = { query: "", type: "", person: "", from: "", through: "" };
const normalize = (value) =>
  value.toLocaleLowerCase("es-MX").normalize("NFD").replace(/\p{M}/gu, "");
const pageSize = 15;

export default function ActivityLog({ branch, user }) {
  const [events, setEvents] = useState([]);
  const [filters, setFilters] = useState(startFilters);
  const [page, setPage] = useState(1);
  const [selection, setSelection] = useState(null);
  const [state, setState] = useState("loading");
  const modal = useRef(null);
  const branchId = branch?.id;
  const branchName = branch?.name || "Sucursal";
  const owner = user.role === "owner";
  useEffect(() => {
    let active = true;
    if (!branchId) return;
    branchActivity(branchId, owner)
      .then((rows) => {
        if (!active) return;
        setEvents(rows);
        setState("ready");
      })
      .catch((error) => {
        if (!active) return;
        fault("Bitácora", error, branchId);
        setState("error");
      });
    return () => {
      active = false;
    };
  }, [branchId, owner]);

  const search = normalize(filters.query.trim());
  const people = [...new Set(events.map((record) => record.actor))].sort(
    (a, b) => a.localeCompare(b, "es-MX"),
  );
  const selectedEvents = events.filter((record) => {
    if (filters.type && record.type !== filters.type) return false;
    if (filters.person && record.actor !== filters.person) return false;
    if (filters.from || filters.through) {
      const localDate = new Date(record.date).toLocaleDateString("sv-SE");
      if (filters.from && localDate < filters.from) return false;
      if (filters.through && localDate > filters.through) return false;
    }
    return (
      !search ||
      normalize([record.label, record.actor, record.detail].join(" ")).includes(
        search,
      )
    );
  });
  const counts = new Map();
  for (const event of events)
    counts.set(event.type, (counts.get(event.type) || 0) + 1);
  const pages = Math.max(1, Math.ceil(selectedEvents.length / pageSize));
  const visible = selectedEvents.slice((page - 1) * pageSize, page * pageSize);

  function change(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  }
  function show(record) {
    setSelection(record);
    modal.current.showModal();
  }

  return (
    <div className="manager operationsDashboard activityDashboard">
      <section className="operationHero">
        <div>
          <p className="operationKicker">Registros locales · {branchName}</p>
          <h2>Historial de operaciones</h2>
          <p>Consulta qué ocurrió, cuándo y quién lo registró.</p>
        </div>
        <button
          className="operationExport"
          disabled={!selectedEvents.length}
          onClick={() => exportEvents(selectedEvents, branchName)}
        >
          <Download size={18} /> Exportar vista CSV
        </button>
      </section>
      <div className="operationMetrics">
        {categories.map(({ name, icon: Icon, tone }) => (
          <button
            className="operationMetric"
            type="button"
            key={name}
            data-tone={tone}
            aria-pressed={filters.type === name}
            onClick={() => change("type", filters.type === name ? "" : name)}
          >
            <span className="metricIcon">
              <Icon size={20} />
            </span>
            <span>
              <small>{name}</small>
              <strong>{state === "ready" ? counts.get(name) || 0 : "—"}</strong>
              <small>eventos registrados</small>
            </span>
          </button>
        ))}
      </div>
      <section className="card operationPanel">
        <div className="operationPanelHeading">
          <div>
            <h3>Registros</h3>
            <span role="status">
              {selectedEvents.length} de {events.length} eventos
            </span>
          </div>
          <button
            type="button"
            className="operationSecondary"
            onClick={() => {
              setFilters(startFilters);
              setPage(1);
            }}
          >
            Limpiar filtros
          </button>
        </div>
        <div className="activityFilters">
          <label>
            Buscar
            <input
              type="search"
              placeholder="Folio, operación o detalle"
              value={filters.query}
              onChange={(e) => change("query", e.target.value)}
            />
          </label>
          <label>
            Tipo
            <select
              aria-label="Tipo"
              value={filters.type}
              onChange={(e) => change("type", e.target.value)}
            >
              <option value="">Todos los tipos</option>
              {categories.map(({ name }) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            Responsable
            <select
              aria-label="Responsable"
              value={filters.person}
              onChange={(e) => change("person", e.target.value)}
            >
              <option value="">Todos los responsables</option>
              {people.map((person) => (
                <option key={person}>{person}</option>
              ))}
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
              value={filters.through}
              onChange={(e) => change("through", e.target.value)}
            />
          </label>
        </div>
        {!visible.length ? (
          <p className="operationEmpty">
            {!branchId
              ? "Selecciona una sucursal."
              : state === "error"
                ? "No se pudo consultar la bitácora."
                : state === "loading"
                  ? "Cargando registros…"
                  : filters.from &&
                      filters.through &&
                      filters.from > filters.through
                    ? "Revisa el intervalo de fechas."
                    : "Sin eventos para estos filtros."}
          </p>
        ) : (
          <div className="activityTable">
            <table aria-label="Eventos de la bitácora">
              <thead>
                <tr>
                  <th scope="col">Fecha y hora</th>
                  <th scope="col">Operación</th>
                  <th scope="col">Responsable</th>
                  <th scope="col">Tipo</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((record) => (
                  <tr key={record.id}>
                    <td data-label="Fecha">
                      <time dateTime={record.date}>
                        {dateFormat.format(new Date(record.date))}
                        <small>
                          {timeFormat.format(new Date(record.date))}
                        </small>
                      </time>
                    </td>
                    <td data-label="Operación">
                      <button
                        className="activityOpen"
                        onClick={() => show(record)}
                      >
                        <strong>{record.label}</strong>
                        <small>{record.detail || "Consultar registro"}</small>
                      </button>
                    </td>
                    <td data-label="Responsable">{record.actor}</td>
                    <td data-label="Tipo">
                      <span className="activityBadge" data-type={record.type}>
                        {record.type}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="operationPager">
            <button
              className="operationSecondary"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Anterior
            </button>
            <span>
              Página {page} de {pages}
            </span>
            <button
              className="operationSecondary"
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
            >
              Siguiente
            </button>
          </div>
        )}
      </section>
      <dialog
        ref={modal}
        className="saleDialog eventDialog"
        aria-labelledby="event-title"
      >
        <div className="saleTitle">
          <h2 id="event-title">Detalle del registro</h2>
          <button
            aria-label="Cerrar detalle"
            onClick={() => modal.current.close()}
          >
            <X size={20} />
          </button>
        </div>
        {selection && (
          <div className="receiptBody">
            <span className="activityBadge" data-type={selection.type}>
              {selection.type}
            </span>
            <h3>{selection.label}</h3>
            <dl>
              <div>
                <dt>Fecha y hora</dt>
                <dd>
                  {dateFormat.format(new Date(selection.date))} ·{" "}
                  {timeFormat.format(new Date(selection.date))}
                </dd>
              </div>
              <div>
                <dt>Responsable</dt>
                <dd>{selection.actor}</dd>
              </div>
              <div>
                <dt>Sucursal</dt>
                <dd>
                  {selection.branchId ? branchName : "Sin sucursal asignada"}
                </dd>
              </div>
            </dl>
            <p>{selection.detail || "Sin detalle adicional."}</p>
          </div>
        )}
      </dialog>
    </div>
  );
}
