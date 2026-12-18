import React, { useState, useRef, useEffect } from "react";
import {
  Plus,
  Minus,
  X,
  IceCreamCone,
  Droplets,
  Milk,
  Check,
} from "lucide-react";
import { available } from "../services/stock";
import { flavors, needsFlavor } from "./Treat";
import { priceCart } from "../services/offers";
import "./flavors.css";

const money = (n) =>
  n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
function color(name) {
  for (const [pattern, hex] of [
    [/jamaica/i, "#9b2148"],
    [/horchata|rompope/i, "#c89b57"],
    [/frutas/i, "#f47745"],
    [/chocomenta|pistache|limón|chía/i, "#7dab32"],
    [/chocolate|nutella|ferrero|café|chocochips/i, "#83513d"],
    [/fresa|rojos|chicle|gansito|grose/i, "#e44570"],
    [/mango|maracuyá|piña|mamey|cajeta/i, "#ed9415"],
    [/uva|zarzamora|yogurt|pasas/i, "#8e57be"],
    [/guayaba|sandía|piñón/i, "#fa856b"],
    [/oreo/i, "#424052"],
    [/nuez|tamarindo|almendra/i, "#b27b46"],
    [/coco|arroz|guanábana/i, "#74acac"],
  ])
    if (pattern.test(name)) return hex;
  return "#d9b451";
}
function capacity(name) {
  if (/litro/i.test(name)) return Infinity;
  if (/doble/i.test(name)) return 2;
  if (/triple/i.test(name)) return 3;
  return Number(name.match(/(\d+) bolas?/i)?.[1]) || 1;
}
export default function FlavorEditor({
  item,
  cart,
  rules,
  branchId,
  close,
  save,
}) {
  const dialog = useRef(),
    list = useRef();
  const max = needsFlavor(item) ? 1 : capacity(item.variantName || item.name);
  const [units, U] = useState(() =>
    cart
      .filter((x) => x.id === item.id)
      .flatMap((x) =>
        Array.from({ length: x.qty }, () => x.flavor?.split(" · ") || []),
      ),
  );
  const [target, T] = useState(() =>
    !cart.includes(item)
      ? units.length
      : cart
          .slice(0, cart.indexOf(item))
          .filter((x) => x.id === item.id)
          .reduce((n, x) => n + x.qty, 0),
  );
  const [replace, R] = useState(false),
    [warn, W] = useState("");
  const room = !item.trackStock || units.length < item.stock;
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  useEffect(() => {
    list.current.children[target]?.scrollIntoView({ block: "nearest" });
  }, [target, units.length]);
  const lines = [];
  for (const unit of units) {
    const flavor = unit.join(" · ");
    const existing = lines.find((x) => x.flavor === flavor);
    if (existing) existing.qty++;
    else lines.push({ ...item, flavor, qty: 1 });
  }
  const next = cart.filter((x) => x.id !== item.id);
  next.splice(
    cart.findIndex((x) => x.id === item.id),
    0,
    ...lines,
  );
  const { total, discount } = priceCart(next, rules, branchId);
  function append(flavors) {
    if (!room) return W("No hay más existencias de esta presentación.");
    U([...units, flavors]);
    T(units.length);
    R(false);
    W("");
  }
  function pick(value) {
    W("");
    let i = target;
    if (replace) {
      U(units.map((u, j) => (j === target ? [value] : u)));
      R(false);
      return;
    }
    if (!units[i] || units[i].length >= max)
      i = units.findIndex((u) => u.length === 0);
    if (i < 0) return append([value]);
    U(units.map((u, j) => (i === j ? [...u, value] : u)));
    T(i);
  }
  function remove(i) {
    U(units.filter((_, j) => j !== i));
    T(Math.max(0, Math.min(i, units.length - 2)));
    R(false);
    W("");
  }
  const counts = units.flat().reduce((a, v) => {
    a.set(v, (a.get(v) || 0) + 1);
    return a;
  }, new Map());
  return (
    <dialog
      className="flavors"
      ref={dialog}
      onCancel={close}
      aria-label="Elegir sabores"
    >
      <div className="flavorHead">
        <IceCreamCone />
        <div>
          <h2>{item.name}</h2>
          <small>
            {money(item.price)} por unidad ·{" "}
            {max === 1
              ? "Un sabor por unidad"
              : max === Infinity
                ? "Combina sabores en el mismo envase"
                : "Hasta " + max + " sabores por unidad"}
          </small>
        </div>
        <button aria-label="Cerrar sin guardar" onClick={close}>
          <X />
        </button>
      </div>
      <div className="flavorBody">
        <div className="flavorGrid">
          {Object.entries(flavors(item)).map(([group, names]) => (
            <section key={group}>
              <h3>
                {group === "Agua" ? <Droplets size={18} /> : <Milk size={18} />}
                {group}
              </h3>
              <div>
                {names.split(",").map((name) => {
                  const key = group + " / " + name,
                    n = counts.get(key),
                    blocked = item.blocked?.includes(key);
                  return (
                    <button
                      key={key}
                      disabled={
                        blocked ||
                        (available(item, key) <= (n || 0) &&
                          !(replace && units[target]?.includes(key)))
                      }
                      style={{ "--fruit": color(name) }}
                      aria-label={key}
                      onClick={() => pick(key)}
                    >
                      <i />
                      <span>
                        {name}
                        {blocked ? (
                          <small>Agotado</small>
                        ) : (
                          item.byFlavor?.[key] != null && (
                            <small>{item.byFlavor[key]} disponibles</small>
                          )
                        )}
                      </span>
                      {n > 0 && <b>{n}</b>}
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
        <aside className="portionPanel">
          <div>
            <h3>Tu pedido · {units.length}</h3>
            <small>Toca una unidad para editarla.</small>
            <small aria-live="polite">
              {replace
                ? "El siguiente sabor reemplaza la selección de la unidad " +
                  (target + 1)
                : units[target]?.length < max
                  ? "Elige para la unidad " + (target + 1)
                  : units.some((u) => !u.length)
                    ? "El siguiente sabor llena una unidad pendiente"
                    : "Cada toque agrega otra unidad"}
            </small>
          </div>
          <div className="portionList" ref={list}>
            {units.map((u, i) => (
              <div
                className={target === i ? "portion focusUnit" : "portion"}
                key={i}
              >
                <button
                  className="unitName"
                  onClick={() => {
                    T(i);
                    R(u.length >= max);
                    W("");
                  }}
                >
                  <small>
                    Unidad {i + 1} · {money(item.price)}
                  </small>
                  {u.length ? u.join(" + ") : "Sin sabor asignado"}
                </button>
                <button
                  aria-label={"Quitar unidad " + (i + 1)}
                  onClick={() => remove(i)}
                >
                  <Minus size={18} />
                </button>
                {u.length > 0 && max > 1 && (
                  <button
                    className="undoFlavor"
                    onClick={() => {
                      U(units.map((v, j) => (i === j ? v.slice(0, -1) : v)));
                      T(i);
                      R(false);
                    }}
                  >
                    Quitar último sabor
                  </button>
                )}
              </div>
            ))}
          </div>
          <button
            className="another"
            disabled={!room}
            onClick={() => append([])}
          >
            <Plus size={18} />
            Otra unidad
          </button>
          {warn && <small role="alert">{warn}</small>}
        </aside>
      </div>
      <div className="flavorFoot">
        <div>
          <small>
            {units.length} × {money(item.price)} · Subtotal{" "}
            {money(item.price * units.length)}
          </small>
          <strong>Total del ticket {money(total)}</strong>
          {discount > 0 && <small>Descuento incluido {money(discount)}</small>}
        </div>
        <button
          className="go"
          disabled={
            (!units.length && !cart.some((x) => x.id === item.id)) ||
            units.some((u) => !u.length)
          }
          onClick={() => save(next)}
        >
          <Check />
          {units.length || !cart.some((x) => x.id === item.id)
            ? "Guardar pedido"
            : "Quitar del ticket"}
        </button>
      </div>
    </dialog>
  );
}
