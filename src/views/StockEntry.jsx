import React, { useRef, useState } from "react";
import { ArrowLeftRight, Minus, Plus, Trash2, X } from "lucide-react";
import { db } from "../db";
import { fault } from "../services/log";
import {
  adjust,
  productFamily as group,
  unclassified,
} from "../services/stock";
import { flavorList, flavors, needsFlavor } from "./Treat";

const newLine = () => ({ id: crypto.randomUUID(), flavor: "", qty: "1" });

export default function StockEntry({
  modal,
  items,
  productId,
  setProduct,
  branch,
  branchName,
  user,
  options = {},
  onSaved,
}) {
  const product = items.find((item) => item.id === productId) || items[0];
  const [type, setType] = useState(options.type || "in");
  const [location, setLocation] = useState("counter");
  const [lines, setLines] = useState(() => [
    { ...newLine(), flavor: options.flavor || "" },
  ]);
  const [error, setError] = useState("");
  const [countDraft, keepCounts] = useState({});
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const flavorOptions = product ? flavors(product) : null;
  const paleta = product?.category === "Paletas" && Boolean(flavorOptions);
  const transfer = type === "transfer";
  const counting = type === "count";
  const requiresFlavor = Boolean(
    product &&
    (needsFlavor(product) ||
      type === "classify" ||
      transfer ||
      location === "reserve"),
  );
  const batch = type === "in" && Boolean(flavorOptions);
  const countKey = product?.id + ":" + location;

  function updateLine(id, change) {
    setLines((entries) =>
      entries.map((entry) =>
        entry.id === id ? { ...entry, ...change } : entry,
      ),
    );
    setError("");
  }
  function changeType(value) {
    setType(value);
    setLocation("counter");
    setLines((entries) => entries.slice(0, 1));
    setError("");
  }

  async function save(event) {
    event.preventDefault();
    if (locked.current || !product) return;
    const form = new FormData(event.currentTarget);
    const note = String(form.get("reason") || "").trim();
    const cause = String(form.get("cause") || "").trim();
    if (!note && type !== "in" && !transfer)
      return setError("Escribe el motivo del movimiento.");
    const reason =
      [cause, note].filter(Boolean).join(" · ") ||
      (transfer ? "Reposición" : "Entrada");
    const movements = counting
      ? flavorList(product).flatMap(({ key }) => {
          const qty = form.get("count-" + key);
          return qty == null || qty === "" ? [] : [{ qty, flavor: key }];
        })
      : type === "off"
        ? [{ qty: 0, flavor: "" }]
        : lines;
    if (!movements.length) return setError("Captura al menos una cantidad.");
    if (
      type !== "off" &&
      movements.some(
        ({ qty, flavor }) =>
          !Number.isSafeInteger(Number(qty)) ||
          Number(qty) < (counting ? 0 : 1) ||
          (requiresFlavor && !flavor),
      )
    )
      return setError("Revisa los sabores y las cantidades.");
    locked.current = true;
    setBusy(true);
    try {
      await db.transaction(
        "rw",
        db.products,
        db.deviceConfig,
        db.inventoryMovements,
        async () => {
          for (const line of movements)
            await adjust({
              branch,
              user,
              id: product.id,
              delta:
                Number(line.qty) *
                (type === "out" || (transfer && location === "counter")
                  ? -1
                  : 1),
              reason,
              flavor: line.flavor,
              classify: type === "classify",
              enabled: type !== "off",
              location:
                !transfer && location === "reserve" ? "reserve" : "counter",
              transfer,
              physicalCount: counting ? Number(line.qty) : undefined,
            });
        },
      );
      modal.current.close();
      onSaved(movements.length, product.name);
    } catch (err) {
      fault("Inventario", err, branch);
      setError(err.message || "No se pudo registrar el movimiento.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={modal}
      className="saleDialog stockEntry"
      aria-label="Registrar movimiento de inventario"
      onCancel={(event) => busy && event.preventDefault()}
    >
      <div className="saleTitle">
        <h2>{counting ? "Conteo por sabor" : "Registrar movimiento"}</h2>
        <button
          type="button"
          aria-label="Cerrar movimiento"
          disabled={busy}
          onClick={() => modal.current.close()}
        >
          <X size={20} />
        </button>
      </div>
      <form className="receiptBody stockEntryBody" onSubmit={save}>
        <fieldset disabled={busy}>
          <legend>{branchName}</legend>
          <div className="stockEntryFields">
            <label>
              Producto
              <select
                required
                name="id"
                value={product?.id || ""}
                onChange={(event) => {
                  setProduct(event.target.value);
                  changeType("in");
                  setLines([newLine()]);
                }}
              >
                {[...new Set(items.map(group))].map((family) => (
                  <optgroup key={family} label={family}>
                    {items
                      .filter((item) => group(item) === family)
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <label>
              Movimiento
              <select
                name="type"
                value={type}
                onChange={(event) => changeType(event.target.value)}
              >
                <option value="in">Entrada</option>
                <option value="out">Salida</option>
                {flavorOptions && (
                  <option value="count">Conteo físico por sabor</option>
                )}
                {paleta && product.trackStock && (
                  <option value="transfer">Traslado entre ubicaciones</option>
                )}
                {flavorOptions && (
                  <option value="classify">
                    Asignar sabor ({unclassified(product)} sin clasificar)
                  </option>
                )}
                {!product?.inventoryOnly && (
                  <option value="off">Desactivar control</option>
                )}
              </select>
            </label>
            {paleta && ["in", "out", "transfer", "count"].includes(type) && (
              <label>
                {transfer ? "Destino" : "Ubicación"}
                <select
                  name="location"
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                >
                  <option value="counter">
                    {transfer ? "Reserva → Mostrador" : "Mostrador"}
                  </option>
                  <option value="reserve">
                    {transfer ? "Mostrador → Reserva" : "Reserva (refri)"}
                  </option>
                </select>
              </label>
            )}
          </div>
          {paleta && (
            <p className="stockEntryHint">
              <ArrowLeftRight size={17} />
              {transfer
                ? "El traslado conserva las unidades totales."
                : "La caja descuenta del mostrador. Usa un traslado para surtirlo desde el refri."}
            </p>
          )}
          {counting && (
            <>
              <p className="stockEntryHint">
                Escribe la cantidad física final. Los campos vacíos conservan su
                registro.
              </p>
              {product && unclassified(product) > 0 && (
                <p className="stockEntryError">
                  Hay unidades sin clasificar. Usa «Asignar sabor» para
                  repartirlas antes de contar.
                </p>
              )}
              <div className="flavorCountGrid" key={product?.id + location}>
                {flavorList(product).map(({ key, base, label }) => {
                  const units = product.byFlavor?.[key];
                  const stored = product.reserveByFlavor?.[key] || 0;
                  const current =
                    location === "reserve" ? stored : (units || 0) - stored;
                  return (
                    <label key={key}>
                      <b>{label}</b>
                      <small>
                        {base} ·{" "}
                        {units == null
                          ? "Sin desglose"
                          : "Registradas " + current}
                      </small>
                      <input
                        aria-label={"Cantidad de " + base + " / " + label}
                        name={"count-" + key}
                        value={countDraft[countKey]?.[key] || ""}
                        onChange={(event) => {
                          const value = event.target.value;
                          keepCounts((draft) => ({
                            ...draft,
                            [countKey]: { ...draft[countKey], [key]: value },
                          }));
                        }}
                        type="number"
                        inputMode="numeric"
                        min="0"
                        step="1"
                        placeholder="Cantidad"
                      />
                    </label>
                  );
                })}
              </div>
            </>
          )}
          {type !== "off" &&
            !counting &&
            lines.map((line, index) => (
              <div className="stockEntryLine" key={line.id}>
                {flavorOptions && (
                  <label>
                    Sabor
                    <select
                      name="flavor"
                      required={requiresFlavor}
                      value={line.flavor}
                      onChange={(event) =>
                        updateLine(line.id, { flavor: event.target.value })
                      }
                    >
                      <option value="">
                        {requiresFlavor ? "Elige sabor" : "Sin clasificar"}
                      </option>
                      {Object.entries(flavorOptions).map(([base, names]) => (
                        <optgroup label={base} key={base}>
                          {names.split(",").map((name) => (
                            <option key={name} value={base + " / " + name}>
                              {name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    {paleta && line.flavor && product.trackStock && (
                      <small>
                        {product.byFlavor?.[line.flavor] == null
                          ? "Sabor pendiente de conteo"
                          : "Mostrador " +
                            (product.byFlavor[line.flavor] -
                              (product.reserveByFlavor?.[line.flavor] || 0)) +
                            " · Refri " +
                            (product.reserveByFlavor?.[line.flavor] || 0)}
                      </small>
                    )}
                  </label>
                )}
                <div className="stockQuantity">
                  <label>
                    {product?.stockUnit || "Unidades"}
                    <input
                      name="qty"
                      required
                      type="number"
                      inputMode="numeric"
                      min="1"
                      step="1"
                      value={line.qty}
                      onChange={(event) =>
                        updateLine(line.id, { qty: event.target.value })
                      }
                    />
                  </label>
                  <div>
                    {[-1, 1, 5, 10].map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-label={
                          (value < 0 ? "Restar " : "Añadir ") +
                          Math.abs(value) +
                          " en fila " +
                          (index + 1)
                        }
                        onClick={() =>
                          updateLine(line.id, {
                            qty: String(Math.max(1, Number(line.qty) + value)),
                          })
                        }
                      >
                        {value === -1 ? <Minus size={16} /> : "+" + value}
                      </button>
                    ))}
                  </div>
                </div>
                {lines.length > 1 && (
                  <button
                    type="button"
                    className="removeStockLine"
                    aria-label={"Quitar fila " + (index + 1)}
                    onClick={() =>
                      setLines((entries) =>
                        entries.filter((entry) => entry.id !== line.id),
                      )
                    }
                  >
                    <Trash2 size={17} />
                  </button>
                )}
              </div>
            ))}
          {batch && (
            <button
              className="addStockLine"
              type="button"
              onClick={() => setLines((entries) => [...entries, newLine()])}
            >
              <Plus size={18} /> Añadir otro sabor
            </button>
          )}
          <div className="stockEntryFields">
            {type === "out" && (
              <label>
                Causa de salida
                <select name="cause" required defaultValue="">
                  <option value="" disabled>
                    Elige una causa
                  </option>
                  {[
                    "Merma",
                    "Caducidad",
                    "Daño",
                    "Consumo interno",
                    "Traslado",
                    "Ajuste",
                    "Otro",
                  ].map((cause) => (
                    <option key={cause}>{cause}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {type === "out" ? "Explica qué ocurrió" : "Motivo"}
              <input
                name="reason"
                key={type}
                required={type !== "in" && !transfer}
                maxLength={220}
                defaultValue={
                  type === "in"
                    ? "Compra"
                    : transfer
                      ? "Reposición"
                      : counting
                        ? "Conteo físico"
                        : ""
                }
                placeholder="Motivo del movimiento"
              />
            </label>
          </div>
          {error && (
            <p role="alert" className="stockEntryError">
              {error}
            </p>
          )}
          <button className="pinkBtn" type="submit" disabled={!product}>
            {busy
              ? "Registrando…"
              : counting
                ? "Guardar conteo"
                : "Guardar movimiento"}
          </button>
        </fieldset>
      </form>
    </dialog>
  );
}
