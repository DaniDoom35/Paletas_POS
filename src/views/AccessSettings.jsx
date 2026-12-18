import { useAuth } from "../context/AuthContext";
import React, { useState, useEffect, useRef } from "react";
import { db, terminal, loginPin, pinHash } from "../db";
import { fault } from "../services/log";
import { folio } from "../services/drawer";
export function AccessSettings({ user, branches }) {
  const [config, C] = useState(),
    [msg, M] = useState("");
  useEffect(() => {
    terminal().then(C);
  }, []);
  if (!config || user.role !== "owner") return null;
  async function save(e) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    form.elements.confirm.value = "";
    try {
      if (!(await loginPin(f.get("confirm"), { expected: user.id })))
        return M("Comprueba tu PIN de dueño.");
      const next = {
        ...config,
        branchId: f.get("location"),
        requirePin: f.has("requirePin"),
      };
      if (!next.branchId) return M("Selecciona una sucursal activa.");
      await db.transaction(
        "rw",
        db.auditLogs,
        db.deviceConfig,
        db.shifts,
        async () => {
          if (
            next.branchId !== config.branchId &&
            (await db.shifts
              .where("branchId")
              .equals(config.branchId)
              .filter((x) => x.status === "open")
              .count())
          )
            throw Error(
              "Cierra los turnos abiertos antes de cambiar la sucursal de la caja.",
            );
          await db.deviceConfig.put(next);
          await db.auditLogs.add({
            id: crypto.randomUUID(),
            actorId: user.id,
            branchId: next.branchId,
            action: "Acceso de caja",
            note:
              config.branchId +
              " → " +
              next.branchId +
              " · PIN por venta " +
              (next.requirePin ? "sí" : "no"),
            createdAt: new Date().toISOString(),
          });
        },
      );
      C(next);
      M("Configuración guardada en esta caja.");
    } catch (err) {
      fault("Acceso de caja", err);
      M(err.message);
    }
  }
  return (
    <details className="accessSettings">
      <summary>
        Acceso de esta caja ·{" "}
        {branches.find((b) => b.id === config.branchId)?.name}
      </summary>
      <form className="storeTabs" onSubmit={save}>
        <label>
          Sucursal autorizada
          <select name="location" defaultValue={config.branchId}>
            {branches
              .filter((b) => b.active !== false)
              .map((b) => (
                <option value={b.id} key={b.id}>
                  {b.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            name="requirePin"
            defaultChecked={config.requirePin}
          />
          Pedir PIN en cada cobro
        </label>
        <input
          name="confirm"
          required
          type="password"
          pattern="[0-9]{4}"
          maxLength={4}
          inputMode="numeric"
          placeholder="PIN del dueño"
          autoComplete="off"
        />
        <button>Guardar acceso</button>
        <small role="status">{msg}</small>
      </form>
    </details>
  );
}
export function ResetPin({ actor, u }) {
  const d = useRef(),
    [msg, M] = useState("");
  if (actor.role !== "owner" || u.deletedAt) return null;
  async function save(e) {
    e.preventDefault();
    const f = new FormData(e.target);
    if (f.get("newPin") !== f.get("repeat")) return M("Los PIN no coinciden.");
    try {
      if (!(await loginPin(f.get("confirm"), { expected: actor.id })))
        return M("Comprueba tu PIN de dueño.");
      const hash = await pinHash(f.get("newPin"));
      await db.transaction("rw", db.users, db.auditLogs, async () => {
        if ((await db.users.toArray()).some((x) => x.pinHash === hash))
          throw Error("Elige otro PIN.");
        await db.users.update(u.id, { pinHash: hash });
        await db.auditLogs.add({
          id: crypto.randomUUID(),
          action: "Cambio de PIN",
          actorId: actor.id,
          entityId: u.id,
          branchId: u.branchId,
          note: u.name,
          createdAt: new Date().toISOString(),
        });
      });
      e.target.reset();
      M("PIN actualizado.");
    } catch (err) {
      fault("Cambio de PIN", err);
      M(err.message);
    }
  }
  return (
    <>
      <button
        onClick={() => {
          M("");
          d.current.showModal();
        }}
      >
        Cambiar PIN
      </button>
      <dialog
        className="saleDialog resetPin"
        ref={d}
        onClose={() => d.current.querySelector("form").reset()}
      >
        <div className="saleTitle">
          <b>PIN · {u.name}</b>
          <button onClick={() => d.current.close()}>Cerrar</button>
        </div>
        <form className="receiptBody correction" onSubmit={save}>
          {Object.entries({
            confirm: "PIN actual del dueño",
            newPin: "Nuevo PIN de 4 dígitos",
            repeat: "Repetir nuevo PIN",
          }).map(([name, label]) => (
            <label key={name}>
              {label}
              <input
                type="password"
                autoComplete="off"
                name={name}
                required
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
              />
            </label>
          ))}
          <button>Guardar PIN</button>
          <small>{msg}</small>
        </form>
      </dialog>
    </>
  );
}
export function OperatorNote({ sale }) {
  const { user: actor } = useAuth();
  const [notes, N] = useState([]),
    [msg, M] = useState("");
  async function read() {
    N(
      await db.auditLogs
        .filter(
          (x) => x.entityId === sale.id && x.action === "Incidencia de cajero",
        )
        .toArray(),
    );
  }
  useEffect(() => {
    read();
  }, [sale.id]);
  async function save(e) {
    e.preventDefault();
    const form = e.currentTarget,
      reason = form.elements.note.value.trim();
    if (!reason) return;
    try {
      const user = await db.users.get(sale.userId);

      if (
        !actor?.active ||
        !(
          actor.role === "owner" ||
          (actor.role === "branch_manager" && actor.branchId === sale.branchId)
        )
      )
        throw Error();
      await db.auditLogs.add({
        id: crypto.randomUUID(),
        entityId: sale.id,
        actorId: actor.id,
        branchId: sale.branchId,
        createdAt: new Date().toISOString(),
        action: "Incidencia de cajero",
        note:
          "#" +
          folio(sale) +
          " · " +
          (sale.userName || user?.name) +
          " · " +
          reason +
          " · Registró " +
          actor.name,
      });
      form.reset();
      read();
    } catch (e) {
      fault("Incidencia", e);
      M("No se pudo guardar.");
    }
  }
  return (
    <details className="accessSettings">
      <summary>Incidencia de cajero ({notes.length})</summary>
      {notes.map((n) => (
        <p key={n.id}>
          {new Date(n.createdAt).toLocaleString("es-MX")} · {n.note}
        </p>
      ))}
      <form onSubmit={save} className="incidentForm">
        <label>
          ¿Quién atendió y qué comprobaste?
          <textarea name="note" required maxLength={400} />
        </label>
        <small>Conserva el ticket y el turno originales.</small>
        <button>Registrar incidencia</button>
        {msg}
      </form>
    </details>
  );
}
