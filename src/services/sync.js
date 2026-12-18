import { fault } from "../services/log.js";
import { demo } from "../mode.js";
import { createClient } from "@supabase/supabase-js";
import { db } from "../db/index.js";
const url = import.meta.env?.VITE_SUPABASE_URL,
  key = import.meta.env?.VITE_SUPABASE_ANON_KEY;
export const supabaseReady = !demo && Boolean(url && key);
export const supabase = supabaseReady ? createClient(url, key) : null;
export async function queueSync(table, row) {
  if (!db.syncQueue) return;
  await db.syncQueue.put({
    id: `${table}:${row.id}`,
    table,
    row,
    status: "pendiente",
    createdAt: new Date().toISOString(),
  });
}
export async function syncPending() {
  if (!supabaseReady || !navigator.onLine)
    return { sent: 0, disabled: !supabaseReady };
  let sent = 0;
  const pending = await db.syncQueue
    .where("status")
    .equals("pendiente")
    .toArray();
  for (const job of pending) {
    try {
      const { error } = await supabase
        .from(job.table)
        .upsert(job.row, { onConflict: "id" });
      if (error) throw error;
      await db.syncQueue.update(job.id, { status: "sincronizado" });
      sent++;
    } catch (e) {
      fault("sync", e);
      await db.syncQueue.update(job.id, { status: "error", error: e.message });
    }
  }
  const sales = await db.sales
    .where("syncStatus")
    .anyOf("pendiente", "error")
    .toArray();
  for (const sale of sales) {
    try {
      const items = await db.saleItems
        .where("saleId")
        .equals(sale.id)
        .toArray();
      const { error } = await supabase
        .from("sales")
        .upsert(serialize(sale, items), { onConflict: "id" });
      if (error) throw error;
      await db.sales
        .where("id")
        .equals(sale.id)
        .filter(
          (x) =>
            x.cancelled === sale.cancelled &&
            x.cancelRequest?.date === sale.cancelRequest?.date &&
            x.cancelRequest?.status === sale.cancelRequest?.status &&
            x.actions?.length === sale.actions?.length,
        )
        .modify({
          syncStatus: "sincronizado",
          syncedAt: new Date().toISOString(),
        });
      sent++;
    } catch (e) {
      fault("Envío de venta", e, sale.branchId);
      await db.sales.update(sale.id, {
        syncStatus: "error",
        syncError: e.message,
      });
    }
  }
  return { sent, disabled: false };
}
export function serialize(s, items) {
  const { syncError, syncStatus, ...sale } = s;
  return {
    id: s.id,
    user_name: s.userName,
    date: s.date,
    total: s.total,
    gross_total: s.grossTotal ?? s.total,
    discount: s.discount || 0,
    payment_method: s.paymentMethod,
    items_count: s.itemsCount,
    cancelled: !!s.cancelled,
    pos_payload: { ...sale, items },
  };
}
