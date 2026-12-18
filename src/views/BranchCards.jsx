import { keyFor } from "../CashLimit";
import React, { useState, useRef } from "react";
import { Store, Plus, X } from "lucide-react";
import { db, terminal } from "../db";
import { fault } from "../services/log";
import { queueSync } from "../services/sync";
export function BranchCards({ bs, user, load }) {
  const [item, I] = useState(null),
    [active, A] = useState(true),
    [msg, M] = useState(""),
    dialog = useRef();
  async function open(b) {
    const pref = b.id ? await db.deviceConfig.get(keyFor(b.id)) : null;
    I({ ...b, limit: pref?.amount || "" });
    A(b.active !== false);
    M("");
    dialog.current.showModal();
  }
  async function save(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    for (const k in data) data[k] = data[k].trim();
    const limit = Number(data.limit);
    delete data.limit;
    const next = {
      ...item,
      ...data,
      lowStock: Number(data.lowStock),
      active,
      id: item.id || crypto.randomUUID(),
    };
    delete next.limit;
    if (
      !next.name ||
      bs.some(
        (b) =>
          b.id !== next.id && b.name.toLowerCase() === next.name.toLowerCase(),
      )
    )
      return M("Escribe un nombre único.");
    try {
      await db.transaction(
        "rw",
        db.branches,
        db.deviceConfig,
        db.shifts,
        db.auditLogs,
        db.syncQueue,
        async () => {
          if (!active) {
            if ((await terminal()).branchId === next.id)
              throw Error("Primero cambia la sucursal autorizada en Usuarios.");
            if (
              await db.shifts
                .where("branchId")
                .equals(next.id)
                .filter((s) => s.status === "open")
                .count()
            )
              throw Error("Cierra los turnos antes de desactivar la sucursal.");
          }
          await db.deviceConfig.put({ key: keyFor(next.id), amount: limit });
          if (limit !== Number(item.limit))
            await db.auditLogs.add({
              id: crypto.randomUUID(),
              actorId: user.id,
              branchId: next.id,
              action: "Límite de efectivo",
              note: "$" + (item.limit || 0) + " → $" + limit,
              createdAt: new Date().toISOString(),
            });
          await db.branches.put(next);
          await db.auditLogs.add({
            id: crypto.randomUUID(),
            actorId: user.id,
            branchId: next.id,
            action: item.id ? "Editar sucursal" : "Alta de sucursal",
            entityId: next.id,
            beforeData: item,
            afterData: next,
            createdAt: new Date().toISOString(),
          });
          await queueSync("branches", {
            id: next.id,
            name: next.name,
            address: next.address,
            active,
          });
        },
      );
      dialog.current.close();
      await load();
      window.dispatchEvent(new Event("branch-change"));
    } catch (err) {
      fault("Sucursal", err);
      M(err.message);
    }
  }
  return (
    <div className="branchesUI">
      <div className="storeTabs">
        <h3>Sucursales · {bs.length}</h3>
        <button className="pinkBtn" onClick={() => open({})}>
          <Plus size={18} />
          Nueva sucursal
        </button>
      </div>
      <div className="branchCards">
        {bs.map((b) => (
          <button key={b.id} onClick={() => open(b)}>
            <Store size={28} />
            <span className="stateTag" data-on={b.active !== false}>
              {b.active === false ? "Inactiva" : "Activa"}
            </span>
            <strong>{b.name}</strong>
            <span>{b.address || "Falta dirección"}</span>
            <span>
              {b.city}{" "}
              {b.postalCode ? "C.P. " + b.postalCode : "Sin código postal"}
            </span>
            <span>{b.phone || "Sin teléfono"}</span>
            <footer>
              Stock bajo · {b.lowStock ?? 8} uds.<b>Editar ›</b>
            </footer>
          </button>
        ))}
      </div>
      <dialog
        ref={dialog}
        className="saleDialog branchEditor"
        onClose={() => I(null)}
      >
        <div className="saleTitle">
          <b>{item?.id ? "Editar sucursal" : "Nueva sucursal"}</b>
          <button aria-label="Cerrar" onClick={() => dialog.current.close()}>
            <X />
          </button>
        </div>
        {item && (
          <form onSubmit={save} className="receiptBody correction">
            <button
              className="stateTag"
              type="button"
              role="switch"
              aria-checked={active}
              data-on={active}
              onClick={() => A(!active)}
            >
              {active ? "Activa · Desactivar" : "Inactiva · Activar"}
            </button>
            <b>Información para nuevos tickets</b>
            {Object.entries({
              name: "Sucursal",
              address: "Calle, número y colonia",
              city: "Localidad y estado",
              postalCode: "Código postal",
              phone: "Teléfono",
              lowStock: "Aviso de stock bajo (unidades)",
            }).map(([k, v]) => (
              <label key={k}>
                {v}
                <input
                  name={k}
                  defaultValue={item[k] ?? (k === "lowStock" ? 8 : "")}
                  required={k === "name" || k === "lowStock"}
                  type={k === "lowStock" ? "number" : "text"}
                  min="0"
                  pattern={k === "postalCode" ? "[0-9]{5}" : undefined}
                  inputMode={k === "postalCode" ? "numeric" : undefined}
                  maxLength={k === "postalCode" ? 5 : 100}
                />
              </label>
            ))}
            <label>
              Aviso de resguardo · Efectivo en caja (MXN)
              <input
                type="number"
                step=".01"
                min="0"
                name="limit"
                defaultValue={item.limit}
                placeholder="Sin límite"
              />
            </label>
            <small>
              Al alcanzar el importe se avisa al cajero de esta sucursal en este
              equipo. Vacío o cero desactiva el aviso.
            </small>
            {msg && <p role="alert">{msg}</p>}
            <button className="pinkBtn">Guardar sucursal</button>
          </form>
        )}
      </dialog>
    </div>
  );
}
