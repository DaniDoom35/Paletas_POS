import { fault } from "../services/log.js";
import React, { useState, useEffect } from "react";
import { Pause, Play } from "lucide-react";
import { db } from "../db";
import { catalog } from "../services/stock";
export default function Hold({ user, branch, cart, replace }) {
  const key = "hold:" + branch + ":" + user.id;
  const [held, H] = useState([]),
    [msg, M] = useState("");
  useEffect(() => {
    db.deviceConfig.get(key).then((x) => H(x?.rows || []));
  }, [key]);
  async function update(id) {
    try {
      const result = await db.transaction(
        "rw",
        db.deviceConfig,
        db.products,
        db.auditLogs,
        async () => {
          const rows = (await db.deviceConfig.get(key))?.rows || [];
          let lines = [];
          if (id) {
            const target = rows.find((r) => r.id === id);
            if (!target) throw Error("Pedido ya recuperado");
            const menu = await catalog(branch);
            lines = target.cart.map((x) => {
              const p = menu.find((p) => p.id === x.id && p.active !== false);
              if (!p) throw Error("Producto desactivado: " + x.name);
              return { ...p, qty: x.qty, flavor: x.flavor };
            });
          } else
            rows.push({
              id: crypto.randomUUID(),
              date: new Date().toISOString(),
              cart,
            });
          const next = rows.filter((r) => r.id !== id);
          await db.deviceConfig.put({ key, rows: next });
          await db.auditLogs.add({
            id: crypto.randomUUID(),
            branchId: branch,
            actorId: user.id,
            entityId: id || rows.at(-1).id,
            action: id ? "Pedido retomado" : "Pedido en pausa",
            createdAt: new Date().toISOString(),
          });
          return { lines, next };
        },
      );
      H(result.next);
      replace(result.lines);
      M("");
    } catch (e) {
      fault("Hold", e);
      M(e.message);
    }
  }
  return (
    <>
      {!!cart.length && (
        <button className="hold" onClick={() => update()}>
          <Pause size={16} />
          Pausar venta
        </button>
      )}
      {!cart.length &&
        held.map((r) => (
          <button key={r.id} className="hold" onClick={() => update(r.id)}>
            <Play size={16} />
            Retomar · {new Date(r.date).toLocaleString("es-MX")} ·{" "}
            {r.cart.length} productos
          </button>
        ))}
      {msg && <p>{msg}</p>}
    </>
  );
}
