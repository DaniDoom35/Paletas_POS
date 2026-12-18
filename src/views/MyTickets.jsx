import { matches, folio } from "../services/drawer";
import Tickets from "./Tickets";
import React, { useRef, useState } from "react";
import { db } from "../db";
import { Printer, History, X } from "lucide-react";
const mx = (n) =>
  n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
const day = (d) => new Date(d).toLocaleDateString("sv-SE");
export default function MyTickets({ user, branchId, print }) {
  const modal = useRef(),
    [sales, set] = useState([]),
    [date, D] = useState(""),
    [end, H] = useState(""),
    [query, Q] = useState("");
  async function read() {
    const rows = await db.sales
      .where("userId")
      .equals(user.id)
      .filter((x) => x.branchId === branchId)
      .toArray();
    return rows.sort((a, b) => b.date.localeCompare(a.date));
  }
  async function open() {
    D("");
    H("");
    Q("");
    set(await read());
    modal.current.showModal();
  }
  async function request(x, reason) {
    await db.transaction("rw", db.sales, db.auditLogs, async () => {
      const old = await db.sales.get(x.id);
      if (
        !old ||
        old.userId !== user.id ||
        old.branchId !== branchId ||
        old.cancelled ||
        old.cancelRequest?.status === "pending"
      )
        throw Error("Ticket no disponible");
      const date = new Date().toISOString();
      await db.sales.update(old.id, {
        cancelRequest: {
          status: "pending",
          date,
          actor: user.id,
          name: user.name,
          reason,
        },
        syncStatus: "pendiente",
      });
      await db.auditLogs.add({
        id: crypto.randomUUID(),
        action: "Solicitud de cancelación #" + folio(old.id),
        entityId: old.id,
        actorId: user.id,
        branchId,
        note: reason,
        createdAt: date,
      });
    });
    set(await read());
  }
  async function copy(id) {
    const x = await db.sales.get(id);
    if (!x || x.cancelled || x.userId !== user.id || x.branchId !== branchId)
      return alert("Ticket no disponible");
    const items = await db.saleItems.where("saleId").equals(id).toArray();
    modal.current.close();
    print({ ...x, items, cashier: x.userName, copy: true });
  }
  const filtered = sales.filter(
    (x) =>
      (!date || day(x.date) >= date) &&
      (!end || day(x.date) <= end) &&
      matches(x.id, query),
  );
  return (
    <>
      <div className="ticketTools">
        <button onClick={open}>
          <History size={18} />
          Mis tickets
        </button>
        <button
          title="Reimprimir último ticket"
          onClick={async () => {
            const x = (await read()).find((x) => !x.cancelled);
            if (x) copy(x.id);
            else alert("Aún no tienes tickets vigentes en esta caja");
          }}
        >
          <Printer size={18} />
          Reimprimir último
        </button>
      </div>
      <dialog className="paybox lookup" ref={modal}>
        <div className="posRow">
          <h2>Mis tickets</h2>
          <button
            aria-label="Cerrar historial"
            onClick={() => modal.current.close()}
          >
            <X />
          </button>
        </div>
        <p>{user.name} · Ventas en este dispositivo</p>
        <div className="findSale">
          <input
            type="search"
            placeholder="Buscar por folio"
            value={query}
            onChange={(e) => Q(e.target.value)}
          />
          <div>
            {["Recientes", "Hoy", "Ayer"].map((n, i) => {
              const d = new Date();
              d.setDate(d.getDate() - (i === 2 ? 1 : 0));
              const v = i ? day(d) : "";
              return (
                <button
                  key={n}
                  aria-pressed={date === v && end === v}
                  onClick={() => {
                    D(v);
                    H(v);
                    Q("");
                  }}
                >
                  {n}
                </button>
              );
            })}
          </div>
          <label>
            Desde
            <input
              type="date"
              value={date}
              onChange={(e) => {
                D(e.target.value);
                if (end < e.target.value) H("");
              }}
            />
          </label>
          <label>
            Hasta
            <input
              type="date"
              value={end}
              onChange={(e) => {
                H(e.target.value);
                if (e.target.value && date > e.target.value) D("");
              }}
            />
          </label>
        </div>
        <h3>
          {filtered.length} {filtered.length === 1 ? "ticket" : "tickets"} · Más
          recientes primero
        </h3>
        <div className="dailyTotals">
          <b>
            {filtered
              .filter((x) => !x.cancelled)
              .reduce((n, x) => n + x.total, 0)
              .toLocaleString("es-MX", {
                style: "currency",
                currency: "MXN",
              })}{" "}
            cobrados
          </b>
          <span>{filtered.filter((x) => x.cancelled).length} cancelados</span>
        </div>
        <Tickets sales={filtered} request={request} copy={copy} />
      </dialog>
    </>
  );
}
