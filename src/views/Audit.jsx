import { prefs, demo } from "../mode";
import { shiftLabel, matches, folio } from "../services/drawer";
import { adjust } from "../services/stock";
import EmployeeHistory from "./EmployeeHistory";
import Tickets from "./Tickets";
import React, { useState } from "react";
import { audit, sample } from "../services/reportsService";
import { db } from "../db";
import { supabase } from "../services/sync";
const mx = (n) =>
  n.toLocaleString("es-MX", { style: "currency", currency: "MXN" }) + " MXN";
const day = (d) => new Date(d).toLocaleDateString("sv-SE");
export default function Audit({
  s,
  branch,
  from,
  to,
  user,
  actor,
  shiftList = [],
  status,
  load,
  b,
}) {
  const [category, C] = useState("Helados"),
    [product, P] = useState(""),
    [pick, S] = useState(null);
  const names = new Map(),
    stores = new Map(b.map((x) => [x.id, x.name]));
  const [shift, setShift] = useState("");
  const shifts = new Map(
    s
      .filter(
        (x) =>
          x.shiftId &&
          (branch === "all" || x.branchId === branch) &&
          (user === "all" || x.userId === user),
      )
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((x) => [x.shiftId, x]),
  );
  const selected = shifts.has(shift) ? shift : "";
  const events = s
    .filter((x) => !selected || x.shiftId === selected)
    .flatMap((x) => {
      names.set(x.userId, x.userName || x.userId);
      if (x.branchName) stores.set(x.branchId, x.branchName);
      const sale = {
        ...x,
        kind: "sale",
        branch: x.branchId,
        user: x.userId,
        day: day(x.date),
      };
      const actions = x.actions || [];
      return [
        sale,
        ...(x.cancelled && !actions.some((a) => a.kind === "cancel")
          ? [...actions, { kind: "cancel", date: x.date }]
          : actions
        ).map((a) => ({ ...sale, kind: a.kind, ref: x.id, day: day(a.date) })),
      ];
    });
  const { rows, sales } = audit(events, {
    branch: branch === "all" ? "" : branch,
    from,
    to: to || "9999",
    category,
  });
  const history = sales
    .filter(
      (x) =>
        (user === "all" || user === x.user) &&
        (!product || x.items.some((i) => i.name === product)),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  React.useEffect(
    () => S(null),
    [branch, user, from, to, product, s, selected],
  );
  const [tab, T] = useState("Tickets"),
    [q, Q] = useState(""),
    [state, F] = useState("");
  const list = history.filter(
    (x) =>
      matches(x, q) &&
      (state === "pending"
        ? x.cancelRequest?.status === "pending"
        : !state || (state === "cancelled") === !!x.cancelled),
  );
  React.useEffect(() => S(null), [q, state]);
  async function correct(x, kind, paymentMethod, reason) {
    if (
      !["Efectivo", "Tarjeta", "Transferencia"].includes(paymentMethod) ||
      !reason ||
      !["cancel", "change", "reject"].includes(kind)
    )
      throw Error();
    await db.transaction(
      "rw",
      db.sales,
      db.auditLogs,
      db.saleItems,
      db.products,
      db.deviceConfig,
      db.inventoryMovements,
      async () => {
        const old = await db.sales.get(x.id);
        if (
          !old ||
          old.cancelled ||
          old.paymentMethod !== x.paymentMethod ||
          !(
            actor.role === "owner" ||
            (actor.role === "branch_manager" && old.branchId === actor.branchId)
          )
        )
          throw Error();
        const pending = old.cancelRequest?.status === "pending";
        if (
          old.cancelRequest?.date !== x.cancelRequest?.date ||
          old.cancelRequest?.status !== x.cancelRequest?.status ||
          (!pending && kind === "reject")
        )
          throw Error("Solicitud actualizada");
        if (pending && kind !== "change") {
          const date = new Date().toISOString();
          await db.sales.update(old.id, {
            cancelRequest: {
              ...old.cancelRequest,
              status: kind === "cancel" ? "approved" : "rejected",
              by: actor.name,
              decidedBy: actor.id,
              decision: reason,
              decidedAt: date,
            },
            syncStatus: "pendiente",
          });
          await db.auditLogs.add({
            id: crypto.randomUUID(),
            actorId: actor.id,
            branchId: old.branchId,
            createdAt: date,
            entityId: old.id,
            action:
              (kind === "cancel" ? "Autorización" : "Rechazo") +
              " de cancelación #" +
              folio(old),
            note: reason,
          });
          if (kind === "reject") return;
        }
        if (kind === "cancel")
          for (const i of await db.saleItems
            .where("saleId")
            .equals(old.id)
            .toArray()) {
            if (i.stockApplied)
              await adjust({
                user: actor,
                branch: old.branchId,
                id: i.productId,
                delta: i.qty,
                reason: "Cancelación · " + reason,
                saleId: old.id,
                returning: true,
                flavor: i.flavor,
                restoreNamed: i.stockNamed,
              });
          }
        await db.sales.update(x.id, {
          paymentMethod,
          cancelled: kind === "cancel",
          syncStatus: "pendiente",
          actions: [
            ...(old.actions || []),
            {
              kind,
              reason,
              date: new Date().toISOString(),
              actor: actor.id,
              actorName: actor.name,
              before: old.paymentMethod,
              after: paymentMethod,
              shiftId: old.shiftId,
            },
          ],
        });
      },
    );
    load();
  }
  const items = s.flatMap((x) => x.items);
  return (
    <section className="card salesPanel">
      <h3>
        {from || "Inicio"} —{" "}
        {to || new Date().toLocaleDateString("es-MX", { dateStyle: "long" })}
      </h3>
      <div className="saleTabs">
        {["Tickets", "Ventas por cajero"].map((t) => (
          <button key={t} aria-pressed={t === tab} onClick={() => T(t)}>
            {t}
          </button>
        ))}
        <small>
          {status.includes("Supabase") && !status.includes("Solo")
            ? "Datos locales y en línea"
            : "Datos locales"}
        </small>
      </div>
      <div className="saleFilters">
        <select
          aria-label="Turno"
          value={selected}
          onChange={(e) => setShift(e.target.value)}
        >
          <option value="">Todos los turnos</option>
          {[...shifts].map(([id, x]) => (
            <option key={id} value={id}>
              {x.userName} · {stores.get(x.branchId)} ·{" "}
              {shiftLabel(shiftList.find((t) => t.id === id) || x)}
            </option>
          ))}
        </select>
        {tab === "Tickets" ? (
          <>
            <input
              type="search"
              placeholder="Buscar folio"
              value={q}
              onChange={(e) => Q(e.target.value)}
            />
            <select
              aria-label="Producto"
              value={product}
              onChange={(e) => P(e.target.value)}
            >
              <option value="">Todos los productos</option>
              {[...new Set(items.map((i) => i.name))].sort().map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
            <select
              aria-label="Estado"
              value={state}
              onChange={(e) => F(e.target.value)}
            >
              <option value="">Todos los estados</option>
              <option value="pending">
                Solicitudes de cancelación (
                {s.filter((x) => x.cancelRequest?.status === "pending").length})
              </option>
              <option value="paid">Cobrados</option>
              <option value="cancelled">Cancelados</option>
            </select>
            <button
              disabled={!list.some((x) => !x.cancelled)}
              onClick={() => S(sample(list.filter((x) => !x.cancelled)))}
            >
              5 al azar
            </button>
            {pick && <button onClick={() => S(null)}>Ver todos</button>}
          </>
        ) : (
          <select
            aria-label="Categoría"
            value={category}
            onChange={(e) => C(e.target.value)}
          >
            {[
              ...new Set([
                "Helados",
                ...items.map((i) => i.category).filter(Boolean),
              ]),
            ].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        )}
      </div>
      {tab === "Tickets" ? (
        <Tickets sales={pick || list} {...{ stores, names, correct }} />
      ) : (
        <div className="teamGrid">
          {!rows.some((g) => user === "all" || user === g.user) && (
            <p>Sin ventas en este periodo.</p>
          )}
          {rows
            .filter((g) => user === "all" || user === g.user)
            .map((g) => (
              <div className="employee" key={g.branch + g.user}>
                <button
                  className="personTop"
                  onClick={(e) =>
                    e.currentTarget.nextElementSibling.showModal()
                  }
                >
                  <i>{names.get(g.user)?.[0]}</i>
                  <span>
                    <b>{names.get(g.user)}</b>
                    <small>
                      {stores.get(g.branch)} · {g.n} tickets
                    </small>
                  </span>
                  <strong>{mx(g.total)} ›</strong>
                  <small>
                    {sales
                      .filter((x) => x.user === g.user && x.branch === g.branch)
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .slice(0, 1)
                      .map(
                        (x) =>
                          "Última venta · " +
                          new Date(x.date).toLocaleString("es-MX"),
                      )}
                  </small>
                </button>
                <dialog className="person saleDialog">
                  <div className="saleTitle">
                    <h2>Ventas del periodo</h2>
                    <button
                      onClick={(e) => e.currentTarget.closest("dialog").close()}
                      aria-label="Cerrar ficha"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="personTop">
                    <i>{names.get(g.user)?.[0]}</i>
                    <span>
                      <b>{names.get(g.user)}</b>
                      <small>{stores.get(g.branch) || g.branch}</small>
                    </span>
                    <strong>{mx(g.total)}</strong>
                  </div>
                  <div className="figures">
                    {[
                      ["Tickets", g.n],
                      ["Promedio", mx(g.avg)],
                      ["Cancelaciones", g.cancel],
                      ["Cambios", g.change],
                    ].map(([label, v]) => (
                      <span key={label}>
                        <small>{label}</small>
                        <b>{v}</b>
                      </span>
                    ))}
                  </div>
                  {g.base > 0 && (
                    <small className={g.low ? "compare" : ""}>
                      Promedio de otros cajeros · {mx(g.base)}
                    </small>
                  )}
                  <h4>
                    {category} · {g.units} uds.
                  </h4>
                  {g.parts
                    .sort((a, b) => b.pct - a.pct)
                    .map((i) => (
                      <div className="mix" key={i.name}>
                        <span>{i.name}</span>
                        <div>
                          <i style={{ width: i.pct + "%" }} />
                        </div>
                        <b>{i.pct.toFixed(1)}%</b>
                        {g.base > 0 && (
                          <small className={i.high ? "compare" : ""}>
                            Otros cajeros {i.base.toFixed(1)}%
                          </small>
                        )}
                      </div>
                    ))}
                  <EmployeeHistory
                    rows={sales.filter(
                      (x) => x.user === g.user && x.branch === g.branch,
                    )}
                    stores={stores}
                    names={names}
                  />{" "}
                </dialog>
              </div>
            ))}
        </div>
      )}
      {actor.role === "owner" && (
        <details>
          <summary>Configuración de esta caja</summary>
          <select
            defaultValue={prefs.paper || "58"}
            onChange={(e) => (prefs.paper = e.target.value)}
          >
            <option value="58">58 mm</option>
            <option value="80">80 mm</option>
          </select>
          <input
            style={{ width: "85%" }}
            defaultValue={
              prefs.footer ||
              "Exige tu ticket. Si no te lo entregan, tu helado es gratis."
            }
            onChange={(e) => (prefs.footer = e.target.value.trim())}
          />
          {supabase && (
            <button
              onClick={async () => {
                const email = prompt("Correo Supabase");
                if (!email) return;
                const { error } = await supabase.auth.signInWithOtp({
                  email,
                  options: { shouldCreateUser: false },
                });
                alert(
                  error
                    ? error.message
                    : "Abre el enlace del correo en esta caja",
                );
              }}
            >
              Conectar Supabase por correo
            </button>
          )}
        </details>
      )}
    </section>
  );
}
