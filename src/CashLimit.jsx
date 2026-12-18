import { db } from "./db";
import { fault, record } from "./services/log";
import { current, balance } from "./services/drawer";
import React, { useEffect, useState } from "react";
export const keyFor = (branch) => "drawer-limit:" + branch;
export async function exceeds(shift) {
  if (!shift || shift.endedAt) return false;
  const cfg = await db.deviceConfig.get(keyFor(shift.branchId));
  return cfg?.amount > 0 && shift.expected >= cfg.amount;
}
export function CashLimit({ branchId, owner, shift }) {
  const [limit, L] = useState(""),
    [saved, S] = useState(0),
    [msg, M] = useState("");
  useEffect(() => {
    db.deviceConfig.get(keyFor(branchId)).then((c) => {
      L(c?.amount || "");
      S(c?.amount || 0);
      M("");
    });
  }, [branchId]);
  async function update(e) {
    e.preventDefault();
    try {
      await db.deviceConfig.put({
        key: keyFor(branchId),
        amount: Number(limit),
      });
      window.dispatchEvent(new Event("drawer-change"));
      S(Number(limit));
      M("Preferencia guardada en esta caja");
      await record(
        "Límite de efectivo",
        Number(limit) ? "$" + limit : "Desactivado",
        branchId,
      );
    } catch (err) {
      fault("Límite de efectivo", err, branchId);
      M("No se pudo guardar");
    }
  }
  return (
    <div className="cashRules">
      {saved > 0 && shift && !shift.endedAt && shift.expected >= saved && (
        <p className="safeAlert">
          Límite alcanzado. Registra un resguardo cuando sea seguro.
        </p>
      )}
      <details>
        <summary>¿Cuándo hago un resguardo o un corte?</summary>
        <p>
          Resguardo retira efectivo y mantiene el turno abierto. Conserva cambio
          suficiente y registra el dinero que entregues o guardes. El arqueo
          compara el conteo físico con lo esperado. El cierre guarda el corte y
          su diferencia.
        </p>
        {owner && (
          <form onSubmit={update}>
            <label>
              Avisar al llegar a este importe en efectivo (MXN)
              <input
                type="number"
                step=".01"
                min="0"
                placeholder="Sin límite"
                value={limit}
                onChange={(e) => L(e.target.value)}
              />
            </label>
            <button>Guardar límite</button>
            <small>{msg}</small>
          </form>
        )}
      </details>
    </div>
  );
}
export function CashAlert({ branchId, user, ticket }) {
  const [show, S] = useState(false);
  useEffect(() => {
    let live = true;
    async function check() {
      try {
        const active = await current(user, branchId);
        const over = active && (await exceeds(await balance(active)));
        if (live) S(!!over);
      } catch (err) {
        fault("Consulta de saldo", err, branchId);
      }
    }
    check();
    window.addEventListener("drawer-change", check);
    return () => {
      live = false;
      window.removeEventListener("drawer-change", check);
    };
  }, [branchId, user.id, ticket]);
  return show ? (
    <button
      className="safeAlert"
      onClick={() => document.querySelector('[title="Corte de caja"]').click()}
    >
      Revisar resguardo · Ver turno
    </button>
  ) : null;
}
