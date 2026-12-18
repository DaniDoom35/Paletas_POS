import React, { useState, useRef } from "react";
import { Plus, ChevronDown, X } from "lucide-react";
import { db } from "../db";
import { adjust } from "../services/stock";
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
export default function StockGroups({ items, branch, user, load, q }) {
  const [cat, C] = useState("Todas"),
    [msg, M] = useState(""),
    [active, A] = useState(null),
    [log, L] = useState([]),
    modal = useRef(),
    detail = useRef();
  const groups = new Map();
  for (const x of items.filter(
    (x) =>
      (cat === "Todas" || cat === x.category) &&
      (x.name + " " + x.category + " " + group(x))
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
      M(err.message);
    }
  }
  async function history(x) {
    A(x);
    L(
      (
        await db.inventoryMovements
          .where("productId")
          .equals(x.id)
          .filter((r) => r.branchId === branch)
          .toArray()
      ).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
    detail.current.showModal();
  }
  return (
    <>
      <div className="deskTools">
        <select
          aria-label="Categoría de inventario"
          value={cat}
          onChange={(e) => C(e.target.value)}
        >
          {["Todas", ...new Set(items.map((x) => x.category))].map((c) => (
            <option key={c}>{c}</option>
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
      <div className="groups">
        {[...groups].map(([key, list]) => (
          <details key={key} open={q !== "" || undefined}>
            <summary>
              <span>
                <b>{group(list[0])}</b>
                <small>
                  {list[0].category} · {list.length}{" "}
                  {list.length === 1 ? "presentación" : "presentaciones"}
                </small>
              </span>
              <strong>
                {list.some((x) => x.trackStock)
                  ? list
                      .filter((x) => x.trackStock)
                      .reduce((n, x) => n + x.stock, 0) + " uds."
                  : "Sin conteo"}
              </strong>
              <ChevronDown size={18} />
            </summary>
            {list.map((p) => (
              <button className="variant" key={p.id} onClick={() => history(p)}>
                <span>
                  {p.name}
                  <small>Ver movimientos</small>
                </span>
                <span>${p.price}</span>
                <b>{p.trackStock ? p.stock + " uds." : "Sin control"}</b>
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
      <dialog ref={detail} className="saleDialog">
        <div className="saleTitle">
          <h2>{active?.name}</h2>
          <button onClick={() => detail.current.close()}>
            <X />
          </button>
        </div>
        <div className="receiptBody">
          {!log.length && "Sin movimientos registrados"}
          {log.map((m) => (
            <div className="best" key={m.id}>
              <span>
                {m.reason}
                <small>
                  {fmt(m.createdAt)} · {m.userName || m.userId}
                </small>
              </span>
              <b>
                {m.before} → {m.stock}
              </b>
            </div>
          ))}
        </div>
      </dialog>
    </>
  );
}
