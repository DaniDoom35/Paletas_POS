import { prefs, demo } from "../mode";
import logo from "../../1.jpeg?inline";
import { folio } from "../services/drawer";
import React, { useEffect, useState } from "react";
import { db } from "../db";
const mx = (n) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(
    n,
  );
export default function ThermalTicket({ ticket }) {
  const [branch, setBranch] = useState(null);
  useEffect(() => {
    if (ticket?.branchId) db.branches.get(ticket.branchId).then(setBranch);
  }, [ticket]);
  if (!ticket) return null;
  return (
    <div
      className="thermalTicket"
      style={{ "--paper": prefs.paper === "80" ? "78mm" : "56mm" }}
    >
      <img src={logo} alt="La Michoacana" />
      {ticket.copy && <b>COPIA</b>}
      {demo && <b>DEMOSTRACIÓN</b>}
      <b>La Michoacana Natural Prime</b>
      <span>
        Sucursal {ticket.branchName || branch?.name || ticket.branchId}
      </span>
      {ticket.branchInfo && <span>{ticket.branchInfo}</span>}
      <hr />
      <span>Folio {folio(ticket.id)}</span>
      <span>
        {new Date(ticket.date).toLocaleString("es-MX", {
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hourCycle: "h23",
        })}
      </span>
      <span>Cajero: {ticket.cashier}</span>
      <hr />
      {ticket.items.map((x, i) => (
        <div className="ticketLine" key={i}>
          <span>
            {x.qty} × {x.name} {x.flavor}
          </span>
          <span>{mx(x.qty * x.price)}</span>
          <small>{mx(x.price)} c/u</small>
        </div>
      ))}
      {ticket.offers?.map((o) => (
        <strong key={o.id}>
          {o.name} −{mx(o.amount)}
        </strong>
      ))}
      <hr />
      <div className="ticketLine">
        <span>Total MXN</span>
        <b>{mx(ticket.total)}</b>
      </div>
      <span>Pago: {ticket.paymentMethod}</span>
      {ticket.cash != null && !ticket.actions?.length && (
        <span>Recibido: {mx(ticket.cash)}</span>
      )}
      {ticket.change != null && !ticket.actions?.length && (
        <span>Cambio: {mx(ticket.change)}</span>
      )}
      <hr />
      <strong style={{ fontSize: 14 }}>
        {prefs.footer ||
          "Exige tu ticket. Si no te lo entregan, tu helado es gratis."}
      </strong>
    </div>
  );
}
