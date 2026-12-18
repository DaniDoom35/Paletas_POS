import React, { useState, useEffect } from "react";
import { db } from "../db";
import { balance, matches } from "../services/drawer";
import { fault } from "../services/log";
import Tickets from "./Tickets";
const mx = (n) =>
  n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
const cents = (n) => Math.round(Number(n) * 100);
const status = (s) =>
  s.cancelled
    ? "Cancelado"
    : s.cancelRequest?.status === "pending"
      ? "Por revisar"
      : "Cobrado";
export function Activity({ rows, names }) {
  const [f, set] = useState({});
  const field = (key, label) => ({
    "aria-label": label,
    value: f[key] || "",
    onChange: (e) => set({ ...f, [key]: e.target.value }),
  });
  const dropdown = (key, label, options) => (
    <select {...field(key, label)}>
      <option value="">{label}</option>
      {options.map(([id, n]) => (
        <option key={id} value={id}>
          {n}
        </option>
      ))}
    </select>
  );
  const list = rows
    .filter((s) => {
      const time = new Date(s.date).toTimeString().slice(0, 5);
      return (
        (!f.q ||
          matches(s, f.q) ||
          s.items.some((i) =>
            i.name.toLowerCase().includes(f.q.trim().toLowerCase()),
          )) &&
        (!f.who || f.who === s.userId) &&
        (!f.pay || s.paymentMethod === f.pay) &&
        (!f.state || status(s) === f.state) &&
        (!f.from || time >= f.from) &&
        (!f.to || time <= f.to)
      );
    })
    .sort((a, b) =>
      f.order === "amount"
        ? b.total - a.total
        : (f.order === "asc" ? 1 : -1) * (new Date(a.date) - new Date(b.date)),
    );
  return (
    <section className="card activity">
      <h3>Actividad del día</h3>
      <div className="dayFields">
        <input
          type="search"
          placeholder="Folio o producto"
          {...field("q", "Folio o producto")}
        />
        {dropdown("who", "Todos los cajeros", [
          ...new Map(rows.map((s) => [s.userId, s.userName])),
        ])}
        {dropdown(
          "pay",
          "Todos los pagos",
          ["Efectivo", "Tarjeta", "Transferencia"].map((x) => [x, x]),
        )}
        {dropdown(
          "state",
          "Todos los estados",
          ["Cobrado", "Por revisar", "Cancelado"].map((x) => [x, x]),
        )}
        <label>
          Desde
          <input type="time" {...field("from", "Desde")} />
        </label>
        <label>
          Hasta
          <input type="time" {...field("to", "Hasta")} />
        </label>
        {dropdown("order", "Más recientes", [
          ["asc", "Más antiguos"],
          ["amount", "Mayor importe"],
        ])}
        <button type="button" onClick={() => set({})}>
          Limpiar filtros
        </button>
      </div>
      <p aria-live="polite">
        {f.from && f.to && f.from > f.to
          ? "Revisa el intervalo de horas."
          : list.length +
            " de " +
            rows.length +
            " tickets · Neto " +
            mx(
              list.reduce((n, s) => n + (s.cancelled ? 0 : cents(s.total)), 0) /
                100,
            ) +
            " MXN"}
      </p>
      {list.length ? (
        <Tickets sales={list} stores={names} />
      ) : (
        <p>Sin coincidencias. Prueba otros filtros.</p>
      )}
    </section>
  );
}
export function CashCheck({ branch, date, user, cash, refresh, reload }) {
  const [shifts, S] = useState([]),
    [id, I] = useState(""),
    [pieces, P] = useState(false),
    [v, V] = useState({}),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  useEffect(() => {
    let live = true;
    db.shifts
      .where("status")
      .equals("open")
      .filter((s) => s.branchId === branch)
      .toArray()
      .then((a) => Promise.all(a.map(balance)))
      .then((a) => live && S(a))
      .catch((e) => {
        fault("arqueo", e, branch);
        if (live) M("No se pudieron leer los turnos.");
      });
    return () => {
      live = false;
    };
  }, [refresh, branch]);
  const shift = shifts.find((s) => s.id === id);
  const movements = shift?.moves || [];
  const moved = (sign) =>
    movements.reduce((a, m) => a + Math.max(0, sign * cents(m.amount)), 0) /
    100;
  const opening = shift ? shift.openingCash : Number(v.opening || 0),
    entries = shift ? moved(1) : Number(v.entries || 0),
    withdrawals = shift ? moved(-1) : Number(v.withdrawals || 0),
    sales = shift ? shift.cash : cash;
  const expected = shift
    ? shift.expected
    : (cents(opening) + cents(sales) + cents(entries) - cents(withdrawals)) /
      100;
  const den = [
    100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5,
  ];
  const counted = pieces
    ? den.reduce((n, d) => n + d * Number(v[d] || 0), 0) / 100
    : Number(v.counted);
  const hasCount = pieces ? den.some((d) => v[d]) : !!v.counted;
  const diff = (cents(counted) - cents(expected)) / 100;
  const input = (k, label) => (
    <label key={k}>
      {label}
      <input
        name={k}
        inputMode={typeof k === "number" ? "numeric" : "decimal"}
        type="number"
        min="0"
        max="99999999"
        step={typeof k === "number" ? 1 : ".01"}
        value={v[k] ?? ""}
        placeholder="0"
        onChange={(e) => {
          V({ ...v, [k]: e.target.value });
          M("");
        }}
      />
    </label>
  );
  async function save(e) {
    e.preventDefault();
    if (busy || !hasCount || !date || (id && !shift)) return;
    if (diff && !v.note?.trim())
      return M(
        "Vuelve a contar y anota el motivo o indica que queda pendiente de revisión.",
      );
    B(true);
    try {
      await db.transaction(
        "rw",
        db.shifts,
        db.sales,
        db.auditLogs,
        async () => {
          if (id) {
            const latest = await db.shifts.get(id);
            if (
              latest?.status !== "open" ||
              latest.branchId !== branch ||
              JSON.stringify(latest.moves) !== JSON.stringify(movements) ||
              (await balance(latest)).expected !== expected
            )
              throw Error("Cambio");
          }
          await db.auditLogs.add({
            id: crypto.randomUUID(),
            action: "cash.check",
            actorId: user.id,
            actor: user.name,
            branchId: branch,
            date,
            createdAt: new Date().toISOString(),
            shiftId: id,
            operator: shift?.userName,
            entries,
            opening,
            cash: sales,
            withdrawals,
            counted,
            expected,
            note: v.note?.trim() || "",
            pieces: pieces
              ? Object.fromEntries(den.map((d) => [d, Number(v[d] || 0)]))
              : null,
          });
        },
      );
      V({});
      M("Arqueo guardado en esta caja. El turno sigue igual.");
      reload();
    } catch (err) {
      fault("arqueo", err, branch);
      M("No se guardó. Actualiza y verifica el saldo del turno.");
    } finally {
      B(false);
    }
  }
  return (
    <form className="cashCheck" onSubmit={save}>
      <p>
        Cuenta solo el dinero del cajón. Excluye los resguardos, pagos con
        tarjeta y transferencias. El arqueo no cierra el turno.
      </p>
      <label>
        Alcance del conteo
        <select
          value={id}
          onChange={(e) => {
            I(e.target.value);
            V({});
            M("");
          }}
        >
          <option value="">Sucursal completa · día seleccionado</option>
          {date === new Date().toLocaleDateString("sv-SE") &&
            shifts.map((s) => (
              <option key={s.id} value={s.id}>
                Turno abierto · {s.userName} ·{" "}
                {new Date(s.startedAt).toLocaleString("es-MX")}
              </option>
            ))}
        </select>
      </label>
      {shift ? (
        <p>
          Turno local desde la apertura · Fondo {mx(opening)} + entradas{" "}
          {mx(entries)} − salidas {mx(withdrawals)}. Incluye resguardos y
          reintegros automáticamente.
        </p>
      ) : (
        <>
          <p>
            Suma todas las cajas de la sucursal. Captura los movimientos del día
            una sola vez, incluidos resguardos en salidas y reintegros en
            entradas.
          </p>
          <div className="dayFields">
            {input("opening", "Fondo inicial")}
            {input("entries", "Entradas extra")}
            {input("withdrawals", "Salidas y gastos")}
          </div>
        </>
      )}
      <div className="cashBand">
        <span>
          Ventas en efectivo <b>{mx(sales)}</b>
        </span>
        <span>
          Esperado <b>{mx(expected)}</b>
        </span>
      </div>
      <div className="dayFields">
        {[false, true].map((m) => (
          <button
            type="button"
            key={String(m)}
            aria-pressed={pieces === m}
            onClick={() => {
              P(m);
              M("");
            }}
          >
            {m ? "Billetes y monedas" : "Importe directo"}
          </button>
        ))}
      </div>
      {pieces ? (
        <>
          <p>
            Escribe cuántas piezas tienes de cada valor. Junta monedas y
            billetes de $20.
          </p>
          <div className="dayFields coins">
            {den.map((d) => input(d, mx(d / 100)))}
          </div>
        </>
      ) : (
        input("counted", "Efectivo contado · MXN")
      )}
      {hasCount && (
        <div role="status" className="cashBand" data-gap={!!diff}>
          Contado {mx(counted)}{" "}
          <b>
            {diff === 0
              ? "Cuadra"
              : (diff < 0 ? "Faltan " : "Sobran ") + mx(Math.abs(diff))}
          </b>
        </div>
      )}
      <label>
        {hasCount && diff
          ? "Motivo de la diferencia · obligatorio"
          : "Observaciones"}
        <input
          name="note"
          value={v.note || ""}
          onChange={(e) => V({ ...v, note: e.target.value })}
        />
      </label>
      <button disabled={busy || !hasCount || !date || (!!id && !shift)}>
        Guardar arqueo
      </button>
      <span role="status">{msg}</span>
    </form>
  );
}
