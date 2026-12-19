import React, { useState, useEffect, useRef } from "react";
import {
  Package,
  CircleAlert,
  PackageX,
  ClipboardCheck,
  Plus,
} from "lucide-react";
import { db } from "../db";
import { fault } from "../services/log";
import { catalog, stockStatus } from "../services/stock";
import StockEntry from "./StockEntry";
import DashboardBanner, { MetricRing } from "./DashboardBanner";
import { Units } from "./StoreInfo";
import StockGroups from "./StockGroups";
import "./operations.css";

const integer = new Intl.NumberFormat("es-MX");
export default function Operations({ user, branch, branches }) {
  const [sold, totals] = useState({});
  const [items, I] = useState([]);
  const [msg, M] = useState("");
  const [q, Q] = useState("");
  const entryModal = useRef(null);
  const [entrySession, setEntrySession] = useState(0);
  const [selected, P] = useState("");
  const [entryOptions, setEntryOptions] = useState({});
  const [status, setStatus] = useState("all");
  const [supplies, setSupplies] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const currentBranch = branches.find((b) => b.id === branch);
  const minimum = currentBranch?.lowStock ?? 8;
  const visibleItems = items.filter(
    (x) => Boolean(x.inventoryOnly) === supplies,
  );
  const active = visibleItems.filter((x) => x.active !== false);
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
  function openEntry(productId = "", options = {}) {
    P(productId);
    setEntryOptions(options);
    setEntrySession((value) => value + 1);
    M("");
  }
  useEffect(() => {
    if (entrySession && entryModal.current && !entryModal.current.open)
      entryModal.current.showModal();
  }, [entrySession]);
  return (
    <div className="manager operationsDashboard">
      <DashboardBanner
        section={"Existencias · " + (currentBranch?.name || "Sucursal")}
        title="Resumen de inventario"
        description="Revisa existencias y pendientes de reposición."
      >
        <div className="bannerMetric">
          <MetricRing
            value={loading || percent === null ? "—" : percent + "%"}
            total={counted.length}
            series={[
              { count: ready, color: "#16866f" },
              { count: low.length, color: "#d79334" },
              { count: empty.length, color: "#c75875" },
            ]}
          />
          <div>
            <b>
              {supplies
                ? "Insumos con existencias suficientes"
                : "Con existencias suficientes"}
            </b>
            <small>
              {loading
                ? "Consultando existencias"
                : counted.length
                  ? ready +
                    " de " +
                    counted.length +
                    (supplies
                      ? " insumos con conteo"
                      : " presentaciones con conteo")
                  : "Sin artículos con conteo"}
            </small>
          </div>
        </div>
      </DashboardBanner>
      <div className="operationMetrics">
        {[
          {
            Icon: Package,
            label: supplies ? "Insumos con conteo" : "Unidades en existencia",
            count: supplies ? counted.length : units,
            hint: supplies
              ? active.length + " insumos activos"
              : counted.length + " presentaciones con conteo",
            key: "tracked",
            value: counted.length,
            base: active.length,
            color: "#16866f",
            tone: "green",
          },
          {
            Icon: CircleAlert,
            label: "Existencias bajas",
            count: low.length,
            hint: supplies
              ? "Según el mínimo del insumo"
              : minimum
                ? "De 1 a " + minimum + " unidades"
                : "Mínimo de sucursal en 0",
            key: "low",
            value: low.length,
            base: counted.length,
            color: "#b27429",
            tone: "amber",
          },
          {
            Icon: PackageX,
            label: "Agotadas",
            count: empty.length,
            hint: supplies
              ? "Insumos sin existencias"
              : "Presentaciones sin unidades",
            key: "empty",
            value: empty.length,
            base: counted.length,
            color: "#c75875",
            tone: "rose",
          },
          {
            Icon: ClipboardCheck,
            label: supplies ? "Sin conteo" : "Solo ventas",
            count: active.length - counted.length,
            hint: "Sin control físico",
            key: "sales",
            value: active.length - counted.length,
            base: active.length,
            color: "#427ab8",
            tone: "blue",
          },
        ].map(({ Icon, label, count, hint, key, tone, value, base, color }) => (
          <button
            type="button"
            className="operationMetric"
            data-tone={tone}
            key={key}
            aria-pressed={status === key}
            onClick={() => setStatus(key)}
          >
            {base ? (
              <MetricRing
                value={Math.round((value * 100) / base) + "%"}
                total={base}
                series={[{ count: value, color }]}
              />
            ) : (
              <span className="metricIcon">
                <Icon size={20} />
              </span>
            )}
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
          <h3>
            {supplies ? "Insumos de la sucursal" : "Productos y presentaciones"}
          </h3>
          <span>
            {supplies
              ? "Materiales de uso interno."
              : "Las ventas se registran aunque el producto esté sin conteo."}
          </span>
        </div>
        <button
          type="button"
          className="operationExport"
          disabled={!visibleItems.length}
          onClick={() => openEntry(visibleItems[0]?.id)}
        >
          <Plus size={18} /> Registrar movimiento
        </button>
        {msg && <p role="status">{msg}</p>}
        <StockEntry
          key={entrySession}
          modal={entryModal}
          items={visibleItems}
          productId={selected}
          setProduct={P}
          branch={branch}
          branchName={currentBranch?.name || "Sucursal"}
          user={user}
          options={entryOptions}
          onSaved={(count, name) => {
            M(
              (count === 1
                ? "Movimiento registrado"
                : count + " movimientos registrados") +
                " · " +
                name,
            );
            load();
          }}
        />
        <StockGroups
          {...{ items, branch, user, load, q, sold, status, minimum }}
          setQuery={Q}
          setStatus={setStatus}
          supplies={supplies}
          setSupplies={setSupplies}
          openEntry={openEntry}
        />
      </section>
      {!supplies && (
        <section className="card ops operationPanel">
          <Units
            key={revision}
            branch={branch}
            branches={branches}
            owner={user.role === "owner"}
          />
        </section>
      )}
    </div>
  );
}
