import React, { useRef, useState } from "react";
import { Box, ShoppingBag, X } from "lucide-react";
import { db } from "../db";
import { fault } from "../services/log";
import { adjust } from "../services/stock";

const supplyNames = ["Vasos", "Tapas", "Cucharas", "Servilletas"];
const unitOptions = ["piezas", "paquetes", "rollos", "cajas"];
const productCategories = ["Helados", "Paletas", "Bebidas", "Extras"];

export default function InventoryItemForm({
  modal,
  initialSupply,
  items,
  user,
  branch,
  onCreated,
}) {
  const [supply, setSupply] = useState(initialSupply);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const categories = [
    ...new Set([
      ...productCategories,
      ...items
        .filter((item) => !item.inventoryOnly)
        .map((item) => item.category),
    ]),
  ];

  async function create(event) {
    event.preventDefault();
    if (saving.current) return;
    const form = new FormData(event.currentTarget);
    const title = name.trim();
    const price = Number(form.get("price") || 0);
    const qtyText = String(form.get("qty") ?? "");
    const qty = Number(qtyText);
    const minimum = Number(form.get("minimum") || 0);
    if (!title) return setError("Escribe el nombre.");
    if (!supply && (!Number.isFinite(price) || price <= 0))
      return setError("Escribe un precio de venta válido.");
    if (qtyText && (!Number.isSafeInteger(qty) || qty < 0))
      return setError("Capture una cantidad inicial entera.");
    if (supply && (!Number.isSafeInteger(minimum) || minimum < 0))
      return setError("El mínimo debe ser un entero.");
    const id = crypto.randomUUID();
    const item = {
      id,
      name: title,
      category: supply ? "Insumos" : form.get("category"),
      branchIds: [branch],
      family: supply ? "Insumos" : String(form.get("group") || "").trim(),
      price,
      basePrice: price,
      active: true,
      stock: 0,
      trackStock: false,
      sku: id.slice(0, 8),
      ...(supply
        ? {
            inventoryOnly: true,
            stockUnit: form.get("unit"),
            ...(form.get("minimum") ? { stockMinimum: minimum } : {}),
          }
        : {}),
    };
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      await db.transaction(
        "rw",
        db.products,
        db.deviceConfig,
        db.inventoryMovements,
        db.auditLogs,
        db.priceHistory,
        async () => {
          const duplicate = await db.products
            .filter(
              (current) =>
                !current.deletedAt &&
                Boolean(current.inventoryOnly) === supply &&
                (!current.branchIds || current.branchIds.includes(branch)) &&
                current.name.trim().toLocaleLowerCase("es-MX") ===
                  title.toLocaleLowerCase("es-MX"),
            )
            .first();
          if (duplicate)
            throw Error(
              "Ya existe un artículo con ese nombre en esta sucursal.",
            );
          await db.products.add(item);
          if (!supply)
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
            action: supply ? "Alta de insumo" : "Alta de producto",
            actorId: user.id,
            branchId: branch,
            entityId: id,
            afterData: item,
            createdAt: new Date().toISOString(),
          });
          if (qtyText !== "")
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
      onCreated(supply);
    } catch (err) {
      fault("Alta de inventario", err, branch);
      setError(err.message);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={modal}
      className="saleDialog inventoryItemDialog"
      aria-label={supply ? "Nuevo insumo" : "Nuevo producto"}
      onCancel={(event) => busy && event.preventDefault()}
    >
      <div className="saleTitle">
        <h2>{supply ? "Nuevo insumo" : "Nuevo producto"}</h2>
        <button
          type="button"
          aria-label="Cerrar alta"
          disabled={busy}
          onClick={() => modal.current.close()}
        >
          <X size={20} />
        </button>
      </div>
      <form className="receiptBody inventoryItemForm" onSubmit={create}>
        <fieldset disabled={busy}>
          <legend>Tipo de artículo</legend>
          <div className="inventoryKind">
            <button
              type="button"
              aria-pressed={!supply}
              onClick={() => {
                setSupply(false);
                setName("");
                setError("");
              }}
            >
              <ShoppingBag size={20} />
              <span>
                <b>Producto de venta</b>
                <small>Con precio para cobrar en caja</small>
              </span>
            </button>
            <button
              type="button"
              aria-pressed={supply}
              onClick={() => {
                setSupply(true);
                setName("");
                setError("");
              }}
            >
              <Box size={20} />
              <span>
                <b>Insumo interno</b>
                <small>Para controlar existencias</small>
              </span>
            </button>
          </div>
          {supply && (
            <div className="inventoryPresets">
              {supplyNames.map((label) => (
                <button
                  type="button"
                  key={label}
                  onClick={() => setName(label)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          <label>
            Nombre
            <input
              name="name"
              required
              value={name}
              maxLength={90}
              placeholder={supply ? "Ej. Vasos de 8 oz" : "Ej. Paleta especial"}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          {supply ? (
            <div className="inventoryItemFields">
              <label>
                Unidad de control
                <select name="unit" defaultValue="piezas">
                  {unitOptions.map((unit) => (
                    <option key={unit}>{unit}</option>
                  ))}
                </select>
              </label>
              <label>
                Aviso de reposición
                <input
                  name="minimum"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  step="1"
                  placeholder="Mínimo de la sucursal"
                />
              </label>
            </div>
          ) : (
            <div className="inventoryItemFields">
              <label>
                Categoría
                <select name="category">
                  {categories.map((category) => (
                    <option key={category}>{category}</option>
                  ))}
                </select>
              </label>
              <label>
                Precio MXN
                <input
                  name="price"
                  type="number"
                  inputMode="decimal"
                  required
                  min=".01"
                  step=".01"
                />
              </label>
              <label>
                Grupo (opcional)
                <input name="group" placeholder="Ej. Paleta" maxLength={60} />
              </label>
            </div>
          )}
          <label>
            Existencia inicial
            <input
              name="qty"
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              placeholder="Pendiente de contar"
            />
          </label>
          <p className="inventoryFormHint">
            {supply
              ? "El insumo queda en el inventario de esta sucursal."
              : "Puedes dejar vacío el conteo inicial y completarlo por sabor después."}
          </p>
          {error && <p role="alert">{error}</p>}
          <button className="pinkBtn" type="submit">
            {busy
              ? "Guardando…"
              : supply
                ? "Guardar insumo"
                : "Guardar producto"}
          </button>
        </fieldset>
      </form>
    </dialog>
  );
}
