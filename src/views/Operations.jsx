import { exportEvents } from "../services/log";
import { unclassified } from "../services/stock";
import { fault } from "../services/log.js";
import { flavors, needsFlavor } from "./Treat";
import { describeMoves } from "../services/stock";
import { Units } from "./StoreInfo";
import StockGroups, { group } from "./StockGroups";
import React, { useState, useEffect } from "react";
import { db } from "../db";
import { adjust, catalog } from "../services/stock";
import { folio, shiftLabel } from "../services/drawer";
const stamp = (d) =>
  new Date(d).toLocaleString("es-MX", {
    dateStyle: "medium",
    timeStyle: "medium",
    hourCycle: "h23",
  });
export default function Operations({ user, branch, branches, switchBranch }) {
  const [sold, totals] = useState({});
  const [items, I] = useState([]),
    [events, L] = useState([]),
    [msg, M] = useState(""),
    [view, V] = useState("Inventario"),
    [q, Q] = useState(""),
    [kind, K] = useState("in"),
    [selected, P] = useState("");
  const product = items.find((x) => x.id === selected) || items[0];
  async function load() {
    I(await catalog(branch));
    const data = await Promise.all(
      ["sales", "shifts", "inventoryMovements", "auditLogs"].map((t) =>
        db[t]
          .where(t === "auditLogs" ? "createdAt" : "branchId")
          [t === "auditLogs" ? "above" : "equals"](
            t === "auditLogs" ? "" : branch,
          )
          .toArray(),
      ),
    );
    const [sales, shifts, moves, logs] = data;
    const users = new Map(
      (await db.users.toArray()).map((x) => [x.id, x.name]),
    );
    const rows = [];
    function add(date, actor, label, detail) {
      rows.push({ date, actor: users.get(actor) || actor, label, detail });
    }
    const counts = {};
    for (const line of await db.saleItems
      .where("saleId")
      .anyOf(sales.filter((s) => !s.cancelled).map((s) => s.id))
      .toArray())
      counts[line.productId] = (counts[line.productId] || 0) + Number(line.qty);
    totals(counts);
    for (const x of sales) {
      add(
        x.date,
        x.userId,
        "Venta #" + folio(x),
        x.paymentMethod + " · $" + x.total,
      );
      for (const a of x.actions || [])
        add(
          a.date,
          a.actor,
          (a.kind === "cancel" ? "Cancelación" : "Cambio de pago") +
            " #" +
            folio(x),
          a.before + " → " + a.after + " · " + a.reason,
        );
    }
    for (const x of shifts) {
      add(
        x.startedAt,
        x.userId,
        "Apertura · " + shiftLabel(x),
        "Fondo $" + x.openingCash,
      );
      for (const m of x.moves || [])
        add(
          m.date,
          x.userId,
          m.type || (m.amount < 0 ? "Retiro" : "Entrada"),
          "$" + m.amount + " · " + m.reason,
        );
      if (x.endedAt)
        add(
          x.endedAt,
          x.userId,
          "Corte · " + shiftLabel(x),
          "Esperado $" +
            x.expected +
            " · Contado $" +
            x.countedCash +
            " · Diferencia $" +
            x.difference +
            " · " +
            (x.explanation || ""),
        );
    }
    for (const x of await describeMoves(moves))
      add(
        x.createdAt,
        x.userId,
        x.name +
          (x.flavor ? " · " + x.flavor : "") +
          " · " +
          x.before +
          " → " +
          x.stock,
        (x.named
          ? "Sabor " + x.flavorBefore + " → " + x.flavorAfter + " · "
          : "") +
          x.reason +
          (x.saleId
            ? " #" + folio({ id: x.saleId, ticketNumber: x.ticketNumber })
            : "") +
          (x.trackStock ? "" : " · Control desactivado"),
      );
    for (const x of logs.filter(
      (x) => x.branchId === branch || (!x.branchId && user.role === "owner"),
    ))
      add(
        x.createdAt,
        x.actorId,
        x.action === "cash.check" ? "Arqueo diario" : x.action,
        x.action === "cash.check"
          ? "Esperado $" + x.expected + " · Contado $" + x.counted
          : x.afterData?.name || x.note || x.entityId || "",
      );
    L(rows.sort((a, b) => b.date.localeCompare(a.date)));
  }
  useEffect(() => {
    load();
  }, [branch, view]);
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
    <div className="manager">
      <section className="card ops">
        <div className="storeTabs">
          {user.role === "owner" &&
            branches
              .filter((b) => b.active !== false)
              .map((b) => (
                <button
                  key={b.id}
                  aria-pressed={branch === b.id}
                  onClick={() => switchBranch(b.id)}
                >
                  {b.name}
                </button>
              ))}
        </div>
        <h2>
          Sucursal ·{branches.find((x) => x.id === branch)?.name} ·{" "}
          {new Date().toLocaleDateString("es-MX", { dateStyle: "full" })}
        </h2>
        <div className="deskTools">
          {["Inventario", "Bitácora"].map((n) => (
            <button
              key={n}
              aria-pressed={n === view}
              onClick={() => {
                V(n);
                Q("");
              }}
            >
              {n}
            </button>
          ))}
          {view === "Bitácora" && (
            <button
              onClick={() =>
                exportEvents(
                  events,
                  branches.find((b) => b.id === branch)?.name || branch,
                )
              }
            >
              Descargar todo · CSV
            </button>
          )}
        </div>
        {view === "Inventario" && (
          <>
            <Units
              key={events.length}
              branch={branch}
              branches={branches}
              owner={user.role === "owner"}
            />
            <p>
              Las ventas se cuentan siempre. Registra una entrada solo si deseas
              descontar existencias físicas.
            </p>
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
                        {Object.entries(flavors(product)).flatMap(
                          ([type, names]) =>
                            names.split(",").map((name) => (
                              <option
                                key={type + name}
                                value={type + " / " + name}
                              >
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
          </>
        )}
        <input
          type="search"
          placeholder="Buscar producto, fecha o persona"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        {view === "Inventario" ? (
          <StockGroups {...{ items, branch, user, load, q, sold }} />
        ) : (
          events
            .filter((x) =>
              [stamp(x.date), x.actor, x.label, x.detail]
                .join(" ")
                .toLowerCase()
                .includes(q.toLowerCase()),
            )
            .map((x, i) => (
              <div className="best" key={i}>
                <time>{stamp(x.date)}</time>
                <b>{x.actor}</b>
                <span>{x.label}</span>
                <span>{x.detail}</span>
              </div>
            ))
        )}
      </section>
    </div>
  );
}
