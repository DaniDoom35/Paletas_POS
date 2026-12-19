import React, { useEffect, useState } from "react";
import { ChevronRight, ClipboardList, Plus, X } from "lucide-react";
import { db } from "../db";
import { folio } from "../services/drawer";
import { fault } from "../services/log";
import {
  describeMoves,
  stockQuantity,
  stockStatus,
  unclassified,
} from "../services/stock";
import { flavorList } from "./Treat";
import { MetricRing } from "./DashboardBanner";
import "./inventory.css";

const pageSize = 10;
const dateTime = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
});
const statusNames = {
  inactive: "Inactivo",
  ready: "Disponible",
  low: "Reponer",
  empty: "Agotado",
  sales: "Sin conteo físico",
};

async function readHistory(product, branch) {
  const moves = await db.inventoryMovements
    .where("productId")
    .equals(product.id)
    .filter((move) => move.branchId === branch)
    .toArray();
  if (!product.inventoryOnly) {
    const recorded = new Set(moves.map((move) => move.saleId));
    const lines = await db.saleItems
      .where("productId")
      .equals(product.id)
      .filter((line) => !recorded.has(line.saleId))
      .toArray();
    const sales = await db.sales.bulkGet(lines.map((line) => line.saleId));
    lines.forEach((line, index) => {
      const sale = sales[index];
      if (sale?.branchId !== branch) return;
      const entry = {
        id: "line-" + line.id,
        createdAt: sale.date,
        userName: sale.userName,
        flavor: line.flavor,
        delta: -line.qty,
        reason: "Venta sin conteo",
        saleId: sale.id,
      };
      moves.push(entry);
      if (sale.cancelled) {
        const action = sale.actions?.find((change) => change.kind === "cancel");
        moves.push({
          ...entry,
          id: "void-" + line.id,
          createdAt: action?.date || sale.date,
          userName: action?.actorName || sale.userName,
          reason: "Cancelación sin conteo",
          delta: line.qty,
        });
      }
    });
  }
  return (await describeMoves(moves)).sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
}

export default function StockDetails({
  modal,
  selection,
  branch,
  minimum,
  onMovement,
}) {
  const [version, setVersion] = useState(0);
  return (
    <dialog
      ref={modal}
      className="saleDialog stockHistory inventoryDetails"
      aria-label="Detalle de inventario"
      onClose={() => setVersion((value) => value + 1)}
    >
      <div className="saleTitle">
        <h2>{selection?.family || "Inventario"}</h2>
        <button
          type="button"
          aria-label="Cerrar detalle de inventario"
          onClick={() => modal.current.close()}
        >
          <X size={20} />
        </button>
      </div>
      {selection && (
        <StockContent
          key={version + ":" + selection.list[0].id}
          list={selection.list}
          branch={branch}
          minimum={minimum}
          onMovement={onMovement}
        />
      )}
    </dialog>
  );
}

function StockContent({ list, branch, minimum, onMovement }) {
  const [activeId, setActiveId] = useState(list[0].id);
  const [tab, setTab] = useState("stock");
  const [filter, setFilter] = useState("*");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [log, setLog] = useState(null);
  const [error, setError] = useState("");
  const product = list.find((item) => item.id === activeId) || list[0];
  const stock = product.trackStock ? product.stock : null;
  const standard = flavorList(product);
  const stockKeys = Object.keys(product.byFlavor || {});
  const standardKeys = new Set(standard.map(({ key }) => key));
  const flavors = [
    ...standard,
    ...stockKeys
      .filter((key) => !standardKeys.has(key))
      .map((key) => ({
        key,
        label: key.split(" / ").at(-1),
        base: key.split(" / ")[0],
      })),
  ];
  const knownFlavors = product.trackStock ? stockKeys.length : 0;
  const state =
    product.active === false ? "inactive" : stockStatus(product, minimum);
  const named = product.trackStock
    ? stockKeys.reduce((units, key) => units + product.byFlavor[key], 0)
    : 0;
  const reserve = product.trackStock
    ? Object.values(product.reserveByFlavor || {}).reduce(
        (units, qty) => units + qty,
        0,
      )
    : 0;

  useEffect(() => {
    if (tab !== "moves") return;
    let current = true;
    setLog(null);
    setError("");
    readHistory(product, branch)
      .then((entries) => {
        if (current) setLog(entries);
      })
      .catch((err) => {
        if (current) {
          fault("Movimientos de inventario", err, branch);
          setError("No se pudo abrir el historial de este artículo.");
          setLog([]);
        }
      });
    return () => {
      current = false;
    };
  }, [tab, product, branch]);

  function selectProduct(id) {
    setActiveId(id);
    setFilter("*");
    setSearch("");
    setLog(null);
    setPage(1);
  }
  function openMoves(flavor = "*") {
    setFilter(flavor);
    setPage(1);
    setTab("moves");
  }
  const history = (log || []).filter(
    (move) => filter === "*" || move.flavor === filter,
  );
  const pages = Math.max(1, Math.ceil(history.length / pageSize));

  return (
    <div className="receiptBody inventoryDetailBody">
      {list.length > 1 && (
        <div className="inventoryPresentations" aria-label="Presentaciones">
          {list.map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={item.id === product.id}
              onClick={() => selectProduct(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>
      )}
      <div className="inventoryDetailHero">
        <MetricRing
          value={stock == null ? "—" : stock}
          total={stock || 0}
          series={
            flavors.length
              ? [
                  { count: reserve, color: "#4379bc" },
                  { count: named - reserve, color: "#16866f" },
                  { count: (stock || 0) - named, color: "#d19643" },
                ]
              : [
                  {
                    count: stock || 0,
                    color: state === "low" ? "#d19643" : "#16866f",
                  },
                ]
          }
        />
        <div>
          <small>{product.category}</small>
          <h3>{product.name}</h3>
          <p>
            {stock == null
              ? "Conteo pendiente"
              : stockQuantity(product, stock) + " registradas"}
            {stock != null && flavors.length > 0
              ? " · " + knownFlavors + " sabores con conteo"
              : ""}
          </p>
          {reserve > 0 && (
            <small>
              Mostrador {stock - reserve} · Refri {reserve}
            </small>
          )}
        </div>
        <span className="stockStatus" data-status={state}>
          {statusNames[state]}
        </span>
      </div>
      <div className="inventoryDetailTools">
        <div className="inventorySwitcher" aria-label="Sección del detalle">
          <button
            type="button"
            aria-pressed={tab === "stock"}
            onClick={() => setTab("stock")}
          >
            Existencias
          </button>
          <button
            type="button"
            aria-pressed={tab === "moves"}
            onClick={() => openMoves(filter)}
          >
            Movimientos
          </button>
        </div>
        <button
          className="operationExport"
          onClick={() => onMovement(product.id)}
        >
          <Plus size={18} /> Registrar movimiento
        </button>
      </div>
      {tab === "stock" ? (
        <>
          {product.trackStock &&
            flavors.length > 0 &&
            unclassified(product) > 0 && (
              <div className="inventoryNotice">
                <span>
                  {stockQuantity(product, unclassified(product))} sin
                  clasificar.
                </span>
                <button
                  type="button"
                  onClick={() => onMovement(product.id, { type: "classify" })}
                >
                  Asignar sabor
                </button>
              </div>
            )}
          {flavors.length ? (
            <>
              <div className="inventoryFlavorTools">
                <label>
                  Buscar sabor
                  <input
                    type="search"
                    value={search}
                    placeholder="Ej. Limón"
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </label>
                <button
                  className="operationSecondary"
                  onClick={() => onMovement(product.id, { type: "count" })}
                >
                  <ClipboardList size={18} /> Capturar conteo por sabor
                </button>
              </div>
              <div className="inventoryFlavorGrid">
                {flavors
                  .filter(({ key }) =>
                    key
                      .normalize("NFD")
                      .replace(/\p{M}/gu, "")
                      .toLowerCase()
                      .includes(
                        search
                          .trim()
                          .normalize("NFD")
                          .replace(/\p{M}/gu, "")
                          .toLowerCase(),
                      ),
                  )
                  .map(({ key, label, base }) => {
                    const qty = product.trackStock
                      ? product.byFlavor?.[key]
                      : undefined;
                    const inReserve = product.reserveByFlavor?.[key] || 0;
                    return (
                      <button
                        className="inventoryFlavor"
                        type="button"
                        key={key}
                        onClick={() => openMoves(key)}
                        aria-label={"Ver movimientos de " + key}
                      >
                        <span className="inventoryFlavorTop">
                          <span>
                            <small>{base}</small>
                            <b>{label}</b>
                          </span>
                          <strong>{qty == null ? "—" : qty}</strong>
                        </span>
                        <span className="inventoryFlavorMeta">
                          {qty == null
                            ? "Sin conteo por sabor"
                            : product.category === "Paletas"
                              ? "Mostrador " +
                                (qty - inReserve) +
                                " · Refri " +
                                inReserve
                              : "Unidades registradas"}
                          <ChevronRight size={14} aria-hidden="true" />
                        </span>
                      </button>
                    );
                  })}
              </div>
            </>
          ) : (
            <p className="inventoryNotice">
              {product.inventoryOnly
                ? "El insumo se controla en " +
                  product.stockUnit +
                  ". Registra entradas al recibirlo y salidas al usarlo."
                : "Registra entradas y salidas desde esta presentación."}
            </p>
          )}
        </>
      ) : (
        <>
          {!!flavors.length && (
            <label className="inventoryHistoryFilter">
              Filtrar por sabor
              <select
                aria-label="Filtrar por sabor"
                value={filter}
                onChange={(event) => {
                  setFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="*">Todos los sabores</option>
                <option value="">Sin clasificar</option>
                {[
                  ...new Set([
                    ...flavors.map(({ key }) => key),
                    ...(log || []).map((move) => move.flavor).filter(Boolean),
                  ]),
                ].map((key) => (
                  <option key={key} value={key}>
                    {key}
                  </option>
                ))}
              </select>
            </label>
          )}
          {error ? (
            <p role="alert">{error}</p>
          ) : log == null ? (
            <p role="status">Consultando movimientos…</p>
          ) : !history.length ? (
            <p className="operationEmpty">
              Sin movimientos registrados para esta selección.
            </p>
          ) : (
            <div className="inventoryMovementList">
              {history
                .slice((page - 1) * pageSize, page * pageSize)
                .map((move) => (
                  <div className="stockRow" key={move.id}>
                    <div>
                      <b>{move.flavor || product.name}</b>
                      <span>
                        {move.reason}
                        {move.saleId &&
                          " · #" +
                            folio({
                              id: move.saleId,
                              ticketNumber: move.ticketNumber,
                            })}
                      </span>
                      <small>
                        {dateTime.format(new Date(move.createdAt))} ·{" "}
                        {move.userName}
                      </small>
                    </div>
                    <div>
                      <b>
                        {move.delta === 0 && move.named
                          ? "Ajuste sin cambio total"
                          : (move.delta > 0 ? "+" : "") +
                            stockQuantity(product, move.delta)}
                      </b>
                      {move.named && (
                        <small>
                          Sabor {move.flavorBefore} → {move.flavorAfter}
                        </small>
                      )}
                      {move.reserveBefore != null && (
                        <small>
                          Reserva {move.reserveBefore} → {move.reserveAfter}
                        </small>
                      )}
                      {move.stock != null && (
                        <small>
                          Total {move.before} → {move.stock}
                        </small>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}
          {pages > 1 && (
            <div className="employeePager">
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                Anterior
              </button>
              <span>
                Página {page} de {pages}
              </span>
              <button
                disabled={page === pages}
                onClick={() => setPage(page + 1)}
              >
                Siguiente
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
