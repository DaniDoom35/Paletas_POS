import React, { useEffect, useRef, useState } from "react";
import {
  Box,
  ChevronRight,
  IceCreamCone,
  PackagePlus,
  Plus,
} from "lucide-react";
import { productFamily, stockQuantity, stockStatus } from "../services/stock";
import { MetricRing } from "./DashboardBanner";
import InventoryItemForm from "./InventoryItemForm";
import StockDetails from "./StockDetails";

const stockLabels = {
  all: "Todos los estados",
  tracked: "Con control físico",
  low: "Existencias bajas",
  empty: "Agotadas",
  sales: "Sin conteo",
  ready: "Con existencias suficientes",
};
const stockColors = {
  ready: "#16866f",
  low: "#cc8632",
  empty: "#c95c79",
  sales: "#9aabb6",
};
const compact = new Intl.NumberFormat("es-MX", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export default function StockGroups({
  items,
  branch,
  user,
  load,
  q,
  sold,
  status,
  minimum,
  setQuery,
  setStatus,
  openEntry,
  supplies,
  setSupplies,
}) {
  const [category, setCategory] = useState("");
  const [createSession, setCreateSession] = useState(0);
  const [selection, setSelection] = useState(null);
  const creation = useRef(null);
  const detail = useRef(null);
  const scope = items.filter(
    (item) => Boolean(item.inventoryOnly) === supplies,
  );
  const categories = [...new Set(scope.map((item) => item.category))];
  const groups = new Map();
  for (const item of scope) {
    const state = stockStatus(item, minimum);
    if (
      status !== "all" &&
      (item.active === false ||
        (status === "tracked" ? !item.trackStock : state !== status))
    )
      continue;
    if (category && category !== item.category) continue;
    if (
      !(
        item.name +
        " " +
        item.category +
        " " +
        productFamily(item) +
        " " +
        item.sku
      )
        .toLocaleLowerCase("es-MX")
        .includes(q.trim().toLocaleLowerCase("es-MX"))
    )
      continue;
    const family = item.inventoryOnly ? item.name : productFamily(item);
    const key = item.category + ":" + (item.inventoryOnly ? item.id : family);
    if (!groups.has(key)) groups.set(key, { family, list: [] });
    groups.get(key).list.push(item);
  }

  function changeScope(next) {
    setSupplies(next);
    setCategory("");
    setQuery("");
    setStatus("all");
  }
  useEffect(() => {
    if (createSession && creation.current && !creation.current.open)
      creation.current.showModal();
  }, [createSession]);
  function select(group) {
    setSelection({
      ...group,
      list: [...group.list].sort((a, b) =>
        a.name.localeCompare(b.name, "es-MX", { numeric: true }),
      ),
    });
    detail.current.showModal();
  }

  return (
    <div className="stockCatalog">
      <div className="inventorySwitcher" aria-label="Tipos de inventario">
        <button
          type="button"
          aria-pressed={!supplies}
          onClick={() => changeScope(false)}
        >
          <IceCreamCone size={18} /> Productos{" "}
          <small>{items.filter((x) => !x.inventoryOnly).length}</small>
        </button>
        <button
          type="button"
          aria-pressed={supplies}
          onClick={() => changeScope(true)}
        >
          <Box size={18} /> Insumos{" "}
          <small>{items.filter((x) => x.inventoryOnly).length}</small>
        </button>
      </div>
      <div className="deskTools inventoryFilters">
        <input
          type="search"
          aria-label="Buscar producto o SKU"
          placeholder={
            supplies ? "Buscar insumo o SKU" : "Buscar producto o SKU"
          }
          value={q}
          onChange={(event) => setQuery(event.target.value)}
        />
        {!supplies && (
          <select
            aria-label="Categoría de inventario"
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">Todas las categorías</option>
            {categories.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        )}
        <select
          aria-label="Estado de existencias"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          {Object.entries(stockLabels).map(([key, title]) => (
            <option key={key} value={key}>
              {title}
            </option>
          ))}
        </select>
        {user.role === "owner" && (
          <button onClick={() => setCreateSession((value) => value + 1)}>
            <Plus size={18} /> {supplies ? "Nuevo insumo" : "Nuevo producto"}
          </button>
        )}
      </div>
      {!groups.size && (
        <p className="operationEmpty">
          {supplies && !scope.length
            ? "Agrega vasos, cucharas u otros materiales para registrar entradas y salidas."
            : "No hay artículos con estos filtros."}
        </p>
      )}
      {!!groups.size && (
        <div className="inventoryLegend" aria-label="Colores de existencias">
          {[
            ["ready", "Disponible"],
            ["low", "Bajo"],
            ["empty", "Agotado"],
            ["sales", "Sin conteo"],
          ].map(([state, title]) => (
            <span key={state}>
              <i style={{ background: stockColors[state] }} />
              {title}
            </span>
          ))}
        </div>
      )}
      <div className="stockTiles">
        {[...groups].map(([key, group]) => {
          const { family, list } = group;
          const active = list.filter((item) => item.active !== false);
          const counts = new Map();
          for (const item of active) {
            const state = stockStatus(item, minimum);
            counts.set(state, (counts.get(state) || 0) + 1);
          }
          const tracked = active.filter((item) => item.trackStock);
          const units = tracked.reduce(
            (sum, item) => sum + Number(item.stock || 0),
            0,
          );
          const restock = (counts.get("low") || 0) + (counts.get("empty") || 0);
          const soldUnits = list.reduce(
            (sum, item) => sum + (sold[item.id] || 0),
            0,
          );
          return (
            <button
              type="button"
              className="stockTile"
              key={key}
              onClick={() => select(group)}
              aria-label={"Ver existencias de " + family}
            >
              <MetricRing
                value={tracked.length ? compact.format(units) : "—"}
                total={active.length}
                series={Object.entries(stockColors).map(([state, color]) => ({
                  count: counts.get(state) || 0,
                  color,
                }))}
              />
              <span className="stockTileText">
                <small>{list[0].category}</small>
                <b>{family}</b>
                <span>
                  {supplies
                    ? tracked.length
                      ? stockQuantity(list[0], units)
                      : "Pendiente de conteo"
                    : list.length +
                      (list.length === 1
                        ? " presentación"
                        : " presentaciones") +
                      " · " +
                      soldUnits +
                      " vendidas"}
                </span>
                {restock > 0 ? (
                  <small className="stockStatus" data-status="low">
                    Reponer{list.length > 1 ? " · " + restock : ""}
                  </small>
                ) : (
                  <small>
                    {tracked.length
                      ? supplies
                        ? "Ver movimientos"
                        : stockQuantity(list[0], units) + " registradas"
                      : "Sin conteo físico"}
                  </small>
                )}
              </span>
              <ChevronRight size={18} />
            </button>
          );
        })}
      </div>
      {user.role === "owner" && (
        <InventoryItemForm
          key={createSession}
          modal={creation}
          initialSupply={supplies}
          items={items}
          user={user}
          branch={branch}
          onCreated={(next) => {
            changeScope(next);
            load();
          }}
        />
      )}
      <StockDetails
        modal={detail}
        selection={selection}
        branch={branch}
        minimum={minimum}
        onMovement={(id, options) => {
          detail.current.close();
          openEntry(id, options);
        }}
      />
    </div>
  );
}
