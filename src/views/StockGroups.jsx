import { fault } from "../services/log.js";
import React, { useState, useRef } from "react";
import { Plus, ChevronDown, X } from "lucide-react";
import { db } from "../db";
import { folio } from "../services/drawer";
import { flavors } from "./Treat";
import {
  adjust,
  describeMoves,
  stockStatus,
  unclassified,
} from "../services/stock";
const stockLabels = {
  all: "Todos los estados",
  tracked: "Con control físico",
  low: "Existencias bajas",
  empty: "Agotadas",
  sales: "Solo ventas",
  ready: "Con existencias suficientes",
};
export const group = (p) =>
  p.family ||
  (/^(helado|cazuelita|paleta|agua) /i.test(p.name)
    ? p.name.split(" ")[0]
    : p.name);
const fmt = (d) =>
  new Date(d).toLocaleString("es-MX", {
    dateStyle: "medium",
    timeStyle: "medium",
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
}) {
  const [cat, C] = useState("Todas"),
    [msg, M] = useState(""),
    [active, A] = useState(null),
    [log, L] = useState([]),
    [filter, F] = useState("*"),
    modal = useRef(),
    detail = useRef();
  const groups = new Map();
  for (const x of items.filter(
    (x) =>
      (status === "all" ||
        (x.active !== false &&
          (status === "tracked"
            ? x.trackStock
            : stockStatus(x, minimum) === status))) &&
      (cat === "Todas" || cat === x.category) &&
      (x.name + " " + x.category + " " + group(x) + " " + (x.sku || ""))
        .toLowerCase()
        .includes(q.toLowerCase()),
  )) {
    const key = x.category + "-" + group(x);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(x);
  }
  async function create(e) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form),
      id = crypto.randomUUID(),
      name = f.get("name").trim(),
      price = Number(f.get("price")),
      qty = Number(f.get("qty"));
    if (!name || items.some((x) => x.name.toLowerCase() === name.toLowerCase()))
      return M("Indica un nombre distinto.");
    const p = {
      id,
      name,
      category: f.get("category"),
      branchIds: [branch],
      family: f.get("group").trim(),
      price,
      basePrice: price,
      active: true,
      stock: 0,
      trackStock: false,
      color: "#e6f3ef",
      sku: id.slice(0, 8),
    };
    try {
      await db.transaction(
        "rw",
        db.products,
        db.deviceConfig,
        db.inventoryMovements,
        db.auditLogs,
        db.priceHistory,
        async () => {
          await db.products.add(p);
          await db.priceHistory.add({
            id: crypto.randomUUID(),
            userId: user.id,
            branchId: branch,
            productId: id,
            newPrice: price,
            createdAt: new Date().toISOString(),
          });
          await db.auditLogs.add({
            id: crypto.randomUUID(),
            action: "Alta de producto",
            actorId: user.id,
            branchId: branch,
            entityId: id,
            afterData: p,
            createdAt: new Date().toISOString(),
          });
          if (f.get("qty") !== "")
            await adjust({
              user,
              branch,
              id,
              delta: qty,
              reason: "Existencia inicial",
              enabled: true,
            });
        },
      );
      modal.current.close();
      form.reset();
      C("Todas");
      await load();
    } catch (err) {
      fault("StockGroups", err);
      M(err.message);
    }
  }
  async function history(x) {
    A(x);
    F("*");
    const moves = await db.inventoryMovements
      .where("productId")
      .equals(x.id)
      .filter((m) => m.branchId === branch)
      .toArray();
    const recorded = new Set(moves.map((m) => m.saleId));
    const lines = await db.saleItems
      .where("productId")
      .equals(x.id)
      .filter((i) => !recorded.has(i.saleId))
      .toArray();
    const sales = await db.sales.bulkGet(lines.map((i) => i.saleId));
    lines.forEach((i, index) => {
      const s = sales[index];
      if (s?.branchId !== branch) return;
      const entry = {
        id: "line-" + i.id,
        createdAt: s.date,
        userName: s.userName,
        flavor: i.flavor,
        delta: -i.qty,
        reason: "Venta sin conteo",
        saleId: s.id,
      };
      moves.push(entry);
      if (s.cancelled) {
        const a = s.actions?.find((a) => a.kind === "cancel");
        moves.push({
          ...entry,
          id: "void-" + i.id,
          createdAt: a?.date || s.date,
          userName: a?.actorName || s.userName,
          reason: "Cancelación sin conteo",
          delta: i.qty,
        });
      }
    });
    L(
      (await describeMoves(moves)).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      ),
    );
    detail.current.showModal();
  }
  return (
    <>
      <div className="deskTools inventoryFilters">
        <input
          type="search"
          aria-label="Buscar producto o SKU"
          placeholder="Buscar producto o SKU"
          value={q}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label="Categoría de inventario"
          value={cat}
          onChange={(e) => C(e.target.value)}
        >
          {["Todas", ...new Set(items.map((x) => x.category))].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Estado de existencias"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          {Object.entries(stockLabels).map(([key, title]) => (
            <option value={key} key={key}>
              {title}
            </option>
          ))}
        </select>
        {user.role === "owner" && (
          <button
            onClick={() => {
              M("");
              modal.current.showModal();
            }}
          >
            <Plus size={18} />
            Nuevo producto
          </button>
        )}
      </div>
      {!groups.size && (
        <p className="operationEmpty">No hay productos con estos filtros.</p>
      )}
      <div className="groups">
        {[...groups].map(([key, list]) => (
          <details key={key} open={q !== "" || status !== "all" || undefined}>
            <summary>
              <span>
                <small className="groupCategory">{list[0].category}</small>
                <b>{group(list[0])}</b>
                <small>
                  {list.reduce((n, p) => n + (sold[p.id] || 0), 0)} vendidas ·{" "}
                  {list.length}{" "}
                  {list.length === 1 ? "presentación" : "presentaciones"}
                </small>
              </span>
              <strong>
                {list.some((x) => x.trackStock)
                  ? list
                      .filter((x) => x.trackStock)
                      .reduce((n, x) => n + x.stock, 0) + " uds."
                  : "Solo ventas"}
                {list.some(
                  (p) =>
                    p.active !== false &&
                    ["low", "empty"].includes(stockStatus(p, minimum)),
                ) && (
                  <small className="stockStatus" data-status="low">
                    Reponer
                  </small>
                )}
              </strong>
              <ChevronDown size={18} />
            </summary>
            {list.map((p) => (
              <button className="variant" key={p.id} onClick={() => history(p)}>
                <span>
                  {p.name}
                  <small>{sold[p.id] || 0} vendidas · Ver movimientos</small>
                </span>
                <span>${p.price}</span>
                <div className="stockVariantState">
                  <b>{p.trackStock ? p.stock + " uds." : "—"}</b>
                  <small
                    className="stockStatus"
                    data-status={
                      p.active === false ? "inactive" : stockStatus(p, minimum)
                    }
                  >
                    {p.active === false
                      ? "Inactivo"
                      : stockStatus(p, minimum) === "ready"
                        ? "Disponible"
                        : stockLabels[stockStatus(p, minimum)]}
                  </small>
                </div>
              </button>
            ))}
          </details>
        ))}
      </div>
      <dialog ref={modal} className="saleDialog">
        <div className="saleTitle">
          <h2>Nuevo producto</h2>
          <button onClick={() => modal.current.close()}>
            <X />
          </button>
        </div>
        <form className="receiptBody correction" onSubmit={create}>
          <label>
            Nombre de venta
            <input required name="name" placeholder="Helado 4 bolas" />
          </label>
          <label>
            Categoría
            <select name="category">
              {[...new Set(items.map((x) => x.category))].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            Grupo opcional
            <input name="group" placeholder="Helado" />
          </label>
          <label>
            Precio MXN
            <input required name="price" type="number" min=".01" step=".01" />
          </label>
          <label>
            Existencias iniciales
            <input
              name="qty"
              type="number"
              min="0"
              placeholder="Vacío para vender sin conteo"
            />
          </label>
          <p>
            El producto se agrega al catálogo general. El conteo corresponde a
            esta sucursal.
          </p>
          <p role="alert">{msg}</p>
          <button className="pinkBtn">Guardar producto</button>
        </form>
      </dialog>
      <dialog ref={detail} className="saleDialog stockHistory">
        <div className="saleTitle">
          <h2>{active?.name}</h2>
          <button onClick={() => detail.current.close()}>
            <X />
          </button>
        </div>
        <div className="receiptBody">
          {active && (
            <button
              className="operationExport"
              onClick={() => {
                detail.current.close();
                openEntry(active.id);
              }}
            >
              <Plus size={18} /> Registrar movimiento de este producto
            </button>
          )}
          {active && flavors(active) && (
            <>
              <label>
                Filtrar por sabor
                <select
                  aria-label="Filtrar por sabor"
                  value={filter}
                  onChange={(e) => F(e.target.value)}
                >
                  <option value="*">Todos los sabores</option>
                  {[
                    ...new Set([
                      ...Object.keys(active.byFlavor || {}),
                      ...log.map((m) => m.flavor),
                    ]),
                  ].map((v) => (
                    <option key={v} value={v}>
                      {v || "Sin clasificar"}
                    </option>
                  ))}
                </select>
              </label>
              {active.trackStock && (
                <div className="stockPills">
                  {Object.entries(active.byFlavor || {}).map(([k, n]) => (
                    <button key={k} onClick={() => F(k)}>
                      {k} · {n} uds.
                      {!!active.reserveByFlavor?.[k] && (
                        <small>
                          Mostrador {n - active.reserveByFlavor[k]} · Reserva{" "}
                          {active.reserveByFlavor[k]}
                        </small>
                      )}
                    </button>
                  ))}
                  {unclassified(active) > 0 && (
                    <span>Sin clasificar · {unclassified(active)} uds.</span>
                  )}
                </div>
              )}
            </>
          )}
          {!log.some((m) => filter === "*" || m.flavor === filter) &&
            "Sin movimientos registrados"}
          {log
            .filter((m) => filter === "*" || m.flavor === filter)
            .map((m) => (
              <div className="stockRow" key={m.id}>
                <div>
                  <b>{m.flavor || "Sin clasificar"}</b>
                  <span>
                    {m.reason}{" "}
                    {m.saleId &&
                      "· #" +
                        folio({ id: m.saleId, ticketNumber: m.ticketNumber })}
                  </span>
                  <small>
                    {fmt(m.createdAt)} · {m.userName}
                  </small>
                </div>
                <div>
                  <b>
                    {m.delta === 0 && m.named
                      ? "Asignación"
                      : (m.delta > 0 ? "+" : "") + m.delta + " uds."}
                  </b>
                  {m.named && (
                    <small>
                      Sabor {m.flavorBefore} → {m.flavorAfter}
                    </small>
                  )}
                  {m.reserveBefore != null && (
                    <small>
                      Reserva {m.reserveBefore} → {m.reserveAfter}
                    </small>
                  )}
                  {m.stock != null && (
                    <small>
                      Total {m.before} → {m.stock}
                    </small>
                  )}
                </div>
              </div>
            ))}
        </div>
      </dialog>
    </>
  );
}
