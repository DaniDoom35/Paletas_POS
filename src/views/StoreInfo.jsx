import React, { useState, useEffect } from "react";
import { catalog } from "../services/stock";
import { db } from "../db";
import { fault } from "../services/log";
import { loadSales } from "../services/loadSales";
export function StoreInfo({ branch, user }) {
  const [data, D] = useState(),
    [msg, M] = useState("");
  useEffect(() => {
    db.branches.get(branch).then(D);
  }, [branch]);
  if (!data) return null;
  async function save(e) {
    e.preventDefault();
    const info = Object.fromEntries(new FormData(e.target));
    for (const k in info) info[k] = info[k].trim();
    if (!info.address || !info.city) return M("Completa dirección y localidad");
    try {
      await db.transaction("rw", db.branches, db.auditLogs, async () => {
        await db.branches.update(branch, info);
        await db.auditLogs.add({
          id: crypto.randomUUID(),
          actorId: user.id,
          branchId: branch,
          createdAt: new Date().toISOString(),
          action: "Datos de sucursal",
          note: Object.values(info).join(" · "),
        });
      });
      M("Guardado para nuevos tickets de este dispositivo");
    } catch (err) {
      fault("Datos de sucursal", err, branch);
      M("No se pudo guardar");
    }
  }
  return (
    <details className="storeInfo">
      <summary>Datos del ticket · {data.name}</summary>
      <form className="storeTabs" onSubmit={save}>
        {[
          ["address", "Calle, número y colonia"],
          ["city", "Localidad y estado"],
          ["postalCode", "Código postal"],
          ["phone", "Teléfono (opcional)"],
        ].map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              name={key}
              required={key !== "phone"}
              maxLength={key === "postalCode" ? 5 : 100}
              inputMode={key === "postalCode" ? "numeric" : "text"}
              pattern={key === "postalCode" ? "[0-9]{5}" : undefined}
              defaultValue={
                key === "address" &&
                /^Sucursal (principal|norte)$/i.test(data.address)
                  ? ""
                  : data[key] || ""
              }
            />
          </label>
        ))}
        <button>Guardar datos</button>
        <small role="status">{msg}</small>
      </form>
    </details>
  );
}
const colors = [
  "#c52959",
  "#008574",
  "#d17a17",
  "#7356ac",
  "#3680be",
  "#bd523c",
];
export function Units({ branch, branches, owner }) {
  const [sales, S] = useState([]),
    [kind, K] = useState("Ventas"),
    [view, V] = useState("Barras"),
    [days, D] = useState("Todo"),
    [status, T] = useState(""),
    [stocks, F] = useState([]),
    [all, A] = useState(false),
    [cat, C] = useState("");
  useEffect(() => {
    let live = true;
    loadSales((rows) => {
      if (live)
        S(rows.filter((x) => !x.cancelled && (owner || x.branchId === branch)));
    }, T);
    return () => {
      live = false;
    };
  }, [branch]);
  useEffect(() => {
    if (kind === "Existencias")
      Promise.resolve().then(async () =>
        F(
          (
            await Promise.all(
              branches
                .filter((b) => b.id === branch || (owner && all))
                .map(async (b) =>
                  (await catalog(b.id))
                    .filter((p) => p.trackStock)
                    .map((p) => ({ ...p, branchId: b.id })),
                ),
            )
          ).flat(),
        ),
      );
  }, [kind, all, branch, branches]);
  const stock = kind === "Existencias",
    start = new Date();
  start.setHours(0, 0, 0, 0);
  if (days === "7 días") start.setDate(start.getDate() - 6);
  const list = stock
    ? stocks
    : sales
        .filter(
          (x) =>
            (all || x.branchId === branch) &&
            (days === "Todo" || new Date(x.date) >= start),
        )
        .flatMap((x) =>
          (x.items || []).map((i) => ({ ...i, branchId: x.branchId })),
        );
  const map = new Map(),
    detail = new Map();
  for (const i of list) {
    if (cat && cat !== i.category) continue;
    const place =
      branches.find((b) => b.id === i.branchId)?.name ||
      i.branchName ||
      i.branchId;
    const key = all ? place : i.category || "Otros",
      n = Number(stock ? i.stock : i.qty) || 0;
    map.set(key, (map.get(key) || 0) + n);
    const label = [
      all && place,
      i.name || "Producto",
      !stock && (i.flavor || "Sin sabor registrado"),
    ]
      .filter(Boolean)
      .join(" · ");
    detail.set(label, (detail.get(label) || 0) + n);
  }
  const rows = [...map].sort((a, b) => b[1] - a[1]),
    total = rows.reduce((n, r) => n + r[1], 0);
  let a = 0;
  const gradient = rows
    .map(([, n], i) => {
      const prev = a;
      a += (n / total) * 100;
      return colors[i % 6] + " " + prev + "% " + a + "%";
    })
    .join(",");
  return (
    <details
      className="unitPanel"
      onToggle={(e) => {
        if (!e.currentTarget.open) K("Ventas");
      }}
    >
      <summary>Unidades vendidas y existencias · Ver gráficas</summary>
      <div className="storeTabs">
        {owner && (
          <button aria-pressed={all} onClick={() => A(!all)}>
            {all ? "Comparando sucursales" : "Comparar sucursales"}
          </button>
        )}
        {[
          [kind, K, ["Ventas", "Existencias"]],
          [view, V, ["Barras", "Pastel", "Porcentajes"]],
          ...(!stock ? [[days, D, ["Hoy", "7 días", "Todo"]]] : []),
        ].map(([v, f, opts]) => (
          <select
            key={opts[0]}
            aria-label={opts[0]}
            value={v}
            onChange={(e) => f(e.target.value)}
          >
            {opts.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        ))}
        <select
          aria-label="Categoría"
          value={cat}
          onChange={(e) => C(e.target.value)}
        >
          <option value="">Todas las categorías</option>
          {[
            ...new Set(
              list
                .map((i) => i.category)
                .filter(Boolean)
                .concat(cat || []),
            ),
          ].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      </div>
      <h3>
        {total} unidades ·{" "}
        {all
          ? "Todas las sucursales"
          : branches.find((b) => b.id === branch)?.name}
      </h3>
      <small>
        {stock
          ? "Solo existencias con control físico en este dispositivo"
          : status +
            " · Ventas cobradas por presentación y combinación de sabores"}
      </small>
      {total > 0 && (
        <div className="visual">
          {view === "Pastel" && (
            <div
              className="pie"
              style={{ background: "conic-gradient(" + gradient + ")" }}
            />
          )}
          {rows.map(([label, n], i) => (
            <div key={label} style={{ "--tone": colors[i % 6] }}>
              {view === "Barras" && (
                <div
                  className="columnBar"
                  style={{ height: (120 * n) / rows[0][1] }}
                />
              )}
              <b>{label}</b>
              <div>
                {n} · {((100 * n) / total).toFixed(1)}%
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="unitRows">
        {[...detail]
          .sort((a, b) => b[1] - a[1])
          .map(([label, n]) => (
            <div key={label}>
              <span>{label}</span>
              <b>{n}</b>
            </div>
          ))}
      </div>
    </details>
  );
}
