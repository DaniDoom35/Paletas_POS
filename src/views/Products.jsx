import React, { useState, useRef } from "react";
import { LayoutGrid, List, Plus } from "lucide-react";
import { db } from "../db";
import { queueSync } from "../services/sync";
import { fault } from "../services/log";
import { prefs } from "../mode";
import { X, Check } from "lucide-react";
import { flavorKey } from "../services/stock";
import Treat, { ArtPicker, flavors, tone } from "./Treat";
export default function Products({ ps, bs, user, load }) {
  const [, refresh] = useState(0);
  React.useEffect(() => {
    const update = () => refresh((v) => v + 1);
    window.addEventListener("art-change", update);
    return () => window.removeEventListener("art-change", update);
  }, []);
  const [grid, G] = useState(prefs.getItem("layout") !== "list"),
    [q, Q] = useState(""),
    [branch, B] = useState(""),
    [removed, R] = useState(false),
    [p, P] = useState(null),
    [del, D] = useState(false),
    [error, E] = useState(""),
    [all, A] = useState(true),
    [enabled, enable] = useState(true),
    [chosen, select] = useState([]),
    [location, locate] = useState(""),
    [rules, setRules] = useState({}),
    [changed, mark] = useState([]),
    dialog = useRef();
  async function edit(item) {
    const keys = bs.map((b) => flavorKey(b.id, item)),
      stored = await db.deviceConfig.bulkGet(keys);
    setRules(
      Object.fromEntries(bs.map((b, i) => [b.id, stored[i]?.blocked || []])),
    );
    mark([]);
    enable(removed || item.active !== false);
    select(item.branchIds || []);
    locate(branch || item.branchIds?.[0] || bs[0]?.id);

    P(item);
    D(false);
    E("");
    A(!item.branchIds);
    dialog.current.showModal();
  }
  async function save(e) {
    e.preventDefault();
    const f = new FormData(e.target),
      date = new Date().toISOString(),
      id = p.id || crypto.randomUUID();
    const price = Number(f.get("price")),
      name = f.get("name").trim(),
      branchIds = all ? null : f.getAll("branch");
    if (
      !del &&
      (!name || !Number.isFinite(price) || price < 0 || branchIds?.length === 0)
    )
      return E("Revisa nombre, precio y sucursales.");
    const next = del
      ? { ...p, active: false, deletedAt: date }
      : {
          stock: 0,
          trackStock: false,
          sku: id.slice(0, 8),
          ...p,
          id,
          name,
          price,
          basePrice: price,
          category: f.get("category"),
          variantName:
            p.category === f.get("category") ? p.variantName || p.name : name,
          active: f.has("active"),
          branchIds,
          deletedAt: null,
        };
    try {
      await db.transaction(
        "rw",
        db.products,
        db.deviceConfig,
        db.priceHistory,
        db.auditLogs,
        db.syncQueue,
        async () => {
          const old = await db.products.get(id);
          if (p.id && JSON.stringify(old) !== JSON.stringify(p))
            throw Error("Cambió el producto. Actualiza el catálogo.");
          if (!del)
            for (const branchId of new Set(changed)) {
              const key = flavorKey(branchId, next);
              const before = await db.deviceConfig.get(key);
              await db.deviceConfig.put({ key, blocked: rules[branchId] });
              await db.auditLogs.add({
                id: crypto.randomUUID(),
                actorId: user.id,
                branchId,
                entityId: id,
                action: "Disponibilidad de sabores",
                note:
                  name +
                  " · Agotados: " +
                  (rules[branchId].join(", ") || "ninguno"),
                beforeData: before,
                createdAt: date,
              });
            }
          await db.products.put(next);
          if (next.price !== old?.price)
            await db.priceHistory.add({
              id: crypto.randomUUID(),
              productId: id,
              oldPrice: old?.price,
              newPrice: next.price,
              userId: user.id,
              createdAt: date,
              branchId: null,
            });
          await db.auditLogs.add({
            id: crypto.randomUUID(),
            action: del
              ? "Producto eliminado"
              : removed
                ? "Producto restaurado"
                : old
                  ? "Edición de producto"
                  : "Alta de producto",
            actorId: user.id,
            entityId: id,
            beforeData: old,
            afterData: next,
            createdAt: date,
          });
          const { branchIds: scope, deletedAt, variantName, ...row } = next;
          await queueSync("products", row);
        },
      );
      dialog.current.close();
      await load();
    } catch (err) {
      fault("Productos", err);
      E(err.message);
    }
  }
  const rows = ps.filter(
    (x) =>
      !!x.deletedAt === removed &&
      (!branch || !x.branchIds || x.branchIds.includes(branch)) &&
      (x.name + " " + x.category).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <>
      <ArtPicker />
      <div className="storeTabs">
        <button
          aria-pressed={grid}
          onClick={() => {
            G(true);
            prefs.setItem("layout", "grid");
          }}
        >
          <LayoutGrid size={18} />
          Cuadrícula
        </button>
        <button
          aria-pressed={!grid}
          onClick={() => {
            G(false);
            prefs.setItem("layout", "list");
          }}
        >
          <List size={18} />
          Lista
        </button>
        <input
          placeholder="Buscar producto"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        <select
          aria-label="Filtrar sucursal"
          value={branch}
          onChange={(e) => B(e.target.value)}
        >
          <option value="">Todas las sucursales</option>
          {bs.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <button aria-pressed={removed} onClick={() => R(!removed)}>
          {removed ? "Volver a productos" : "Eliminados"}
        </button>
        {!removed && (
          <button
            className="pinkBtn"
            onClick={() =>
              edit({ active: true, branchIds: branch ? [branch] : null })
            }
          >
            <Plus size={18} />
            Agregar producto
          </button>
        )}
      </div>
      <div className={grid ? "catalogTiles" : "catalogRows"}>
        {rows.map((x) => (
          <button key={x.id} onClick={() => edit(x)} data-tone={tone(x)}>
            <Treat p={x} />
            <span>
              <b>{x.name}</b>
              <small>
                {x.category}{" "}
                <span className="stateTag" data-on={!!x.active}>
                  {removed ? "Eliminado" : x.active ? "Activo" : "Inactivo"}
                </span>
              </small>
            </span>
            <strong>${Number(x.price).toFixed(2)}</strong>
            <small>
              {x.branchIds
                ? bs
                    .filter((b) => x.branchIds.includes(b.id))
                    .map((b) => b.name)
                    .join(", ")
                : "Todas las sucursales"}
            </small>
            <b>{removed ? "Restaurar" : "Editar"} ›</b>
          </button>
        ))}
      </div>
      {!rows.length && <p>Sin productos para estos filtros.</p>}
      <dialog
        className="saleDialog productEditor"
        ref={dialog}
        onClose={() => P(null)}
      >
        <div className="saleTitle">
          <b>{removed ? "Restaurar" : p?.id ? "Editar" : "Nuevo"} producto</b>
          <button aria-label="Cerrar" onClick={() => dialog.current.close()}>
            <X size={21} />
          </button>
        </div>
        {p && (
          <form className="receiptBody correction" onSubmit={save}>
            <label>
              Nombre
              <input required name="name" defaultValue={p.name} />
            </label>
            <label>
              Categoría
              <select name="category" defaultValue={p.category}>
                {[
                  ...new Set([
                    "Helados",
                    "Paletas",
                    "Bebidas",
                    "Extras",
                    ...ps.map((x) => x.category),
                  ]),
                ].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Precio MXN
              <input
                required
                name="price"
                type="number"
                min="0"
                step=".01"
                defaultValue={p.price}
              />
            </label>
            <label>
              <input
                type="checkbox"
                name="active"
                checked={enabled}
                onChange={(e) => enable(e.target.checked)}
              />
              <span className="stateTag" data-on={enabled}>
                {enabled
                  ? "Activo · Disponible en caja"
                  : "Inactivo · Venta bloqueada"}
              </span>
            </label>
            <fieldset>
              <legend>Sucursales</legend>
              <label>
                <input
                  type="checkbox"
                  checked={all}
                  onChange={(e) => A(e.target.checked)}
                />
                Todas las sucursales
              </label>
              {all && (
                <small>
                  {bs
                    .filter((b) => b.active !== false)
                    .map((b) => b.name)
                    .join(" · ")}
                </small>
              )}
              {!all &&
                bs.map((b) => (
                  <label key={b.id}>
                    <input
                      type="checkbox"
                      name="branch"
                      value={b.id}
                      checked={chosen.includes(b.id)}
                      onChange={(e) =>
                        select(
                          e.target.checked
                            ? [...chosen, b.id]
                            : chosen.filter((id) => id !== b.id),
                        )
                      }
                    />
                    {b.name} {b.active === false ? "· Inactiva" : ""}
                  </label>
                ))}
            </fieldset>
            {p.id && flavors(p) && !del && (
              <fieldset className="flavorSettings">
                <legend>Disponibilidad de sabores</legend>
                <label>
                  Sucursal
                  <select
                    value={location}
                    onChange={(e) => locate(e.target.value)}
                  >
                    {bs.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
                {!all && !chosen.includes(location) ? (
                  <p>Producto sin asignar en esta sucursal.</p>
                ) : (
                  <>
                    <p>
                      {p.category === "Helados"
                        ? "Se aplica a todas las presentaciones de helado y cazuelitas."
                        : /^aguas? /i.test(p.name)
                          ? "Se aplica a los tamaños de agua."
                          : "Solo esta presentación."}
                    </p>
                    {Object.entries(flavors(p)).map(([group, names]) => (
                      <section key={group}>
                        <b>{group}</b>
                        <div>
                          {names.split(",").map((n) => {
                            const key = group + " / " + n,
                              disabled = rules[location]?.includes(key);
                            return (
                              <button
                                key={n}
                                type="button"
                                aria-pressed={!disabled}
                                onClick={() => {
                                  setRules({
                                    ...rules,
                                    [location]: disabled
                                      ? rules[location].filter((f) => f !== key)
                                      : [...rules[location], key],
                                  });
                                  mark([...changed, location]);
                                }}
                              >
                                {n}
                                <small>
                                  {disabled ? "Agotado" : "Disponible"}
                                </small>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    ))}
                  </>
                )}
              </fieldset>
            )}
            {error && <p role="alert">{error}</p>}
            {del && (
              <p>
                Se retirará de todas las sucursales. Se conservan las ventas y
                los movimientos.
              </p>
            )}
            <div className="actionGroup">
              {p.id && !removed && (
                <button type="button" onClick={() => D(!del)}>
                  {del ? "Volver" : "Eliminar"}
                </button>
              )}
              <button className={del ? "redBtn" : "pinkBtn"}>
                {del
                  ? "Confirmar eliminación"
                  : removed
                    ? "Restaurar"
                    : "Guardar producto"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
