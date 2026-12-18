import { fault } from "../services/log.js";
import { OperatorNote } from "./AccessSettings";
import { original, folio } from "../services/drawer";
import React, { useRef, useState } from "react";
import {
  ChevronRight,
  ReceiptText,
  X,
  Printer,
  CreditCard,
  Ban,
} from "lucide-react";
import { db } from "../db";
import "./sales.css";
const mx = (n) =>
  Number(n).toLocaleString("es-MX", { style: "currency", currency: "MXN" });
const stamp = (d) =>
  new Date(d).toLocaleString("es-MX", {
    dateStyle: "short",
    timeStyle: "medium",
    hourCycle: "h23",
  });
export default function Tickets({
  sales,
  stores,
  correct,
  copy,
  names,
  request,
  renderList,
}) {
  const modal = useRef(),
    [x, set] = useState(null),
    [mode, M] = useState(""),
    [error, E] = useState(""),
    [busy, B] = useState(false);
  async function open(s) {
    const items =
      s.items ?? (await db.saleItems.where("saleId").equals(s.id).toArray());
    set({ ...s, items });
    M("");
    E("");
    modal.current.showModal();
  }
  async function submit(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      reason = f.get("reason").trim();
    if (!reason) return E("Escribe el motivo para continuar.");
    B(true);
    try {
      if (mode === "request") await request(x, reason);
      else await correct(x, mode, f.get("payment") || x.paymentMethod, reason);
      modal.current.close();
    } catch (err) {
      fault("Tickets", err);
      E("No se pudo guardar el cambio. Revisa el estado del ticket.");
    } finally {
      B(false);
    }
  }
  return (
    <div className={"saleList" + (copy ? " compactList" : "")}>
      {!sales.length && (
        <p className="noSales">No hay tickets con estos filtros.</p>
      )}
      {renderList
        ? renderList(open)
        : sales.map((s) => (
            <button className="saleRow" key={s.id} onClick={() => open(s)}>
              <span>
                <b>#{folio(s)}</b>
                <small>{stamp(s.date)}</small>
              </span>
              {!copy && (
                <span>
                  {s.userName}
                  <small>{s.branchName || stores?.get(s.branchId)}</small>
                </span>
              )}
              <span className="way">{s.paymentMethod}</span>
              <span className={s.cancelled ? "badge void" : "badge"}>
                {s.cancelled
                  ? "Cancelado"
                  : s.cancelRequest?.status === "pending"
                    ? "Por revisar"
                    : "Cobrado"}
              </span>
              <strong>{mx(s.total)}</strong>
              <ChevronRight size={18} />
            </button>
          ))}
      <dialog
        className="saleDialog"
        aria-label="Detalle del ticket"
        ref={modal}
        onCancel={(e) => busy && e.preventDefault()}
      >
        {x && (
          <>
            <div className="saleTitle">
              <ReceiptText />
              <h2>Ticket #{folio(x)}</h2>
              <button
                disabled={busy}
                aria-label="Cerrar ticket"
                onClick={() => modal.current.close()}
              >
                <X size={20} />
              </button>
            </div>
            <div className="receiptBody">
              <img className="salesLogo" src="/logo-michoacana.jpeg" />
              <div className="salePair">
                <b>
                  {x.branchName || stores?.get(x.branchId) || "La Michoacana"}
                </b>
                <time>{stamp(x.date)}</time>
              </div>
              <div className="salePair">
                {x.userName}
                <b>{x.cancelled ? "Cancelado" : x.paymentMethod}</b>
              </div>
              {x.branchInfo && <p>{x.branchInfo}</p>}
              <details className="legacyRef">
                <summary>Referencia original</summary>
                {original(x.id)} · {x.id}
              </details>
              {correct && x.local && <OperatorNote key={x.id} sale={x} />}
              <div className="soldItems">
                {x.items.map((i, j) => (
                  <div className="salePair" key={j}>
                    <span>
                      <b>
                        {i.qty} × {i.name} {i.flavor}
                      </b>
                      <small>{mx(i.price ?? i.price_unit)} c/u</small>
                    </span>
                    <b>{mx(i.subtotal ?? i.qty * (i.price ?? i.price_unit))}</b>
                  </div>
                ))}
              </div>
              {x.offers?.map((o) => (
                <div className="salePair" key={o.id}>
                  {o.name}
                  <b>−{mx(o.amount)}</b>
                </div>
              ))}
              {x.discount > 0 && !x.offers?.length && (
                <div className="salePair">
                  Descuento <b>−{mx(x.discount)}</b>
                </div>
              )}
              <div className="salePair net">
                Total MXN <strong>{mx(x.total)}</strong>
              </div>
              {x.cash != null && !x.actions?.length && (
                <div className="salePair">
                  Recibido {mx(x.cash)}
                  <span>Cambio {mx(x.change || 0)}</span>
                </div>
              )}
              <small>
                {x.cancelled ? "Cancelado" : "Cobrado"} · {x.paymentMethod}
              </small>
              {!copy &&
                x.actions?.map((a) => (
                  <p key={a.date}>
                    {stamp(a.date)} ·{" "}
                    {a.actorName || names?.get(a.actor) || "Gerencia"} ·{" "}
                    {a.kind === "cancel"
                      ? "Cancelación"
                      : a.before + " → " + a.after}{" "}
                    · {a.reason}
                  </p>
                ))}
              {x.cancelRequest && (
                <div className="cutWarning">
                  <b>
                    Solicitud de cancelación ·{" "}
                    {
                      {
                        pending: "Pendiente",
                        rejected: "Rechazada",
                        approved: "Autorizada",
                      }[x.cancelRequest.status]
                    }
                  </b>
                  <div>
                    {x.cancelRequest.name} · {stamp(x.cancelRequest.date)} ·{" "}
                    {x.cancelRequest.reason}
                  </div>
                  {x.cancelRequest.decision && (
                    <div>
                      {x.cancelRequest.by} · {x.cancelRequest.decision}
                    </div>
                  )}
                </div>
              )}
              {!x.cancelled &&
                request &&
                !mode &&
                x.cancelRequest?.status !== "pending" && (
                  <button className="redBtn" onClick={() => M("request")}>
                    Solicitar cancelación
                  </button>
                )}
              {!x.cancelled && copy && (
                <button
                  className="pinkBtn"
                  onClick={() => {
                    modal.current.close();
                    copy(x.id);
                  }}
                >
                  <Printer size={18} />
                  Reimprimir copia
                </button>
              )}
              {!x.cancelled &&
                ((correct && x.local) || mode === "request") &&
                (!mode ? (
                  <div className="actionGroup">
                    <button onClick={() => M("change")}>
                      <CreditCard size={18} />
                      Cambiar pago
                    </button>
                    <button className="redBtn" onClick={() => M("cancel")}>
                      <Ban size={18} />
                      {x.cancelRequest?.status === "pending"
                        ? "Autorizar cancelación"
                        : "Cancelar ticket"}
                    </button>
                    {x.cancelRequest?.status === "pending" && (
                      <button onClick={() => M("reject")}>
                        Rechazar solicitud
                      </button>
                    )}
                  </div>
                ) : (
                  <form className="correction" onSubmit={submit}>
                    {mode === "request" ? (
                      <b>
                        Gerencia debe autorizar la cancelación en este
                        dispositivo. La venta sigue vigente.
                      </b>
                    ) : mode === "reject" ? (
                      <b>La venta seguirá vigente.</b>
                    ) : mode === "change" ? (
                      <label>
                        Nuevo método de pago
                        <select required name="payment" defaultValue="">
                          <option value="" disabled>
                            Selecciona un método
                          </option>
                          {["Efectivo", "Tarjeta", "Transferencia"]
                            .filter((m) => m !== x.paymentMethod)
                            .map((m) => (
                              <option key={m}>{m}</option>
                            ))}
                        </select>
                      </label>
                    ) : (
                      <b>
                        Cancelar esta venta de {mx(x.total)} la descontará de
                        las ventas netas.
                      </b>
                    )}
                    <label>
                      Motivo
                      <textarea
                        required
                        name="reason"
                        rows="2"
                        maxLength="300"
                        placeholder="Describe el motivo"
                      />
                    </label>
                    {error && <p role="alert">{error}</p>}
                    <div className="actionGroup">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          M("");
                          E("");
                        }}
                      >
                        Volver
                      </button>
                      <button
                        disabled={busy}
                        className={mode === "change" ? "pinkBtn" : "redBtn"}
                      >
                        {mode === "change"
                          ? "Guardar cambio"
                          : mode === "request"
                            ? "Enviar solicitud"
                            : mode === "reject"
                              ? "Confirmar rechazo"
                              : "Confirmar cancelación"}
                      </button>
                    </div>
                  </form>
                ))}
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
