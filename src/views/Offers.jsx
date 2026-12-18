import { useAuth } from "../context/AuthContext";
import React, { useState, useEffect } from "react";
import { db } from "../db";
export default function Offers({ products }) {
  const { user } = useAuth();
  async function record(id, name, action) {
    await db.auditLogs.add({
      id: crypto.randomUUID(),
      actorId: user.id,
      action,
      entityId: id,
      afterData: { name },
      createdAt: new Date().toISOString(),
    });
  }
  const [rules, set] = useState([]),
    [type, T] = useState("percent");
  async function load() {
    set(await db.promotions.toArray());
  }
  useEffect(() => {
    load();
  }, []);
  async function create(e) {
    e.preventDefault();
    const form = e.currentTarget,
      f = Object.fromEntries(new FormData(form));
    const name =
      f.category +
      " · " +
      (type === "percent"
        ? f.percent + "% de descuento"
        : f.qty + " por $" + f.bundlePrice);
    const id = await db.promotions.add({
      id: crypto.randomUUID(),
      name,
      type,
      category: f.category,
      active: true,
      qty: Number(f.qty || 0),
      bundlePrice: Number(f.bundlePrice || 0),
      percent: Number(f.percent || 0),
    });
    await record(id, name, "Alta de promoción");
    form.reset();
    T("percent");
    load();
  }
  return (
    <>
      <h3>Promociones automáticas</h3>
      <p>
        Se aplican en esta caja. Se usa la mejor oferta por categoría, sin
        acumular descuentos.
      </p>
      <form className="dealForm" onSubmit={create}>
        <label>
          Categoría
          <select name="category">
            {[...new Set(products.map((x) => x.category))].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Oferta
          <select value={type} onChange={(e) => T(e.target.value)}>
            <option value="percent">Porcentaje</option>
            <option value="bundle">Paquete</option>
          </select>
        </label>
        {type === "percent" ? (
          <label>
            Descuento (%)
            <input required name="percent" type="number" min="1" max="99" />
          </label>
        ) : (
          <>
            <label>
              Piezas
              <input required name="qty" type="number" min="2" />
            </label>
            <label>
              Precio del paquete
              <input
                required
                name="bundlePrice"
                type="number"
                min=".01"
                step=".01"
              />
            </label>
          </>
        )}
        <button className="export">Crear y activar</button>
      </form>
      {rules.map((r) => (
        <div className="best" key={r.id}>
          {r.name}
          <button
            className="export"
            onClick={async () => {
              await db.promotions.update(r.id, { active: !r.active });
              await record(
                r.id,
                r.name,
                r.active ? "Baja de promoción" : "Activación de promoción",
              );
              load();
            }}
          >
            {r.active ? "Desactivar" : "Activar"}
          </button>
        </div>
      ))}
    </>
  );
}
