import React, { useState, useEffect } from "react";
import { Package, CircleAlert, PackageX, ClipboardCheck } from "lucide-react";
import { db } from "../db";
import { fault } from "../services/log";
import { adjust, catalog, stockStatus, unclassified } from "../services/stock";
import { flavors, needsFlavor } from "./Treat";
import { Units } from "./StoreInfo";
import StockGroups, { group } from "./StockGroups";
import "./operations.css";

const integer = new Intl.NumberFormat("es-MX");
export default function Operations({ user, branch, branches }) {
  const [sold, totals] = useState({});
  const [items, I] = useState([]);
  const [msg, M] = useState("");
  const [q, Q] = useState("");
  const [kind, K] = useState("in");
  const [selected, P] = useState("");
  const [status, setStatus] = useState("all");
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const currentBranch = branches.find((b) => b.id === branch);
  const minimum = currentBranch?.lowStock ?? 8;
  const product = items.find((x) => x.id === selected) || items[0];
  const active = items.filter((x) => x.active !== false);
  const counted = active.filter((x) => x.trackStock);
  const low = counted.filter((x) => stockStatus(x, minimum) === "low");
  const empty = counted.filter((x) => stockStatus(x, minimum) === "empty");
  const ready = counted.length - low.length - empty.length;
  const percent = counted.length
    ? Math.round((100 * ready) / counted.length)
    : null;
  const units = counted.reduce((sum, x) => sum + Number(x.stock || 0), 0);

  const load = () => setRevision((value) => value + 1);
  useEffect(() => {
    let alive = true;
    async function read() {
      try {
        const [products, sales] = await Promise.all([
          catalog(branch),
          db.sales
            .where("branchId")
            .equals(branch)
            .filter((x) => !x.cancelled)
            .primaryKeys(),
        ]);
        const lines = await db.saleItems.where("saleId").anyOf(sales).toArray();
        const counts = {};
        for (const line of lines)
          counts[line.productId] =
            (counts[line.productId] || 0) + Number(line.qty);
        if (alive) {
          I(products);
          totals(counts);
        }
      } catch (error) {
        if (alive) M("No se pudo consultar el inventario de esta sucursal.");
        fault("Inventario", error, branch);
      } finally {
        if (alive) setLoading(false);
      }
    }
    read();
    return () => {
      alive = false;
    };
  }, [branch, revision]);
  async function save(e) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    const reason =
        (f.get("cause") ? f.get("cause") + " · " : "") + f.get("reason").trim(),
      type = f.get("type");
    if (!f.get("reason").trim()) return M("Escribe el motivo");
    try {
      await db.transaction(
        "rw",
        db.products,
        db.deviceConfig,
        db.inventoryMovements,
        () =>
          adjust({
            branch,
            user,
            id: f.get("id"),
            flavor: f.get("flavor") || "",
            delta:
              type === "off"
                ? 0
                : Number(f.get("qty")) * (type === "out" ? -1 : 1),
            reason,
            classify: type === "classify",
            enabled: type !== "off",
          }),
      );
      form.reset();
      K("in");
      P(type === "in" ? f.get("id") : "");
      M(
        "Movimiento registrado · " +
          product.name +
          " · " +
          (f.get("flavor") || reason),
      );
      load();
    } catch (err) {
      fault("Operations", err);
      M(err.message);
    }
  }
  return (
    <div className="manager operationsDashboard">
      <section className="operationHero">
        <div>
          <p className="operationKicker">
            Existencias · {currentBranch?.name || "Sucursal"}
          </p>
          <h2>Resumen de inventario</h2>
          <p>Revisa qué está disponible y qué necesita reposición.</p>
        </div>
        <div className="inventoryHealth">
          <div
            className="inventoryRing"
            style={{ "--coverage": percent ?? 0 }}
            aria-hidden="true"
          >
            <strong>{loading || percent === null ? "—" : percent + "%"}</strong>
          </div>
          <div>
            <b>Con existencias suficientes</b>
            <small>
              {loading
                ? "Consultando existencias"
                : counted.length
                  ? ready +
                    " de " +
                    counted.length +
                    " presentaciones con conteo"
                  : "Sin presentaciones con conteo"}
            </small>
          </div>
        </div>
      </section>
      <div className="operationMetrics">
        {[
          {
            Icon: Package,
            label: "Unidades en existencia",
            count: units,
            hint: counted.length + " presentaciones con conteo",
            key: "tracked",
            tone: "green",
          },
          {
            Icon: CircleAlert,
            label: "Existencias bajas",
            count: low.length,
            hint: minimum
              ? "De 1 a " + minimum + " unidades"
              : "Mínimo de sucursal en 0",
            key: "low",
            tone: "amber",
          },
          {
            Icon: PackageX,
            label: "Agotadas",
            count: empty.length,
            hint: "Presentaciones sin unidades",
            key: "empty",
            tone: "rose",
          },
          {
            Icon: ClipboardCheck,
            label: "Solo ventas",
            count: active.length - counted.length,
            hint: "Sin control físico",
            key: "sales",
            tone: "blue",
          },
        ].map(({ Icon, label, count, hint, key, tone }) => (
          <button
            type="button"
            className="operationMetric"
            data-tone={tone}
            key={key}
            aria-pressed={status === key}
            onClick={() => setStatus(key)}
          >
            <span className="metricIcon">
              <Icon size={20} />
            </span>
            <span>
              <small>{label}</small>
              <strong>{loading ? "—" : integer.format(count)}</strong>
              <small>{hint}</small>
            </span>
          </button>
        ))}
      </div>
      <section className="card ops operationPanel">
        <div className="operationPanelHeading">
          <h3>Productos y presentaciones</h3>
          <span>
            Las ventas se registran aunque el producto esté sin conteo.
          </span>
        </div>
        <details className="moveForm">
          <summary>Registrar entrada, salida o asignar sabor</summary>
          <form className="deskTools" onSubmit={save}>
            <label>
              Producto
              <select
                required
                name="id"
                value={product?.id || ""}
                onChange={(e) => {
                  K("in");
                  P(e.target.value);
                }}
              >
                {[...new Set(items.map(group))].map((g) => (
                  <optgroup key={g} label={g}>
                    {items
                      .filter((p) => group(p) === g)
                      .map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.name}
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
                value={kind}
                onChange={(e) => K(e.target.value)}
              >
                <option value="in">Entrada</option>
                <option value="out">Salida</option>
                {product && flavors(product) && (
                  <option value="classify">
                    Asignar sabor ({unclassified(product)} sin clasificar)
                  </option>
                )}
                <option value="off">Desactivar control</option>
              </select>
            </label>
            <label>
              {product && flavors(product) && kind !== "off" && (
                <>
                  Sabor
                  <select
                    key={product.id + kind}
                    name="flavor"
                    required={needsFlavor(product) || kind === "classify"}
                    defaultValue=""
                  >
                    <option value="">
                      {needsFlavor(product) || kind === "classify"
                        ? "Elige sabor"
                        : "Sin clasificar"}
                    </option>
                    {Object.entries(flavors(product)).flatMap(([type, names]) =>
                      names.split(",").map((name) => (
                        <option key={type + name} value={type + " / " + name}>
                          {type} · {name}
                        </option>
                      )),
                    )}
                  </select>
                </>
              )}
            </label>
            <label>
              Unidades
              <input
                type="number"
                name="qty"
                required
                min="1"
                defaultValue="1"
              />
            </label>
            <label>
              {kind === "out" ? (
                <>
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
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </>
              ) : null}
            </label>
            <label>
              {kind === "out" ? "Explica qué ocurrió" : "Motivo"}
              <input required name="reason" placeholder="Compra, merma…" />
            </label>
            <button>Registrar</button>
            <div className="storeTabs quickUnits">
              {[-1, 1, 5, 10].map((n) => (
                <button
                  type="button"
                  key={n}
                  onClick={(e) => {
                    const input = e.currentTarget.form.elements.qty;
                    input.value = Math.max(1, Number(input.value) + n);
                  }}
                >
                  {n > 0 ? "+" : ""}
                  {n}
                </button>
              ))}
              {kind === "in" &&
                ["Compra", "Preparación", "Reposición"].map((r) => (
                  <button
                    type="button"
                    key={r}
                    onClick={(e) =>
                      (e.currentTarget.form.elements.reason.value = r)
                    }
                  >
                    {r}
                  </button>
                ))}
            </div>
          </form>
        </details>
        <p role="status">{msg}</p>

        <StockGroups
          {...{ items, branch, user, load, q, sold, status, minimum }}
          setQuery={Q}
          setStatus={setStatus}
        />
      </section>
      <section className="card ops operationPanel">
        <Units
          key={revision}
          branch={branch}
          branches={branches}
          owner={user.role === "owner"}
        />
      </section>
    </div>
  );
}
