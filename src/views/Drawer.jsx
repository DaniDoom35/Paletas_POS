import { CashLimit } from "../CashLimit";
import { fault } from "../services/log";
import SendClose from "./SendClose";
import { folio } from "../services/drawer";
import React, { useState, useRef } from "react";
import { createPortal } from "react-dom";
import { Calculator, X, Printer } from "lucide-react";
import { db } from "../db";
import { current, start, balance } from "../services/drawer";
const mx = (n) =>
  n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
export function Summary({ s }) {
  return (
    <div className="cutInfo">
      <b>
        #{folio(s.id)} · {s.userName} ·{" "}
        {new Date(s.startedAt).toLocaleString("es-MX")}
      </b>
      {[
        ["Ventas · " + s.count + " tickets", s.cash + s.card + s.transfer],
        ["Fondo inicial", s.openingCash],
        ["Ventas en efectivo", s.cash],
        ["Tarjeta", s.card],
        ["Transferencia", s.transfer],
        ...(s.moves || []).map((m) => [
          new Date(m.date).toLocaleTimeString("es-MX") + " · " + m.reason,
          m.amount,
        ]),
        ["Efectivo esperado", s.expected],
        ["Efectivo contado", s.countedCash],
        ["Diferencia", s.difference],
      ].map(
        ([k, v], i) =>
          v != null && (
            <div className="salePair" key={i}>
              {k}
              <strong>{mx(v)}</strong>
            </div>
          ),
      )}
      {s.endedAt && (
        <small>Cierre · {new Date(s.endedAt).toLocaleString("es-MX")}</small>
      )}
    </div>
  );
}
export default function Drawer({ user, branchId }) {
  const ref = useRef(),
    [s, S] = useState(null),
    [mode, M] = useState(""),
    [error, E] = useState(""),
    [busy, B] = useState(false);
  async function open() {
    const active = await current(user, branchId);
    S(active ? await balance(active) : null);
    M(active ? "" : "Abrir caja");
    E("");
    ref.current.showModal();
  }
  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      amount = Number(f.get("amount")),
      reason = f.get("reason")?.trim();
    if (busy) return;
    B(true);
    E("");
    try {
      if (!Number.isFinite(amount) || amount < 0)
        throw Error("Cantidad inválida");
      const result = await db.transaction(
        "rw",
        db.shifts,
        db.sales,
        async () => {
          const old = await current(user, branchId);
          if ((old?.id || null) !== (s?.id || null))
            throw Error(
              "Vuelve a abrir el corte para actualizar los importes.",
            );
          if (!old) return balance(await start(user, branchId, amount));
          const live = await balance(old);
          if (live.expected !== s.expected)
            throw Error("Cambió el saldo. Vuelve a abrir el corte.");
          if (mode === "Cerrar turno") {
            const closed = {
              ...live,
              status: "closed",
              endedAt: new Date().toISOString(),
              countedCash: amount,
              difference: Math.round((amount - live.expected) * 100) / 100,
            };
            await db.shifts.put(closed);
            return closed;
          }
          if (!reason) throw Error("Escribe el motivo.");
          if (["Retiro", "Resguardo"].includes(mode) && amount > live.expected)
            throw Error("El retiro supera el saldo.");
          const updated = {
            ...old,
            moves: [
              ...live.moves,
              {
                type: mode,
                reason: mode === "Resguardo" ? "Resguardo · " + reason : reason,
                amount: ["Retiro", "Resguardo"].includes(mode)
                  ? -amount
                  : amount,
                date: new Date().toISOString(),
                actorId: user.id,
              },
            ],
          };
          await db.shifts.put(updated);
          return balance(updated);
        },
      );
      window.dispatchEvent(new Event("drawer-change"));
      S(result);
      M("");
    } catch (err) {
      fault("Caja · " + mode, err, branchId);
      E(err.message);
    } finally {
      B(false);
    }
  }
  return (
    <>
      <button className="nav" title="Corte de caja" onClick={open}>
        <Calculator />
        <small>Corte de caja</small>
      </button>
      {createPortal(
        <dialog ref={ref} className="saleDialog drawerBox">
          <div className="saleTitle">
            <h2>Corte de caja</h2>
            <button aria-label="Cerrar" onClick={() => ref.current.close()}>
              <X />
            </button>
          </div>
          <div className="receiptBody">
            {s ? (
              <Summary s={s} />
            ) : (
              <p>
                Registra el fondo inicial. Si cobras sin abrir caja, el turno
                comenzará con $0.
              </p>
            )}
            <CashLimit
              branchId={branchId}
              owner={user.role === "owner"}
              shift={s}
            />
            {s?.endedAt && <SendClose s={s} />}
            {mode ? (
              <form className="correction" key={mode} onSubmit={submit}>
                <h3>{mode === "Cerrar turno" ? "Conteo final" : mode}</h3>
                <label>
                  {mode === "Cerrar turno"
                    ? "Efectivo contado"
                    : s
                      ? "Importe"
                      : "Fondo inicial"}
                  <input
                    required
                    type="number"
                    min={s && mode !== "Cerrar turno" ? ".01" : "0"}
                    step=".01"
                    name="amount"
                    inputMode="decimal"
                  />
                </label>
                {s && mode !== "Cerrar turno" && (
                  <label>
                    Motivo
                    <input name="reason" required />
                  </label>
                )}
                {error && <p role="alert">{error}</p>}
                <div className="actionGroup">
                  {s && (
                    <button type="button" onClick={() => M("")}>
                      Volver
                    </button>
                  )}
                  <button className="pinkBtn" disabled={busy}>
                    {s ? "Confirmar " : ""}
                    {mode}
                  </button>
                </div>
              </form>
            ) : (
              <div className="actionGroup">
                {!s?.endedAt &&
                  ["Entrada", "Retiro", "Resguardo", "Cerrar turno"].map(
                    (m) => (
                      <button
                        key={m}
                        onClick={() => {
                          E("");
                          M(m);
                        }}
                      >
                        {m}
                      </button>
                    ),
                  )}
                <button className="pinkBtn" onClick={() => window.print()}>
                  <Printer size={17} />
                  Imprimir
                </button>
              </div>
            )}
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
