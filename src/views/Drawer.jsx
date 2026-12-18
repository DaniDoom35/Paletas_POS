import { CashLimit } from "../CashLimit";
import { fault } from "../services/log";
import logo from "../../1.jpeg?inline";
import { record } from "../services/log";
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
      <div className="cutBrand">
        <img src={logo} alt="La Michoacana" />
        <div>
          <strong>La Michoacana Natural Prime</strong>
          <div>
            {s.branchName} · Turno #{folio(s.id)}
          </div>
          <div>{s.userName}</div>
        </div>
      </div>
      <div className="cutDates">
        Apertura · {new Date(s.startedAt).toLocaleString("es-MX")}
        {s.endedAt && (
          <div>Cierre · {new Date(s.endedAt).toLocaleString("es-MX")}</div>
        )}
      </div>
      <div className="cutTable">
        {[
          ["Ventas · " + s.count + " tickets", s.cash + s.card + s.transfer],
          ["Fondo inicial", s.openingCash],
          ["Ventas en efectivo", s.cash],
          ["Tarjeta", s.card],
          ["Transferencia", s.transfer],
          ...(s.moves || []).map((m) => [
            (m.type === "Resguardo"
              ? "Salida · Resguardo"
              : m.amount < 0
                ? "Salida · Retiro"
                : "Entrada") +
              " · " +
              new Date(m.date).toLocaleString("es-MX") +
              " · " +
              (m.reason || "").replace(/^Resguardo · /, ""),
            m.amount,
          ]),
          ["Efectivo esperado", s.expected],
          ["Efectivo contado", s.countedCash],
          [
            s.difference
              ? s.difference < 0
                ? "Faltante"
                : "Sobrante"
              : "Diferencia",
            s.difference,
          ],
        ].map(
          ([k, v], i) =>
            v != null && (
              <div
                className={
                  "salePair " +
                  (k === "Efectivo esperado"
                    ? "expected"
                    : k === "Faltante" || k === "Sobrante"
                      ? "variance"
                      : "")
                }
                key={i}
              >
                {k}
                <strong>{mx(v)}</strong>
              </div>
            ),
        )}
      </div>
      {s.tickets?.length > 0 && (
        <section className="cutTickets">
          <h3>Tickets cobrados</h3>
          <table>
            <thead>
              <tr>
                <th>Folio y fecha</th>
                <th>Pago</th>
                <th>Total MXN</th>
              </tr>
            </thead>
            <tbody>
              {s.tickets.map((t) => (
                <tr key={t.id}>
                  <td>
                    #{folio(t.id)}
                    <small>
                      {new Date(t.date).toLocaleString("es-MX", {
                        hour12: false,
                      })}
                    </small>
                  </td>
                  <td>{t.paymentMethod}</td>
                  <td>{mx(t.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {!!s.difference && (
        <div className="cutWarning">
          <b>
            {s.review
              ? "Revisado por " +
                s.review.name +
                " · " +
                new Date(s.review.date).toLocaleString("es-MX")
              : "Pendiente de revisión por gerencia"}
          </b>
          <div>{s.explanation}</div>
          {s.review ? (
            <div>{s.review.note}</div>
          ) : (
            <div>
              Entrega el conteo real y los comprobantes al responsable. Conserva
              la diferencia registrada.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
export default function Drawer({
  user,
  branchId,
  branchName,
  onClosed,
  branches,
  chooseBranch,
}) {
  const ref = useRef(),
    [s, S] = useState(null),
    [mode, M] = useState(""),
    [error, E] = useState(""),
    [busy, B] = useState(false);
  const [counted, setCounted] = useState("");
  const diff =
    mode === "Cerrar turno" && counted !== ""
      ? Math.round((Number(counted) - s.expected) * 100) / 100
      : 0;
  async function open(id = branchId) {
    B(true);
    try {
      const active = await current(user, id);
      S(active ? await balance(active) : null);
      M(active ? "" : "Abrir caja");
      E("");
      if (!ref.current.open) ref.current.showModal();
    } finally {
      B(false);
    }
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
            if (document.querySelector(".basket .entry"))
              throw Error(
                "Termina o pausa el ticket abierto antes de cerrar el turno.",
              );
            const explanation = f.get("explanation")?.trim() || "";
            if (amount !== live.expected && !explanation)
              throw Error("Describe el resultado del segundo conteo.");
            const closed = {
              branchName,
              explanation,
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
      if (result.endedAt) {
        onClosed(result);
        return;
      }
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
      <button className="nav" title="Corte de caja" onClick={() => open()}>
        <Calculator />
        <small>Corte de caja</small>
      </button>
      {createPortal(
        <dialog
          ref={ref}
          onCancel={(e) => {
            if (busy) e.preventDefault();
          }}
          className="saleDialog drawerBox"
        >
          <div className="saleTitle">
            <h2>Corte de caja</h2>
            <button
              disabled={busy}
              aria-label="Cerrar"
              onClick={() => ref.current.close()}
            >
              <X />
            </button>
          </div>
          <div className="receiptBody">
            {user.role === "owner" && (
              <label className="cutBranch">
                Sucursal de caja
                <select
                  disabled={busy || (!!s && !!mode)}
                  value={branchId}
                  onChange={(e) => {
                    const id = e.target.value;
                    if (chooseBranch(id)) open(id);
                  }}
                >
                  {branches
                    .filter((b) => b.active !== false)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
            {s ? (
              <Summary s={{ ...s, branchName }} />
            ) : (
              <p>
                Registra el fondo inicial. Si cobras sin abrir caja, el turno
                comenzará con $0.
              </p>
            )}
            {mode !== "Cerrar turno" && (
              <CashLimit
                branchId={branchId}
                owner={user.role === "owner"}
                shift={s}
              />
            )}

            {mode ? (
              <form
                className="correction"
                key={branchId + mode}
                onSubmit={submit}
              >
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
                    onChange={(e) => setCounted(e.target.value)}
                    inputMode="decimal"
                  />
                </label>
                {s && mode !== "Cerrar turno" && (
                  <label>
                    Motivo
                    <input name="reason" required />
                  </label>
                )}
                {!!diff && (
                  <div className="cutWarning" role="status">
                    <b>
                      {diff < 0 ? "Faltan" : "Sobran"} {mx(Math.abs(diff))}
                    </b>
                    <p>
                      Vuelve a contar y verifica retiros, resguardos y formas de
                      pago. Si persiste, avisa al gerente.
                    </p>
                    <label>
                      Resultado del segundo conteo
                      <textarea
                        name="explanation"
                        required
                        maxLength={500}
                        placeholder="Qué revisaste y a quién avisaste"
                      />
                    </label>
                  </div>
                )}
                {error && <p role="alert">{error}</p>}
                <div className="actionGroup">
                  {s && (
                    <button type="button" onClick={() => M("")}>
                      Volver
                    </button>
                  )}
                  <button className="pinkBtn" disabled={busy}>
                    {mode === "Cerrar turno"
                      ? "Cerrar turno y salir"
                      : (s ? "Confirmar " : "") + mode}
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
                          setCounted("");
                          M(m);
                        }}
                      >
                        {m}
                      </button>
                    ),
                  )}
                <button
                  className="pinkBtn"
                  onClick={() => {
                    record("Impresión de turno", folio(s.id), branchId);
                    window.print();
                  }}
                >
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
export function ClosedReceipt({ s, user, close }) {
  const ref = useRef();
  React.useEffect(() => {
    ref.current.showModal();
  }, []);
  return createPortal(
    <dialog ref={ref} className="saleDialog drawerBox" onClose={close}>
      <div className="saleTitle">
        <h2>Turno cerrado</h2>
        <button aria-label="Cerrar" onClick={close}>
          <X />
        </button>
      </div>
      <div className="receiptBody">
        <Summary s={s} />
        <SendClose s={s} closedBy={user} />
        <div className="actionGroup">
          <button
            onClick={() => {
              record("Impresión de corte", folio(s.id), s.branchId, user.id);
              window.print();
            }}
          >
            <Printer size={18} />
            Imprimir
          </button>
          <button className="pinkBtn" onClick={close}>
            Cerrar
          </button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}

export function ReviewCut({ s, actor, update }) {
  const [error, E] = useState("");
  if (!s.difference || s.review) return null;
  async function save(e) {
    e.preventDefault();
    const note = new FormData(e.currentTarget).get("note").trim();
    if (!note) return E("Escribe el resultado de la revisión.");
    try {
      const updated = await db.transaction(
        "rw",
        db.shifts,
        db.auditLogs,
        async () => {
          const old = await db.shifts.get(s.id);
          if (
            !old?.endedAt ||
            old.review ||
            !(
              actor.role === "owner" ||
              (actor.role === "branch_manager" &&
                actor.branchId === old.branchId)
            )
          )
            throw Error(
              "No se puede revisar este corte. Actualiza los reportes.",
            );
          const review = {
            note,
            name: actor.name,
            id: actor.id,
            date: new Date().toISOString(),
          };
          await db.shifts.update(old.id, { review });
          await db.auditLogs.add({
            id: crypto.randomUUID(),
            branchId: old.branchId,
            actorId: actor.id,
            action: "Revisión de corte #" + folio(old.id),
            entityId: old.id,
            note,
            createdAt: review.date,
          });
          return { ...old, review };
        },
      );
      update(updated);
    } catch (err) {
      fault("Revisión de corte", err, s.branchId);
      E(err.message);
    }
  }
  return (
    <form className="correction reviewCut" onSubmit={save}>
      <label>
        Resultado de la revisión
        <textarea
          required
          name="note"
          maxLength={500}
          placeholder="Verifica tickets y movimientos. Documenta la causa y la acción tomada."
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="pinkBtn">Registrar revisión</button>
    </form>
  );
}
