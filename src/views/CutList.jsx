import React, { useState, useRef } from "react";
import { Summary, ReviewCut } from "./Drawer";
import SendClose from "./SendClose";
import { shiftLabel } from "../services/drawer";
export default function CutList({
  shifts,
  setShifts,
  actor,
  b,
  s,
  branch,
  user,
  from,
  to,
}) {
  const [order, O] = useState("Recientes"),
    [id, I] = useState(""),
    [page, P] = useState(0),
    dialog = useRef();
  const name = (x) =>
    b.find((y) => y.id === x.branchId)?.name || x.branchName || x.branchId;
  const rows = shifts
    .filter(
      (x) =>
        x.endedAt &&
        (branch === "all" || x.branchId === branch) &&
        (user === "all" || x.userId === user) &&
        (!from || new Date(x.endedAt).toLocaleDateString("sv-SE") >= from) &&
        (!to || new Date(x.endedAt).toLocaleDateString("sv-SE") <= to) &&
        (order !== "Pendientes" || (x.difference && !x.review)),
    )
    .sort((a, b) =>
      order === "Mayor diferencia"
        ? Math.abs(b.difference) - Math.abs(a.difference)
        : order === "Cajero"
          ? a.userName.localeCompare(b.userName)
          : order === "Antiguos"
            ? a.endedAt.localeCompare(b.endedAt)
            : b.endedAt.localeCompare(a.endedAt),
    );
  const pages = Math.max(1, Math.ceil(rows.length / 8)),
    n = Math.min(page, pages - 1),
    x = shifts.find((t) => t.id === id);
  return (
    <div className="cutIndex">
      <div className="storeTabs">
        <strong>{rows.length} cortes</strong>
        <select
          aria-label="Ordenar cortes"
          value={order}
          onChange={(e) => {
            O(e.target.value);
            P(0);
          }}
        >
          {[
            "Recientes",
            "Antiguos",
            "Cajero",
            "Mayor diferencia",
            "Pendientes",
          ].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <button disabled={!n} onClick={() => P(n - 1)}>
          Anterior
        </button>
        {n} / {pages}
        <button disabled={n + 1 >= pages} onClick={() => P(n + 1)}>
          Siguiente
        </button>
      </div>
      {rows.slice(n * 8, n * 8 + 8).map((t) => (
        <button
          key={t.id}
          className="cutLine"
          onClick={() => {
            I(t.id);
            dialog.current.showModal();
          }}
        >
          <span>
            <b>{shiftLabel(t)}</b>
            <small>
              Cierre ·{" "}
              {new Date(t.endedAt).toLocaleString("es-MX", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </small>
          </span>
          <span>
            {t.userName}
            <small>{name(t)}</small>
          </span>
          <span>
            {t.count} tickets
            <small>
              Diferencia{" "}
              {Number(t.difference).toLocaleString("es-MX", {
                style: "currency",
                currency: "MXN",
              })}
            </small>
          </span>
          <strong>
            {t.difference
              ? t.review
                ? "Revisado"
                : "Pendiente de revisión"
              : "Cuadrado"}{" "}
            ›
          </strong>
        </button>
      ))}
      <dialog ref={dialog} className="saleDialog cutDetail">
        <div className="saleTitle">
          <b>Detalle del corte</b>
          <button onClick={() => dialog.current.close()}>Cerrar</button>
        </div>
        {x && (
          <div className="receiptBody" key={x.id}>
            <Summary
              s={{
                ...x,
                branchName: name(x),
                tickets:
                  x.tickets ||
                  s.filter(
                    (t) =>
                      t.shiftId === x.id &&
                      (x.saleIds ? x.saleIds.includes(t.id) : !t.cancelled),
                  ),
              }}
            />
            <ReviewCut
              s={x}
              actor={actor}
              update={(updated) =>
                setShifts((list) =>
                  list.map((t) => (t.id === updated.id ? updated : t)),
                )
              }
            />
            <SendClose s={x} />
          </div>
        )}
      </dialog>
    </div>
  );
}
