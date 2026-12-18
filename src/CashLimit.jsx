import { db } from "./db";
import { fault } from "./services/log";
import { current, balance } from "./services/drawer";
import React, { useEffect, useState } from "react";
export const keyFor = (branch) => "drawer-limit:" + branch;
export async function exceeds(shift) {
  if (!shift || shift.endedAt) return false;
  const cfg = await db.deviceConfig.get(keyFor(shift.branchId));
  return cfg?.amount > 0 && shift.expected >= cfg.amount;
}
export function CashLimit({ branchId, shift }) {
  const [saved, S] = useState(0);
  useEffect(() => {
    db.deviceConfig.get(keyFor(branchId)).then((c) => S(c?.amount || 0));
  }, [branchId, shift]);
  return (
    <div className="cashRules">
      {saved > 0 && shift && shift.expected >= saved && (
        <p className="safeAlert">
          Límite alcanzado. Registra un resguardo cuando sea seguro.
        </p>
      )}
      <details>
        <summary>¿Cómo manejar el efectivo?</summary>
        <p>
          Registra una entrada si agregas dinero y una salida si pagas un gasto.
          Usa Resguardo al retirar excedentes sin cerrar turno. Conserva cambio
          suficiente.
        </p>
        <p>
          Al cerrar, cuenta el efectivo y registra el importe real. El arqueo lo
          compara con lo esperado.
        </p>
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
