import React, { useState, useEffect, useRef } from "react";
import { Tag, X } from "lucide-react";
import { db } from "../db";
import { fault } from "../services/log";
import { useAuth } from "../context/AuthContext";
const weekdays = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
function details(r) {
  return [
    r.type === "free"
      ? "Por cada " + r.qty + " unidades, la de menor precio va gratis."
      : r.type === "bundle"
        ? r.qty + " unidades por $" + r.bundlePrice + " MXN."
        : r.percent + "% de descuento.",
    r.days?.length && r.days.length < 7
      ? r.days.map((i) => weekdays[i]).join(", ")
      : "Todos los días",
    r.fromDay && "Desde " + r.fromDay,
    r.toDay && "Hasta " + r.toDay,
  ]
    .filter(Boolean)
    .join(" · ");
}
export function QuickDeals({ rules, offers }) {
  const d = useRef();
  if (!rules.length) return null;
  return (
    <>
      <button className="quickDeals" onClick={() => d.current.showModal()}>
        <Tag size={17} />
        <span>{rules[0].name}</span>
        <b>Ver promociones ({rules.length})</b>
      </button>
      <dialog className="saleDialog" ref={d}>
        <div className="saleTitle">
          <b>Promociones de esta sucursal</b>
          <button aria-label="Cerrar" onClick={() => d.current.close()}>
            <X />
          </button>
        </div>
        <div className="receiptBody">
          Se aplica el mayor ahorro por categoría.
          <div className="deals">
            {rules.map((r) => (
              <article key={r.id}>
                <strong>{r.name}</strong>
                <p>{details(r)}</p>
                {offers.some((o) => o.id === r.id) && <b>Aplicada al ticket</b>}
              </article>
            ))}
          </div>
        </div>
      </dialog>
    </>
  );
}
export default function Offers({ products, branches }) {
  const { user } = useAuth(),
    [rules, R] = useState([]),
    [edit, E] = useState({}),
    [msg, M] = useState(""),
    [type, T] = useState("percent"),
    [category, C] = useState("Helados"),
    [all, A] = useState(true),
    [rev, V] = useState(0),
    form = useRef();
  const cats = [
    ...new Set(products.filter((p) => !p.deletedAt).map((p) => p.category)),
  ];
  function load() {
    db.promotions.toArray().then(R);
  }
  useEffect(load, []);
  function prepare(r) {
    E(r);
    T(r.type || "percent");
    C(r.category || "Helados");
    A(!r.branchIds && !r.branchId);
    V((x) => x + 1);
    M("");
    form.current?.scrollIntoView({ block: "center" });
  }
  async function store(r) {
    try {
      await db.transaction("rw", db.promotions, db.auditLogs, async () => {
        const old = await db.promotions.get(r.id);
        await db.promotions.put(r);
        for (const branchId of new Set([
          ...(old?.branchIds || []),
          ...(r.branchIds || branches.map((b) => b.id)),
        ]))
          await db.auditLogs.add({
            id: crypto.randomUUID(),
            actorId: user.id,
            branchId,
            action:
              "Promoción · " +
              (r.active ? "Activada o editada" : "Desactivada"),
            entityId: r.id,
            beforeData: old,
            afterData: r,
            createdAt: new Date().toISOString(),
          });
      });
      load();
      return true;
    } catch (err) {
      fault("Promoción", err);
      M("No se pudo guardar la promoción.");
    }
  }
  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.target),
      qty = Number(f.get("qty")),
      percent = Number(f.get("percent")),
      bundlePrice = Number(f.get("bundlePrice")),
      branchIds = all ? null : f.getAll("branch"),
      days = f.getAll("day").map(Number),
      fromDay = f.get("fromDay"),
      toDay = f.get("toDay"),
      productId = f.get("productId") || null;
    if (
      branchIds?.length === 0 ||
      !days.length ||
      (fromDay && toDay && fromDay > toDay)
    )
      return M("Revisa las sucursales, días y vigencia.");
    const name =
      (products.find((p) => p.id === productId)?.name || category) +
      " · " +
      (type === "free"
        ? qty + "x" + (qty - 1)
        : type === "bundle"
          ? qty + " por $" + bundlePrice
          : percent + "% de descuento");
    if (
      await store({
        id: edit.id || crypto.randomUUID(),
        name,
        type,
        category,
        qty,
        percent,
        bundlePrice,
        branchIds,
        days,
        fromDay,
        toDay,
        productId,
        active: true,
      })
    ) {
      prepare({});
      M("Guardada · " + name);
    }
  }
  return (
    <>
      <h3>Promociones automáticas</h3>
      <p>
        Elige una idea y ajusta las condiciones antes de activarla. Se aplica el
        mayor ahorro por categoría.
      </p>
      <div className="storeTabs">
        {[
          ["2x1 en paletas", "Paletas", "free", 2],
          ["3x2 en helados", "Helados", "free", 3],
          ["2 aguas por $70", "Bebidas", "bundle", 2, "menu-11"],
          ["10% en paletas", "Paletas", "percent"],
        ].map(([title, category, type, qty, productId]) => (
          <button
            key={title}
            onClick={() =>
              prepare({
                category,
                type,
                qty,
                productId,
                bundlePrice: 70,
                percent: 10,
              })
            }
          >
            {title}
          </button>
        ))}
      </div>
      <form
        className="dealForm offerEditor"
        key={rev}
        ref={form}
        onSubmit={submit}
      >
        <label>
          Categoría
          <select value={category} onChange={(e) => C(e.target.value)}>
            {cats.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Aplica a
          <select
            name="productId"
            key={category}
            defaultValue={edit.productId || ""}
          >
            <option value="">Toda la categoría</option>
            {products
              .filter((x) => !x.deletedAt && x.category === category)
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          Oferta
          <select name="type" value={type} onChange={(e) => T(e.target.value)}>
            <option value="percent">Porcentaje</option>
            <option value="bundle">Precio de paquete</option>
            <option value="free">Una unidad gratis</option>
          </select>
        </label>
        {type === "percent" ? (
          <label>
            Descuento (%)
            <input
              name="percent"
              type="number"
              min="1"
              max="99"
              required
              defaultValue={edit.percent || ""}
            />
          </label>
        ) : (
          <>
            <label>
              Unidades por grupo
              <input
                name="qty"
                type="number"
                min="2"
                max="100"
                required
                defaultValue={edit.qty || 2}
              />
            </label>
            {type === "bundle" && (
              <label>
                Precio del paquete
                <input
                  name="bundlePrice"
                  type="number"
                  min=".01"
                  step=".01"
                  required
                  defaultValue={edit.bundlePrice || ""}
                />
              </label>
            )}
          </>
        )}
        <label>
          Desde (opcional)
          <input name="fromDay" type="date" defaultValue={edit.fromDay} />
        </label>
        <label>
          Hasta (opcional)
          <input name="toDay" type="date" defaultValue={edit.toDay} />
        </label>
        <div className="offerChecks">
          {weekdays.map((day, i) => (
            <label key={i}>
              <input
                type="checkbox"
                name="day"
                value={i}
                defaultChecked={!edit.days?.length || edit.days.includes(i)}
              />
              {day}
            </label>
          ))}
        </div>
        <div className="offerChecks">
          <label>
            <input
              type="checkbox"
              checked={all}
              onChange={(e) => A(e.target.checked)}
            />
            Todas las sucursales
          </label>
          {!all &&
            branches.map((b) => (
              <label key={b.id}>
                <input
                  type="checkbox"
                  name="branch"
                  value={b.id}
                  defaultChecked={
                    edit.branchIds?.includes(b.id) || edit.branchId === b.id
                  }
                />
                {b.name}
              </label>
            ))}
        </div>
        <button className="export">
          {edit.id ? "Guardar y activar" : "Crear y activar"}
        </button>
        {edit.id && (
          <button type="button" onClick={() => prepare({})}>
            Cancelar edición
          </button>
        )}
      </form>
      <p role="status">{msg}</p>
      <div className="deals">
        {rules.map((r) => (
          <article key={r.id}>
            <span className="stateTag" data-on={r.active}>
              {r.active ? "Activa" : "Inactiva"}
            </span>
            <strong>{r.name}</strong>
            <p>{details(r)}</p>
            <small>
              {branches
                .filter((b) =>
                  r.branchIds
                    ? r.branchIds.includes(b.id)
                    : !r.branchId || r.branchId === b.id,
                )
                .map((b) => b.name)
                .join(", ")}
            </small>
            {!cats.includes(r.category) && (
              <p>Sin productos de esta categoría. Edita antes de usar.</p>
            )}
            <div className="storeTabs">
              <button onClick={() => prepare(r)}>Editar</button>
              <button onClick={() => store({ ...r, active: !r.active })}>
                {r.active ? "Desactivar" : "Activar"}
              </button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
